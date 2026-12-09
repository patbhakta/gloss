// Emotion labels for the shelf: a normalize pass for off-vocabulary tags, and a
// resumable model backfill for every text that has no emotion label yet.
//
//   node --env-file-if-exists=.env.local scripts/backfill-emotions.mjs normalize
//   node --env-file-if-exists=.env.local scripts/backfill-emotions.mjs backfill [--limit N] [--concurrency 4] [--dry-run]
//
// Resumable by construction: the database is the checkpoint. A text is selected
// only while its rows lack `emotionDone: true`, and one UPDATE per text sets that
// flag on every row sharing the article_id, so a restart (or a rerun after it
// finished) picks up exactly what is left. Failures stay unlabelled and are
// retried by the next run. A JSONL log of every outcome goes to EMOTION_LOG.
//
// Rules this file keeps (see docs/plans/emotion-backfill.md):
// - GLM only; no other provider.
// - Labels are AI findings: provenance-tagged in `emotionWhy`.
// - Rows the user set themselves (`emotionSetBy: "user"`) are never touched.
// - jsonb only; no schema change. `updated_at` is bumped so clients sync the change.

import { appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const { Pool } = pg;

// Mirrors EMOTIONS in lib/library.ts. Keep the two in step.
const VOCAB = [
  "bittersweet", "hopeful", "tender", "joyful", "playful", "peaceful", "curious",
  "inspired", "nostalgic", "reflective", "anxious", "sad", "angry", "lonely",
];

// Off-vocabulary tags found in the database, and the common synonyms a model reaches for.
// Anything not listed here and not in VOCAB is dropped (and counted), never guessed.
const NORMALIZE = {
  tense: "anxious",
  heartwarming: "tender",
  happy: "joyful",
  excited: "joyful",
  love: "tender",
  affectionate: "tender",
  calm: "peaceful",
  serene: "peaceful",
  fear: "anxious",
  scared: "anxious",
  worried: "anxious",
  nervous: "anxious",
  amused: "playful",
  funny: "playful",
  wistful: "nostalgic",
  melancholy: "bittersweet",
  melancholic: "bittersweet",
  grateful: "hopeful",
  proud: "inspired",
  awe: "inspired",
  surprise: "curious",
  surprised: "curious",
  furious: "angry",
  mad: "angry",
  upset: "sad",
  grief: "sad",
  alone: "lonely",
  isolated: "lonely",
  contemplative: "reflective",
  thoughtful: "reflective",
};

const MODEL = "glm-5.3-flash";
const USER_AGENT = "Gloss/0.1"; // Named UA: the provider's WAF has 403'd anonymous clients before.
const EXCERPT_WORDS = 120;
const CALL_TIMEOUT_MS = 60_000;
const RETRIES = 2;
const LOG = process.env.EMOTION_LOG || join(tmpdir(), "gloss-emotion-backfill.jsonl");

const args = process.argv.slice(2);
const mode = args[0];
const flag = (name) => args.includes(name);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

function need(name) {
  const v = process.env[name];
  if (!v) {
    console.error(`${name} is not set. Put it in .env.local.`);
    process.exit(2);
  }
  return v;
}

const pool = new Pool({ connectionString: need("DATABASE_URL"), max: 8 });
const log = (entry) => appendFileSync(LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");

/* ---------- normalize ---------- */

const asList = (v) => (Array.isArray(v) ? v : typeof v === "string" && v ? [v] : []);

/** Map raw tags to the vocabulary: { emotions, dropped, changed }. */
function normalizeTags(raw) {
  const out = [];
  const dropped = [];
  for (const r of raw) {
    const v = String(r).trim().toLowerCase();
    const mapped = VOCAB.includes(v) ? v : NORMALIZE[v];
    if (!mapped) {
      dropped.push(v);
      continue;
    }
    if (!out.includes(mapped)) out.push(mapped);
  }
  return { emotions: out.slice(0, 3), dropped };
}

async function normalize() {
  const dryRun = flag("--dry-run");
  const { rows } = await pool.query(
    `select user_id, id, data from articles
      where not deleted and (data ? 'emotions' or data ? 'emotion')`
  );
  const counts = { rows: rows.length, changed: 0, skipped_user: 0, dropped: {}, mapped: {} };
  for (const row of rows) {
    const d = row.data;
    if (d.emotionSetBy === "user") {
      counts.skipped_user++;
      continue;
    }
    // The list is the source of truth; the singular field only when no list was ever written.
    const raw = (Array.isArray(d.emotions) ? d.emotions : asList(d.emotion)).map((x) => String(x).trim().toLowerCase());
    const { emotions, dropped } = normalizeTags(raw);
    for (const r of raw) if (!VOCAB.includes(r) && NORMALIZE[r]) counts.mapped[r] = (counts.mapped[r] || 0) + 1;
    for (const r of dropped) counts.dropped[r] = (counts.dropped[r] || 0) + 1;

    const next = { ...d, emotions };
    if (emotions.length) next.emotion = emotions[0];
    else delete next.emotion;
    const same =
      JSON.stringify(asList(d.emotions)) === JSON.stringify(emotions) &&
      (emotions.length ? d.emotion === emotions[0] : d.emotion === undefined);
    if (same) continue;

    if (emotions.length && raw.some((r) => !VOCAB.includes(r))) {
      next.emotionWhy = next.emotionWhy ?? `normalized from off-vocabulary tag: ${raw.filter((r) => !VOCAB.includes(r)).join(", ")}`;
    }
    counts.changed++;
    if (!dryRun) {
      await pool.query(
        `update articles set data = $3::jsonb, updated_at = now() where user_id = $1 and id = $2`,
        [row.user_id, row.id, JSON.stringify(next)]
      );
    }
  }
  log({ mode: "normalize", dryRun, ...counts });
  console.log(`normalize${dryRun ? " (dry run)" : ""}: ${counts.changed} of ${counts.rows} rows ${dryRun ? "would change" : "changed"}; ${counts.skipped_user} user-set rows skipped`);
  console.log(`  mapped:  ${JSON.stringify(counts.mapped)}`);
  console.log(`  dropped: ${JSON.stringify(counts.dropped)}`);
  return counts;
}

/* ---------- backfill ---------- */

/** The opening of a text as plain words: the same blocks the shelf reads, figures and tables skipped. */
function openingOf(doc) {
  const blocks = Array.isArray(doc?.blocks) ? doc.blocks : [];
  const words = [];
  for (const b of blocks) {
    if (b.type === "figure" || b.type === "table") continue;
    const text = Array.isArray(b.runs) ? b.runs.map((r) => r.text ?? "").join("") : "";
    for (const w of text.split(/\s+/)) {
      if (w) words.push(w);
      if (words.length >= EXCERPT_WORDS) return words.join(" ");
    }
  }
  return words.join(" ");
}

// Prompt v2. v1 labelled nearly every sitcom banter scene "playful" (7,500+ rows). v2 adds a
// stakes-first step and says that comedy almost always has a feeling underneath it.
const SYSTEM = `You label the dominant emotional feel of an opening excerpt from a text on a reader's bookshelf (a scene, chapter, story, or article). The excerpt may stop mid-scene; judge from what it shows.

Use only these words, and one or two of them at most:
${VOCAB.join(", ")}.

How to decide:
1. First name the stake: who is affected, and what they feel, fear, want, or lose. Ignore subject matter and genre. That feeling is the label.
2. "playful" is the minority label. Use it only when the passage is light comedy with no real feeling underneath: nobody is embarrassed, worried, hurt, in love, or opening up, and the jokes are the entire point. Most comedy has something underneath. Affection between friends, a small embarrassment, a worry, a sting, a flicker of attraction: label that feeling instead. Teasing that sits on top of a fight, a secret, a confession, or a romance is not playful.
3. Prefer the most specific emotion that fits. Use the broad ones (joyful, peaceful, reflective) only when no specific one does.
4. "anxious" is for dread or worry about something still coming: a threat, a looming confrontation, bad news expected, a secret about to be exposed, a stake that could go wrong. It is NOT for a character who stammers, fluster, or talks too fast in a funny scene; that is playful (or whatever feeling the scene is really about). Embarrassment counts as anxious only when it carries real social cost.
5. Map the scene's real stakes to the feeling:
   - open conflict, a fight, a rivalry, a standoff: angry
   - dread, worry, fear, a secret about to come out, waiting on bad news: anxious
   - real social cost, shame, being exposed in front of people who matter: anxious
   - grief, loss, disappointment, someone hurt or let down: sad
   - romance, attraction, affection, or a tender moment, even when the characters joke about it: tender
   - sincerity under the jokes (someone opens up, admits something real): tender, or sad if it hurts
   - isolation, feeling unseen: lonely
   - remembering the past fondly: nostalgic; looking back with mixed feeling: bittersweet
   - a turn toward something better, hope, a plan that might work: hopeful
   - delight or celebration that is not a joke: joyful
   - calm, rest, contentment, ease: peaceful
   - wonder, a question, discovery: curious
   - drive, ideas, a sense of possibility: inspired
   - quiet thought, meditation, self-examination: reflective
6. Give two emotions only when the passage is genuinely mixed and both are central. Otherwise give one.

Reply with JSON only, keys in this order: {"stake": "who feels or risks what, under 12 words", "emotions": ["..."], "why": "one line under 15 words naming the feeling and what in the passage carries it"}`;

function parseLabel(content) {
  const s = String(content ?? "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = s.indexOf("{");
  const end = s.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("no JSON object in reply");
  const j = JSON.parse(s.slice(start, end + 1));
  const emotions = [];
  for (const e of asList(j.emotions)) {
    const v = String(e).trim().toLowerCase();
    if (VOCAB.includes(v) && !emotions.includes(v)) emotions.push(v);
  }
  if (!emotions.length) throw new Error(`no vocabulary emotion in reply: ${JSON.stringify(j.emotions).slice(0, 120)}`);
  const why = typeof j.why === "string" ? j.why.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  return { emotions: emotions.slice(0, 2), why };
}

async function classifyOnce(title, opening) {
  const base = need("GLM_BASE_URL").replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${need("GLM_API_KEY")}`,
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      temperature: 0.2,
      max_tokens: 300,
      // Same switches lib/together.ts forces: GLM ignores enable_thinking alone.
      chat_template_kwargs: { enable_thinking: false },
      reasoning_effort: "low",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Title: ${title || "(untitled)"}\n\nOpening:\n${opening || "(no text)"}` },
      ],
    }),
  });
  const body = await res.text();
  if (!res.ok) {
    let msg = body.slice(0, 200);
    try {
      const j = JSON.parse(body);
      msg = j.error?.message ?? j.error ?? j.message ?? msg;
    } catch {
      /* not JSON */
    }
    throw new Error(`GLM ${res.status}: ${String(msg).slice(0, 200)}`);
  }
  const j = JSON.parse(body);
  return parseLabel(j.choices?.[0]?.message?.content);
}

