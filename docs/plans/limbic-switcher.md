# Limbic switcher on the library + writer latency fix

## Task A — limbic switcher (PRIORITY)

Problem: /library has no way to switch limbics or reach the chat. The only exits are
"Limbic" (own shelf) and the avatar. Limbic switching exists only on /persona.
Pat landed on limbic.huible.com/library and was stuck.

Fix:
1. Library header: the user avatar chip (e.g. "PA"/"CH") opens a small menu listing all
   limbics from the `limbics` table (id, name) — current one marked. Selecting one sets
   the limbic cookie exactly the way the /persona picker does (find the picker's cookie
   mechanism in components/ or app/persona and reuse it — do not invent a new format).
   Menu reloads to the chosen limbic's shelf.
2. Add a "Talk" action in the same menu that goes to /persona (chat for the current limbic).
3. Mobile: menu must work at narrow widths (it is the only navigation between limbics).

## Task B — writer latency (second priority)

Symptom: grounded persona answers take 60-100s; logs show writerMs ~102s with the
45s per-attempt abort tripling. z.ai glm-5.3-flash TTFT on the FULL writer prompt
(8911-note handbook context) often exceeds 45s. Raw API calls with small prompts
answer in 1.2-5s, so the prompt size is the driver.

Fix in lib/together.ts + lib/persona-chat.ts (measure, do not guess):
1. Instrument: log TTFT (first content chunk) vs total for a writer call, once, to see
   where the time goes.
2. Slim the writer prompt: cap handbook/context to what the writer actually uses
   (evidenceLimit is 8; check whether the system prompt duplicates evidence at full
   length), trim voice examples to the essentials, drop dead sections.
3. Raise the per-attempt abort to 60s AND make attempt 2+ reuse a partial-streamed
   prefix if the stream produced reasoning but no content.
4. Verify on the LIVE endpoint (scripts/test-persona-chat.mjs exists) — target: cited
   answer < 25s p50, zero 45s-abort retries in a 10-question run. Do not accept mocked
   tests (HU-3315 lesson).

## Constraints (standing)
GLM/subscription only; no schema changes; user edits always win; stop sequences <= 4;
verify against live endpoints only; lint + build must pass.

## Acceptance
- From limbic.huible.com/library as Pat: avatar menu lists all limbics, switching swaps
  the shelf, "Talk" opens the chat. Works in a narrow viewport.
- Writer: 10-question live run averages < 25s with zero timeout fallbacks.
- Commit on feat/emotion-shelf (or feat/limbic-ux), push to origin (push works via gh
  token on this box if deploy key denies — use HTTPS remote with the token from
  `ssh root@100.101.235.117 gh auth token`, never print it).
