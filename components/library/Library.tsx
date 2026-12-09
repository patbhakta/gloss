"use client";

import { useUser } from "@clerk/nextjs";
import { startTransition, useCallback, useEffect, useMemo, useRef, useState, ViewTransition } from "react";
import { ChevronLeft, ChevronRight, LayoutGrid, Library as LibraryIcon, Search, Sunrise, X } from "lucide-react";
import { TopBar } from "@/components/ui/TopBar";
import { readingMinutes, tidyTitle, wordCount } from "@/lib/article";
import { forgetCover, paintAll } from "@/lib/covers";
import { SAMPLE_SHELF } from "@/lib/classics";
import { dominantEmotion, EMOTIONS, emotionLabel, SHELF_TOPICS, SORTS, sortBooks, TAGS, TOPIC, TOPICS, topicMeta, topicOf, customTopic, type Book, type Sort, type TagKey, type Topic, type TopicKey } from "@/lib/library";
import { hideSample, useLibraryPrefs } from "@/lib/library-prefs";
import { SAMPLES } from "@/lib/samples";
import { applySettings } from "@/lib/settings";
import { backfill } from "@/lib/shelving";
import { useStore } from "@/lib/store";
import { watchShelf } from "@/lib/sync";
import { AddButton, AddPanel, type AddTab } from "./AddPanel";
import { Arrivals, type Wave } from "./Arrivals";
import { Glyph } from "./Book";
import { BookOpen, type Origin } from "./BookOpen";
import { Shelf } from "./Shelf";
import { Today, useReviewDeck } from "./Today";
import { VaultChat } from "./VaultChat";
import { Starter } from "./Starter";
import { TopicGrid, TopicPage } from "./Topics";

type View = "shelf" | "topics";

const SEEN_KEY = "gloss:library-seen";
/** Samples stay on the shelf until it has this many texts of your own, or for good once opened, unless taken off. */
const SAMPLES_UNTIL = 6;

/**
 * Your library: everything on your shelf, sorted onto topics. The bookcase
 * arranges by topic, recency, colour or length; the topics view opens each
 * subject into a display of covers. Any book comes off the shelf into your
 * hands, and from there into the reader. New texts, yours or your agent's,
 * drop onto the shelf as they arrive.
 */