/** Retries a failed or unusable reply up to RETRIES times, with a short pause between tries. */
async function classify(title, opening) {
  let lastErr;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      return await classifyOnce(title, opening);
    } catch (e) {
      lastErr = e;
      if (attempt < RETRIES) await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function backfill() {
  const limit = Number(opt("--limit", 0)) || Infinity;
  const concurrency = Math.max(1, Number(opt("--concurrency", 4)));
  const dryRun = flag("--dry-run");

  // Live texts with no emotion label yet, excluding any text a user labelled by hand.
  const { rows: todo } = await pool.query(
    `select a.article_id from articles a
      where not a.deleted and a.data->>'emotionDone' is distinct from 'true'
        and not exists (select 1 from articles u where u.article_id = a.article_id and not u.deleted and u.data->>'emotionSetBy' = 'user')
      group by a.article_id order by a.article_id`
  );
  const ids = todo.map((r) => r.article_id).slice(0, limit);
  console.log(`backfill${dryRun ? " (dry run)" : ""}: ${todo.length} unique texts to label; this run ${ids.length}; concurrency ${concurrency}; model ${MODEL}`);

  const stats = { ok: 0, failed: 0, empty: 0, byEmotion: {} };
  const started = Date.now();
  let next = 0;

  async function one(articleId) {
    const { rows } = await pool.query(
      `select data->>'title' as title, doc from articles
        where not deleted and article_id = $1 order by (doc is not null) desc limit 1`,
      [articleId]
    );
    const title = rows[0]?.title ?? "";
    const opening = openingOf(rows[0]?.doc);
    if (!title && !opening) {
      stats.empty++;
      log({ mode: "backfill", articleId, outcome: "empty" });
      return;
    }
    try {
      const label = await classify(title, opening);
      if (!dryRun) {
        await pool.query(
          `update articles
              set data = data || jsonb_build_object(
                    'emotions', $2::jsonb,
                    'emotion', $3::text,
                    'emotionWhy', $4::text,
                    'emotionDone', true),
                  updated_at = now()
            where article_id = $1 and not deleted and coalesce(data->>'emotionSetBy', '') <> 'user'`,
          [articleId, JSON.stringify(label.emotions), label.emotions[0], `${MODEL}: ${label.why || "no reason given"}`]
        );
      }
      stats.ok++;
      stats.byEmotion[label.emotions[0]] = (stats.byEmotion[label.emotions[0]] || 0) + 1;
      log({ mode: "backfill", articleId, outcome: "ok", dryRun, emotions: label.emotions, why: label.why, title: title.slice(0, 120) });
      if (dryRun && stats.ok <= 5) console.log(`  ${title.slice(0, 70)} -> ${label.emotions.join(", ")} (${label.why})`);
    } catch (e) {
      stats.failed++;
      log({ mode: "backfill", articleId, outcome: "failed", error: String(e).slice(0, 300) });
      console.error(`FAILED ${articleId}: ${String(e).slice(0, 300)}`);
    }
    const done = stats.ok + stats.failed + stats.empty;
    if (done % 50 === 0 || done === ids.length) {
      const per = (Date.now() - started) / 1000 / done;
      console.log(`  ${done}/${ids.length}  ok ${stats.ok}  failed ${stats.failed}  empty ${stats.empty}  ~${Math.round(per * (ids.length - done))}s left`);
    }
  }

  const workers = Array.from({ length: concurrency }, async () => {
    while (next < ids.length) {
      const id = ids[next++];
      await one(id);
    }
  });
  await Promise.all(workers);

  const top = Object.entries(stats.byEmotion).sort((a, b) => b[1] - a[1]);
  log({ mode: "backfill-summary", dryRun, ...stats });
  console.log(`done: ${stats.ok} labelled, ${stats.failed} failed, ${stats.empty} empty in ${Math.round((Date.now() - started) / 1000)}s`);
  console.log(`  by dominant emotion: ${top.map(([k, n]) => `${k} ${n}`).join(", ")}`);
  return stats;
}

/* ---------- main ---------- */

try {
  if (mode === "normalize") await normalize();
  else if (mode === "backfill") {
    const s = await backfill();
    if (s.failed > 0) process.exitCode = 1;
  } else {
    console.error("usage: backfill-emotions.mjs normalize | backfill [--limit N] [--concurrency 4] [--dry-run]");
    process.exitCode = 2;
  }
} finally {
  await pool.end();
}
