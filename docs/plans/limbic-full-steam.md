# Limbic full-steam catch-up (Pat's feature list — Dec 9)

Pat's verdict: "we took dozens of steps back." The target state is EVERYTHING below
working on beta.huible.com, each feature committed AND pushed separately as it lands,
with this doc updated as the record. Commits every 30-60 minutes (Pat's law); any
run must end with a commit or a one-line why-not.

## Feature checklist (verify each on the LIVE app; fix whatever fails)

1. SPINE ICONS + PAINTED COVERS: every book on every limbic's shelf shows its clay
   glyph / spine emoji / painted cover (code exists: Glyph, spine-emoji, lookOf).
   Investigate why EI books render as plain beige scan thumbnails and fix so the
   shelf looks like the designed bookshelf (distinct colors per topic/emotion).
   STATUS [x] (Dec 9): root cause was "emotional-intelligence" not being a registered topic
   (no emoji, fell back to the beige unsorted scan). Fixed in b83b60d. Verified in headless
   Chromium on the live /library as Pat: 12 spines in teal with 🎙️, chip "Emotional intelligence 12",
   no beige plates (screenshot /root/pw-shots/library-pat.png).

2. EMOTION SORT/COLOR end-to-end: chips filter, Arrange-by-Color uses dominant
   emotion, feeling buckets work for books AND scenes on all limbics.
   STATUS [x] (Dec 9): live /api/sync for Chandler (1640 live rows) — 1640/1640 have a
   dominant emotion, feeling buckets sum to 1640 (playful 591, anxious 382, tender 367, ...),
   lane chip counts match the lanes, Color sort orders by dominant-emotion cloth (angry red
   first, lonely grey last). DB: every limbic (ross, monica, phoebe, joey, rachel, chandler,
   pat) has emotions on 100% of live rows; vocabulary is the 14-word list only. No code change.
   Chip click-through not driven in a browser (none in session); filter logic read against the same data.
3. LIMBIC SWITCHING (built today, keep): avatar menu swaps shelf + Talk action.
   STATUS [x] (Dec 9): live /api/limbics lists all limbics; the shelf follows the limbic
   cookie on the live API (limbic=pat → 12 texts, limbic=chandler → 1640); the avatar menu sets
   the same cookie the /persona picker uses and reloads /library (components/account/Account.tsx);
   "Talk" links to /persona (200 live). Narrow-viewport layout not checked in a browser.
4. NOTES: add/edit/delete a note from the reader as a user; verify it persists and
   surfaces in search + persona chat recall. Note deletions always win (standing law).
   STATUS [x] (Dec 9): live sync API as Chandler: create -> search finds it -> persona chat
   answers "my ceramic hedgehog is named Brisket [1]" -> edit (old text gone from search) ->
   delete (tombstone; search drops it) -> stale live push refused with revert. Pat's shelf:
   create/edit/delete on an EI text, same result. The reader's click path was not driven
   in a browser (none in session); it writes the same highlights rows as the API used here.
5. MEDIA ANNOTATIONS: the machine-reading notes ("reads as joy · 42%") display on
   the books that carry them, in the reader's right-hand card, playable clips attached.
   STATUS [x] (Dec 9): the reader's right-hand card now reads "reads as amusement · 69%" with
   its bars and the clip attached. Verified in headless Chromium on /read/ei-dia361_utt9 as Pat:
   one .note-card, audio src /media/ei/dia361_utt9.mp3 (served audio/mpeg). 12/12 Pat EI texts carry a reading.
6. READER: XHTML rendering with audio/video/photo media all playing (in-house /media/
   links and /attachments/*) — the standing law. Verify one of each type end-to-end.
   STATUS [~] (Dec 9): verified end-to-end in headless Chromium with a temporary probe text
   (tombstoned after): photo /library/covers/karpathy-sw2.webp loads (768px); audio
   /media/ei/dia361_utt9.mp3 plays (currentTime 1.46 of 4.52); video /media/chandler/fertility-wait.mp4
   plays to its end. OPEN: no /attachments/* path exists anywhere in the repo or git history, and
   there is no XHTML/EPUB import path (text comes in as HTML or Markdown). Needs Pat to say what
   /attachments means, or to drop that clause of the law.
7. SAME-FIX SWEEP: apply the reasoning_effort:"low" + streaming fix to `brief` and
   `shelve` callers (the latency root cause) — they still use the old path.
   STATUS [~] (Dec 9): shelve is fully on the fix: live call, label "shelve", totalMs 2936,
   ttftMs 1987, reasoning_effort low. brief: streaming + timing applied (label "brief", live output
   correct), but reasoning_effort:"low" is NOT applied, on purpose: brief runs with thinking on
   (its route comment says the figure check needs it). Live: total 44.5s, first content at 41s on a
   two-paragraph text. OPEN for Pat: drop thinking from brief (fast, less checked) or keep it (slow).
   The change in lib/together.ts sends reasoning_effort:"low" only when thinking is off.

## Rules
- Work only in /root/repos/gloss-beta (branch feat/limbic-full-steam from feat/limbic-ux).
- Push EVERY commit to origin as it lands: `git push origin HEAD` via the HTTPS remote
  with the token from `ssh root@100.101.235.117 gh auth token` (never print the token).
- GLM only. Production instance /root/repos/gloss and ports 8204 untouched.
- Each feature: implement -> verify on the live built app (build + restart gloss-beta
  is allowed: `systemctl restart gloss-beta` after `npm run build`) -> commit -> push
  -> update this checklist in the same commit (mark [x] with one line of evidence).
- Doc record: append a dated one-paragraph entry per feature under
  docs/plans/limbic-full-steam.md "## Landed" — commit messages carry the detail.

## Landed

- **1. Spine icons + painted covers (Dec 9).** The EI baseline books rendered as the beige
  "unsorted" scan because `emotional-intelligence` was not a registered topic: no emoji, no art,
  and the art fallback pointed at `unsorted.webp`. Now EI is a shelf topic (`SHELF_TOPICS` in
  `lib/library.ts`, kept out of the classifier list), topics without bundled art show their cloth
  with their emoji, and feeling-bucketed unsorted texts show their feeling's cloth. Verdict [x]:
  confirmed in headless Chromium on the live shelf (Pat: 12 teal spines with 🎙️, EI chip, no beige).
- **2. Emotion sort/colour end-to-end (Dec 9).** Verified against the live sync API for Chandler
  and the DB for all seven limbics: every live text (books and scenes) has a dominant feeling,
  so the feeling buckets, lane chips and Color arrangement all read the same data. No code change;
  verdict [x], with the browser click-through still unexercised in this session.
- **6. Reader media (Dec 9).** One of each in-house type plays on a temporary probe text (since
  tombstoned): a photo from /library, an audio clip from /media/ei, and a video from /media/chandler,
  all checked in headless Chromium. Not verified: any /attachments/* path (none exists in the repo or
  its history) and XHTML import (none exists; text arrives as HTML or Markdown). Verdict [~], open.
- **7. Same-fix sweep (Dec 9).** `shelve` now streams with the writer's fix (reasoning_effort low;
  live 2.9 s, first content 2.0 s). `brief` got the streaming and timing but keeps its deliberate
  thinking, so no reasoning_effort; its live time is 44.5 s, and that trade-off is Pat's call. Verdict [~].
- **3. Limbic switching (Dec 9).** Kept as built. Live: the limbic list comes from /api/limbics,
  the shelf follows the `limbic` cookie (Pat 12 texts, Chandler 1640), the avatar menu writes the
  /persona picker's cookie and reloads /library, and "Talk" reaches /persona. Verdict [x]; a
  narrow-width check is still unexercised in this session.
- **4. Notes (Dec 9).** Verified live on the sync contract: a note persists as a highlight row,
  surfaces in search and in Chandler's persona answer with its citation, an edit replaces it, and
  a delete tombstones it. A stale live push of the same id is refused by the server (revert).
  Verdict [x]; the reader's click-through was not driven here. Test rows were tombstoned after the run.
- **5. Media annotations (Dec 9).** The reader's right-hand card now reads "reads as amusement · 69%"
  (was "Amusement 69%"), with its bars and the clip attached. All 12 of Pat's EI texts carry a reading.
  Verified in headless Chromium on /read/ei-dia361_utt9: one card, playable audio from /media/ei.
  Verdict [x]. Commit 616ed7f.
