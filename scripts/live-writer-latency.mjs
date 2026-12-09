// Live latency run for the persona writer (HU-3315/Task B). Sends ten grounded
// questions through the RUNNING app's /api/vault-chat (personaChat), exactly as
// the /persona page does, and reports wall time, writer TTFT, retries, and
// citations. Writer attempts are read from the server log ("writer timing" lines).
//
//   GLOSS_BASE=http://127.0.0.1:3101 TENANT=chandler SERVER_LOG=/tmp/x.log \
//     node scripts/live-writer-latency.mjs
//
// It talks to a live server and a live database; nothing here is mocked.
import { readFileSync, statSync } from 'node:fs';

const base = process.env.GLOSS_BASE ?? 'http://127.0.0.1:3101';
const tenant = process.env.TENANT ?? 'chandler';
const logPath = process.env.SERVER_LOG ?? '';

const QUESTIONS = [
  "What's the deal with the Thanksgiving turkey?",
  "How did Chandler end up with the job he hates?",
  "Remember when Joey got his own apartment?",
  "What happened with the chick and the duck?",
  "Who was Chandler's roommate in the early seasons?",
  "What's the story with the couch on the moving day?",
  "Why is Ross so upset about the monkey?",
  "What did Monica do with the apartment keys?",
  "Tell me about the Central Perk coffee scenes.",
  "Where did Phoebe go when she was younger?",
];

const logSize = () => (logPath ? statSync(logPath).size : 0);
function newLogLines(from) {
  if (!logPath) return [];
  const text = readFileSync(logPath, 'utf8').slice(from);
  return text.split('\n').filter(l => l.includes('writer timing') || l.includes('persona-chat timing'))
    .map(l => { const i = l.indexOf('{'); try { return JSON.parse(l.slice(i)); } catch { return null; } })
    .filter(Boolean);
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const p90 = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.ceil(s.length * 0.9) - 1)] : null; };

const rows = [];
for (const [i, q] of QUESTIONS.entries()) {
  const from = logSize();
  const t0 = Date.now();
  let status = 0, body = {};
  try {
    const r = await fetch(`${base}/api/vault-chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Tenant-ID': tenant },
      body: JSON.stringify({ q, personaChat: true }),
      signal: AbortSignal.timeout(300000),
    });
    status = r.status;
    body = await r.json();
  } catch (e) {
    body = { error: String(e) };
  }
  const wallMs = Date.now() - t0;
  // Let the log flush before reading it back.
  await new Promise(res => setTimeout(res, 150));
  const lines = newLogLines(from);
  const writer = lines.filter(l => 'ttftMs' in l || l.label);
  const attempts = writer.length;
  const timeouts = writer.filter(l => l.failed === 'timeout').length;
  const okAttempt = writer.find(l => l.failed === null);
  rows.push({
    n: i + 1,
    q,
    status,
    wallMs,
    writerAttempts: attempts,
    retries: Math.max(0, attempts - 1),
    timeouts,
    ttftMs: okAttempt?.ttftMs ?? null,
    writerTotalMs: okAttempt?.totalMs ?? null,
    cited: Array.isArray(body.sources) ? body.sources.length : 0,
    answered: typeof body.answer === 'string' && body.answer.length > 0,
    answer: (body.answer || body.error || '').slice(0, 160),
  });
  console.log(JSON.stringify(rows[rows.length - 1]));
}

const ok = rows.filter(r => r.status === 200 && r.answered);
const summary = {
  tenant,
  questions: rows.length,
  answered: ok.length,
  citedAnswers: ok.filter(r => r.cited > 0).length,
  wallP50Ms: median(ok.map(r => r.wallMs)),
  wallP90Ms: p90(ok.map(r => r.wallMs)),
  wallMaxMs: ok.length ? Math.max(...ok.map(r => r.wallMs)) : null,
  ttftP50Ms: median(rows.filter(r => r.ttftMs != null).map(r => r.ttftMs)),
  writerTotalP50Ms: median(rows.filter(r => r.writerTotalMs != null).map(r => r.writerTotalMs)),
  totalRetries: rows.reduce((a, r) => a + r.retries, 0),
  totalTimeoutAttempts: rows.reduce((a, r) => a + r.timeouts, 0),
  http503: rows.filter(r => r.status === 503).length,
};
console.log(JSON.stringify({ summary }, null, 2));
