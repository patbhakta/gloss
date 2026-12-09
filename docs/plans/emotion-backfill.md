# Emotion Backfill — shelf sorted & colored by dominant emotion (HU-3317)

**Status:** staged for the coding lane (Claude on this box). Blocked on Claude auth by Pat.
**Deliverable:** Chandler's shelf (and every limbic) shows books colored and sorted by dominant emotion, with working emotion chips — no more 1,638 unsorted.

## Verified data facts (do not re-derive)

- DB: `gloss_beta` on 127.0.0.1:5432 (this box), table `articles(user_id, article_id, data jsonb, deleted, updated_at)`.
- 8,792 live article rows; **3,234 unique texts** (3,085 scene ids + 149 book ids — scenes are duplicated per persona user; classify each unique article_id ONCE, write to all rows sharing it).
- Scene rows carry `topic:"scenes"`, `emotionDone:false` (8,642). Only ~135 rows have any emotion tags, and some use off-vocabulary values ("tense", "heartwarming") that `lib/library.ts` silently drops.
- Emotion vocabulary (lib/library.ts `EMOTIONS`, exactly these 14): bittersweet, hopeful, tender, joyful, playful, peaceful, curious, inspired, nostalgic, reflective, anxious, sad, angry, lonely.
- Shelf UI already supports emotion chips + lane filtering (components/library/Library.tsx) — the missing piece is data + color/sort-by-dominant-emotion in the arrange modes.

## Tasks

1. `scripts/backfill-emotions.mjs` — resumable batch backfill:
   - Select live unique article_ids where `data->>'emotionDone'` is distinct from true.
   - For each: build a small classifier prompt (title + first ~120 words of `doc`), call glm-5.3-flash via the existing GLM env (`GLM_BASE_URL`/`GLM_API_KEY`, response_format json_object, `enable_thinking:false`), returning 1–2 emotions from the 14-word vocab + a one-line why.
   - Write `data.emotions` (array), `data.emotion` (dominant), `data.emotionWhy` (provenance string), `data.emotionDone:true` — on ALL rows sharing that article_id. Supersede, never overwrite user-set labels: skip rows where `data->>'emotionSetBy' = 'user'`.
   - Concurrency 4, per-call timeout + retry ≤2, checkpoint progress so it survives restart. Target runtime ≤2h for 3,234 texts.
2. Normalize the existing 135 off-vocab tags via a mapping table in the script (tense→anxious, heartwarming→tender, etc.) — run before the model backfill.
3. Shelf: make "Arrange by: Color" and the default Topic view use dominant emotion for spine color, and group Unsorted scenes under their emotion buckets. Follow topicMeta patterns in `lib/library.ts`.
4. Commit(s) on a branch, push to origin (github.com-huible alias is configured in ~/.ssh on this box).

## Hard constraints (standing laws)

- GLM/subscription only — no external API spend.
- Emotion labels are AI findings: provenance-tagged and user-editable; user deletions/edits always win (LIMBIC LAW).
- No DB schema changes — jsonb fields only.
- Stop sequences ≤4 if the writer path is touched (HU-3315 lesson).
- Any writer/model code must be verified against the LIVE endpoint, not mocked tests (HU-3315 lesson).

## Acceptance (browser-grade, CEO click-test)

- beta.huible.com/library as Chandler: spines colored by emotion, no "Unsorted" mass, emotion chips show real counts, filtering by a chip returns only books with that label.
- Backfill idempotent: rerun is a no-op.
- Spot-check 10 labels by hand against scene text — flagged in the PR body.