export function Library() {
  const { user, isSignedIn } = useUser();
  const hydrate = useStore((s) => s.hydrate);
  const hydrated = useStore((s) => s.hydrated);
  const library = useStore((s) => s.library);
  const progress = useStore((s) => s.progress);
  const highlights = useStore((s) => s.highlights);
  const shelveItem = useStore((s) => s.shelve);
  const removeFromLibrary = useStore((s) => s.removeFromLibrary);
  const prefs = useLibraryPrefs();

  const [view, setView] = useState<View>("shelf");
  const [topic, setTopic] = useState<TopicKey | null>(null);
  const [only, setOnly] = useState<TopicKey | null>(null);
  const [tag, setTag] = useState<TagKey | null>(null);
  const [lane, setLane] = useState<{ kind: "emotion" | "topic"; value: string } | null>(null);
  const [sort, setSort] = useState<Sort>("topic");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ id: string; origin: Origin } | null>(null);
  const [adding, setAdding] = useState<AddTab | null>(null);
  const [today, setToday] = useState(false);
  const { deck: todayDeck } = useReviewDeck();
  const [asking, setAsking] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  // The kinda layer: vector-closest texts for a query nothing on the shelf matches.
  const [semHits, setSemHits] = useState<{ id: string; title: string; snippet: string }[]>([]);
  const searchRef = useRef<HTMLInputElement>(null);
  const known = useRef<Set<string> | null>(null);
  const [lastSeen, setLastSeen] = useState(0);

  const read = useCallback((b: Book) => {
    window.location.assign(`/read/${b.id}`);
  }, []);

  useEffect(() => {
    hydrate();
    applySettings(useStore.getState().settings);
    try {
      setLastSeen(Number(localStorage.getItem(SEEN_KEY)) || 0);
      localStorage.setItem(SEEN_KEY, String(Date.now()));
    } catch {}
  }, [hydrate]);

  const [wave, setWave] = useState<Wave | null>(null);
  const waveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const closeWave = useCallback(() => {
    clearTimeout(waveTimer.current);
    setWave((w) => w && { ...w, leaving: true });
    waveTimer.current = setTimeout(() => setWave(null), 240);
  }, []);
  useEffect(() => () => clearTimeout(waveTimer.current), []);

  // Signed in, the shelf is checked every few seconds while it's open, so an agent's saves arrive as you look.
  useEffect(() => watchShelf(), []);

  // The top bar frosts over once the page moves under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 2);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // Anything that lands on the shelf while you look (an import, a sync from your agent) drops in.
  useEffect(() => {
    if (!hydrated) return;
    const ids = new Set(library.map((x) => x.id));
    if (!known.current) {
      known.current = ids;
      return;
    }
    const added = [...ids].filter((id) => !known.current!.has(id));
    known.current = ids;
    if (!added.length) return;
    setFresh((f) => new Set([...f, ...added]));
    // Each arrival's own timer, so a quick run of imports never leaves the early ones marked.
    for (const id of added) setTimeout(() => setFresh((f) => (f.has(id) ? new Set([...f].filter((x) => x !== id)) : f)), 2600);

    // And they gather on the arrivals card: one card per run, kept open while more keep coming.
    const items = library.filter((x) => added.includes(x.id) && x.origin !== "sample");
    if (!items.length) return;
    const byAgent = items.find((x) => x.addedBy === "agent");
    setWave((w) => {
      const cur = w && !w.done && !w.leaving ? w : null;
      return { ids: [...(cur?.ids ?? []), ...items.map((x) => x.id)], agent: Boolean(cur?.agent || byAgent), via: cur?.via ?? byAgent?.addedVia, done: false };
    });
    // An agent's saves come in batches a few seconds apart; the run is over once it goes quiet.
    clearTimeout(waveTimer.current);
    waveTimer.current = setTimeout(() => {
      setWave((w) => w && { ...w, done: true });
      waveTimer.current = setTimeout(closeWave, 9000);
    }, byAgent ? 14_000 : 6000);
  }, [hydrated, library, closeWave]);

  // Texts shelved before the library existed are sorted onto topics the first time it opens.
  useEffect(() => {
    if (hydrated) void backfill(useStore.getState().library);
  }, [hydrated, library.length]);

  // Painted covers, when they're turned on: one at a time, for every sorted text without one.
  useEffect(() => {
    if (hydrated && prefs.paintedCovers) void paintAll(useStore.getState().library);
  }, [hydrated, prefs.paintedCovers, library]);

  const own = library.filter((x) => x.origin !== "sample" && x.id && x.title);
  const books = useMemo(() => {
    const read = (id: string) => (hydrated ? progress[id]?.pct ?? 0 : 0);
    const marks = (id: string) => (hydrated ? (highlights[id] ?? []).length : 0);
    const mine: Book[] = library.map((x) => ({
      id: x.id,
      title: tidyTitle(x.title),
      author: bylineOf(x),
      year: x.year,
      url: x.sourceUrl,
      topic: topicOf(x.topic),
      minutes: readingMinutes(x.words),
      dek: x.dek,
      tags: x.tags ?? [],
      emotions: x.emotions ?? [],
      emotion: dominantEmotion(x.emotions),
      favorite: Boolean(x.favorite),
      pct: read(x.id),
      highlights: marks(x.id),
      added: x.addedAt,
      finished: x.finishedAt,
      image: x.image,
      cover: x.cover,
      agent: x.addedBy === "agent",
      sample: false,
    }));
    const samples: Book[] = SAMPLES.filter((a) => !prefs.hiddenSamples.includes(a.id) && (own.length < SAMPLES_UNTIL || read(a.id) > 0)).map((a) => ({
      id: a.id,
      title: a.title,
      author: a.author ?? "",
      year: Number(a.published?.match(/\d{4}/)?.[0]) || undefined,
      topic: SAMPLE_SHELF[a.id]?.topic ?? "unsorted",
      minutes: readingMinutes(wordCount(a)),
      dek: a.dek,
      tags: [],
      emotions: [],
      favorite: false,
      pct: read(a.id),
      highlights: marks(a.id),
      added: 0,
      cover: SAMPLE_SHELF[a.id]?.cover,
      agent: false,
      sample: true,
    }));
    return mine;
    // `own.length` is derived from `library`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library, progress, highlights, hydrated]);

  const sorted = useMemo(() => sortBooks(books, sort), [books, sort]);

/** Classic DP edit distance with an early out once past the budget. */
function editsWithin(a: string, b: string, budget: number): boolean {
  if (a === b) return true;
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > budget) return false;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= n; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > budget) return false;
    prev = cur;
  }
  return prev[n] <= budget;
}

  const match = useCallback(
    (b: Book) => {
      const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
      const t = tag ? TAGS.find((x) => x.key === tag)! : null;
      if (t && !t.test(b)) return false;
      if (lane && !(lane.kind === "emotion" ? b.emotions.includes(lane.value) : b.tags.includes(lane.value))) return false;
      // Exact first; then the kinda layer: a typo or two still matches
      // (monika -> Monica). Edit distance over whole tokens, no model needed.
      const hay = `${b.title} ${b.author} ${topicMeta(b.topic).name} ${b.tags.join(" ")} ${b.year ?? ""}`.toLowerCase();
      const toks = hay.split(/[^a-z0-9]+/).filter(Boolean);
      return words.every((w) => {
        if (hay.includes(w)) return true;
        if (w.length < 4) return false;
        const allow = w.length >= 7 ? 2 : 1;
        return toks.some((t2) => Math.abs(t2.length - w.length) <= allow && editsWithin(w, t2, allow));
      });
    },
    [q, tag, lane]
  );
  const shownCount = hydrated ? books.filter(match).length : 0;
  const shown = useMemo(() => new Set(sorted.filter((b) => (!only || b.topic === only) && match(b)).map((b) => b.id)), [sorted, only, match]);

  const topics = useMemo(
    () => {
      const customKeys = [...new Set(books.map((b) => b.topic))].filter((k) => !(k in TOPIC) && k !== "unsorted");
      const all = [...TOPICS, ...SHELF_TOPICS, ...customKeys.map(customTopic)];
      return all.map((t) => ({ topic: t, books: books.filter((b) => b.topic === t.key).sort((a, b) => b.added - a.added) })).filter((x) => x.books.length);
    },
    [books]
  );

  const stats = useMemo(() => {
    const mins = books.reduce((n, b) => n + b.minutes, 0);
    return {
      count: books.length,
      topics: topics.filter((t) => t.topic.key !== "unsorted").length,
      hours: Math.max(1, Math.round(mins / 60)),
      reading: books.filter((b) => b.pct > 0 && b.pct < 1).length,
      read: books.filter((b) => b.pct >= 1).length,
    };
  }, [books, topics]);

  const fromAgent = useMemo(() => (lastSeen ? books.filter((b) => b.agent && b.added > lastSeen) : []), [books, lastSeen]);

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!q.trim() || q.trim().length < 3 || shownCount > 0) { setSemHits([]); return; }
      try {
        const r = await fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: q.trim() }) });
        const d = await r.json();
        const byId = new Map(books.map((b) => [b.id, b]));
        const seen = new Set<string>();
        const hits = [...(d.semantic ?? []), ...(d.literal ?? [])]
          .filter((h: { articleId: string }) => { if (seen.has(h.articleId)) return false; seen.add(h.articleId); return byId.has(h.articleId); })
          .slice(0, 4)
          .map((h: { articleId: string; snippet: string }) => ({ id: h.articleId, title: byId.get(h.articleId)!.title, snippet: h.snippet }));
        setSemHits(hits);
      } catch { setSemHits([]); }
    }, 350);
    return () => clearTimeout(t);
  }, [q, shownCount, books]);

  // Search finds what's on the spines; Ask understands what's inside them.
  // One box, two depths - never two places to type.
  const askLib = useCallback(() => {
    const seed = q.trim();
    if (seed) setAsking(seed);
  }, [q]);

  const go = useCallback((to: { view: View; topic?: TopicKey | null }) => {
    startTransition(() => {
      setView(to.view);
      setTopic(to.topic ?? null);
      setQ("");
    if (to.view === "shelf") { setTag(null); setLane(null); }
    });
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  // "/" to search, wherever you are; Esc steps back out of a topic.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (open || adding || e.metaKey || e.ctrlKey || (e.target as HTMLElement).closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "Escape" && topic) go({ view: "topics" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, adding, topic, go]);

  const openBook = open ? books.find((b) => b.id === open.id) ?? null : null;
  const first = user?.firstName;
  const owner = user?.fullName || first || "A Gloss reader";
  const T = topic ? topicMeta(topic) : null;
  const topicBooks = useMemo(() => (topic ? books.filter((b) => b.topic === topic).sort((a, b) => b.added - a.added).filter(match) : []), [topic, books, match]);
  const screen = topic ? `topic-${topic}` : view;

  const searchBox = (
    <label className="lib-search">
      <Search size={15} className="shrink-0 text-ink-4" aria-hidden />
      <input ref={searchRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder={T ? `Search or ask ${T.name}` : "Search or ask the limbic"} aria-label="Search or ask the limbic" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); askLib(); } }} />
      {q ? (
        <>
          {q.trim() && !asking && (
            <button type="button" onClick={askLib} className="whitespace-nowrap rounded-full bg-ink-1 px-2 py-0.5 text-[11px] text-paper" aria-label="Ask the library about this">Ask ⏎</button>
          )}
          <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="grid size-5 place-items-center rounded-full text-ink-3 hover:bg-sunk">
            <X size={13} />
          </button>
        </>
      ) : (
        <kbd className="max-sm:hidden">/</kbd>
      )}
    </label>
  );

  const tagChips = (pool: Book[]) =>
    TAGS.map((t) => {
      const n = pool.filter(t.test).length;
      if (!n) return null;
      return (
        <Chip key={t.key} on={tag === t.key} onClick={() => setTag(tag === t.key ? null : t.key)}>
          <Glyph k={t.key} size={18} /> {t.label} <span className="lib-n">{n}</span>
        </Chip>
      );
    });

  const laneChips = (pool: Book[]) => {
    const topicTags = [...new Set(pool.flatMap((b) => b.tags))].sort();
    const emotions = EMOTIONS.filter((e) => pool.some((b) => b.emotions.includes(e)));
    return (
      <>
        {emotions.map((e) => {
          const n = pool.filter((b) => b.emotions.includes(e)).length;
          return <Chip key={`emotion-${e}`} on={lane?.kind === "emotion" && lane.value === e} onClick={() => setLane(lane?.kind === "emotion" && lane.value === e ? null : { kind: "emotion", value: e })}>{emotionLabel(e)} <span className="lib-n">{n}</span></Chip>;
        })}
        {topicTags.map((t) => {
          const n = pool.filter((b) => b.tags.includes(t)).length;
          return <Chip key={`topic-${t}`} on={lane?.kind === "topic" && lane.value === t} onClick={() => setLane(lane?.kind === "topic" && lane.value === t ? null : { kind: "topic", value: t })}>{t} <span className="lib-n">{n}</span></Chip>;
        })}
      </>
    );
  };

  return (
    <div className="library relative z-[1] min-h-dvh">
      <div className="lib-top" data-scrolled={scrolled || undefined}>
        <TopBar here="library" onLibrary={() => go({ view: topic ? "topics" : view })} />
      </div>

      <main className="mx-auto w-full max-w-[1180px] px-4 pb-32 sm:px-8">
        {!T && (
          <section className="lib-hero">
            <div className="lib-hero-row">
              <div className="min-w-0">
                <h1 className="lib-title">{first ? `${first}'s limbic` : "Your limbic"}</h1>
                {/* Its height is kept while the shelf is read, so the tools below never jump. */}
                <p className="lib-stats">
                  {hydrated && (
                    <>
                      <span>
                        <b>{stats.count}</b> {stats.count === 1 ? "text" : "texts"}
                      </span>
                      {stats.topics > 0 && (
                        <span>
                          <b>{stats.topics}</b> {stats.topics === 1 ? "topic" : "topics"}
                        </span>
                      )}
                      <span>
                        <b>{stats.hours}</b> {stats.hours === 1 ? "hour" : "hours"} of reading
                      </span>
                      {stats.reading > 0 && (
                        <span>
                          <b>{stats.reading}</b> in progress
                        </span>
                      )}
                      {stats.read > 0 && (
                        <span>
                          <b>{stats.read}</b> read
                        </span>
                      )}
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {hydrated && todayDeck.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setToday(true)}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-rule-strong bg-raised px-4 text-[13.5px] font-medium text-ink shadow-[0_1px_0_rgb(0_0_0/0.03),0_6px_18px_-10px_rgb(0_0_0/0.22)] transition-transform active:scale-[0.98]"
                  >
                    <Sunrise size={16} strokeWidth={1.8} aria-hidden />
                    Today <span className="tabular-nums text-ink-3">· {todayDeck.length}</span>
                  </button>
                )}
                <AddButton onClick={() => setAdding("agent")} />
              </div>
            </div>
            {fromAgent.length > 0 && (
              <button type="button" className="lib-news" onClick={() => (setTag("agent"), setOnly(null), go({ view: "shelf" }))}>
                <Glyph k="agent" size={22} />
                {fromAgent.length} new from your agent since you last looked
              </button>
            )}
          </section>
        )}

        {T ? (
          <div className="lib-tools is-topic">
            <button type="button" onClick={() => go({ view: "topics" })} className="lib-back">
              <ChevronLeft size={16} /> All topics
            </button>
            <AddButton compact onClick={() => setAdding("agent")} />
          </div>
        ) : (
          <div className="lib-tools">
            <ViewSwitch view={view} onChange={(v) => go({ view: v })} />
            {searchBox}
            {view === "shelf" && (
              <div className="lib-sort" role="radiogroup" aria-label="Arrange by">
                <span className="px-2 text-[12.5px] text-ink-4 max-md:hidden">Arrange by</span>
                {SORTS.map((s) => (
                  <button key={s.key} type="button" role="radio" aria-checked={sort === s.key} onClick={() => setSort(s.key)}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {view === "shelf" && !T && (
          <ChipRow label="Filter">
            <Chip on={!only && !tag && !lane} onClick={() => (setOnly(null), setTag(null), setLane(null))}>
              All <span className="lib-n">{books.length}</span>
            </Chip>
            {topics.map(({ topic: t, books: bs }) => (
              <Chip key={t.key} on={only === t.key} color={t.shades[0]} onClick={() => (setLane(null), setOnly(only === t.key ? null : t.key))}>
                {t.emoji ? <span aria-hidden className="leading-none">{t.emoji}</span> : <Glyph k={t.key} size={18} />} {t.name} <span className="lib-n">{bs.length}</span>
              </Chip>
            ))}
            {TAGS.some((t) => books.some(t.test)) && <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 self-center bg-rule-strong" />}
            {tagChips(books)}
            {books.some((b) => b.emotions.length || b.tags.length) && <span aria-hidden className="mx-1.5 h-4 w-px shrink-0 self-center bg-rule-strong" />}
            {laneChips(books)}
          </ChipRow>
        )}

        <ViewTransition key={screen} enter="lib-enter" exit="lib-exit" default="none">
          <div className="lib-screen">
            {T ? (
              <TopicPage
                topic={T}
                books={topicBooks}
                tools={
                  <div className="lib-tools mt-8">
                    {searchBox}
                    <div className="lib-chips no-scrollbar">{tagChips(books.filter((b) => b.topic === T.key))}</div>
                  </div>
                }
              />
            ) : view === "shelf" ? (
              <>
                {hydrated && books.length === 0 && isSignedIn ? (
                  <div className="grid min-h-[280px] place-items-center py-16 text-center" aria-live="polite" aria-busy="true">
                    <div>
                      <div className="mx-auto mb-3 size-5 animate-spin rounded-full border-2 border-rule border-t-ink-2" aria-hidden />
                      <p className="font-serif text-[22px] text-ink">Opening your shelf…</p>
                      <p className="mt-1 text-[13px] text-ink-3">Fetching your saved texts and notes.</p>
                    </div>
                  </div>
                ) : hydrated && (
                  <Shelf
                    books={sorted}
                    shown={shown}
                    sort={sort}
                    openId={open?.id ?? null}
                    fresh={fresh}
                    onLabel={sort === "topic" ? (k) => go({ view: "topics", topic: k as TopicKey }) : undefined}
                  />
                )}
                {hydrated && shown.size === 0 && books.length > 0 && (
                  <div className="py-6 text-center">
                    <p className="text-[14px] text-ink-3">Nothing on the shelves matches{q ? <> &ldquo;{q}&rdquo;</> : ""}.</p>
                    {semHits.length > 0 && (
                      <div className="mx-auto mt-3 max-w-md">
                        <p className="text-[12.5px] text-ink-4">Closest inside your texts:</p>
                        <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
                          {semHits.map((h) => (
                            <a key={h.id} href={`/read/${h.id}`} title={h.snippet} className="rounded-full border border-edge px-2.5 py-1 text-[12.5px] text-ink-2 transition hover:bg-sunk">
                              {h.title}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {hydrated && own.length < SAMPLES_UNTIL ? (
                  <Starter count={own.length} signedIn={Boolean(isSignedIn)} onAdd={setAdding} />
                ) : (
                  hydrated && <p className="lib-hint">Click a spine to take it down. Arrow keys walk the shelf.</p>
                )}
              </>
            ) : (
              <TopicGrid topics={topics} onPick={(t: Topic) => go({ view: "topics", topic: t.key })} />
            )}
          </div>
        </ViewTransition>
      </main>

      {open && openBook && (
        <BookOpen
          key={open.id}
          book={openBook}
          origin={open.origin}
          owner={owner}
          onRead={read}
          onShelve={(b, patch) => shelveItem(b.id, patch)}
          onRemove={(b) => {
            setOpen(null);
            if (b.sample) return hideSample(b.id);
            removeFromLibrary(b.id);
            void forgetCover(b.id);
          }}
          onClose={() => {
            const id = open.id;
            setOpen(null);
            requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-book="${id}"]`)?.focus({ preventScroll: true }));
          }}
        />
      )}

      {today && <Today onClose={() => setToday(false)} />}

      {wave && (
        <Arrivals
          wave={wave}
          books={wave.ids.flatMap((id) => books.find((b) => b.id === id) ?? [])}
          onClose={closeWave}
          onShow={() => {
            closeWave();
            setAdding(null);
            setTag(null);
            setOnly(null);
            setSort("recent");
            go({ view: "shelf" });
          }}
          onRemove={() => {
            closeWave();
            if (open && wave.ids.includes(open.id)) setOpen(null);
            for (const id of wave.ids) {
              removeFromLibrary(id);
              void forgetCover(id);
            }
          }}
        />
      )}
      {adding && <AddPanel tab={adding} onTab={setAdding} onClose={() => setAdding(null)} signedIn={Boolean(isSignedIn)} />}
      {asking !== null && <VaultChat seed={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}

/** Who wrote it, or failing that where it is from: a site's name without its domain ending, a file without its extension. */
function bylineOf(x: { author?: string; source?: string; origin?: string }): string {
  if (x.author) return x.author;
  const src = x.source?.split(",")[0].trim();
  if (src) return src.replace(/^www\./, "").replace(/\.(pdf|txt|md|markdown)$/i, "").replace(/\.(com|org|net|io|ai|dev|co|edu|blog|app)(\.[a-z]{2})?$/i, "");
  return x.origin === "paste" ? "Pasted text" : x.origin === "file" ? "A file" : "Saved";
}

/**
 * Filters on one line, however many topics there are: the row scrolls, fades
 * at an edge with more beyond it, and offers an arrow there to page along.
 */
function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ l: false, r: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () =>
      setEdges((e) => {
        const l = el.scrollLeft > 2;
        const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
        return e.l === l && e.r === r ? e : { l, r };
      });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    const mo = new MutationObserver(read);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    el.addEventListener("scroll", read, { passive: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
      el.removeEventListener("scroll", read);
    };
  }, []);
  const page = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * Math.max(200, ref.current.clientWidth * 0.6), behavior: "smooth" });
  return (
    <div className="lib-chip-row" data-l={edges.l || undefined} data-r={edges.r || undefined}>
      <div ref={ref} className="lib-chips no-scrollbar" role="group" aria-label={label}>
        {children}
      </div>
      <button type="button" className="lib-chip-page is-l" aria-label="Scroll filters left" tabIndex={-1} onClick={() => page(-1)}>
        <ChevronLeft size={15} />
      </button>
      <button type="button" className="lib-chip-page is-r" aria-label="Scroll filters right" tabIndex={-1} onClick={() => page(1)}>
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

function Chip({ on, color, onClick, children }: { on: boolean; color?: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className="lib-chip" style={color ? { ["--c" as string]: color } : undefined}>
      {children}
    </button>
  );
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div className="lib-switch" role="radiogroup" aria-label="View" data-view={view}>
      <span className="lib-switch-pill" aria-hidden />
      <button type="button" role="radio" aria-checked={view === "shelf"} onClick={() => onChange("shelf")}>
        <LibraryIcon size={15} /> Shelf
      </button>
      <button type="button" role="radio" aria-checked={view === "topics"} onClick={() => onChange("topics")}>
        <LayoutGrid size={15} /> Topics
      </button>
    </div>
  );
}
