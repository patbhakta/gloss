"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { ArrowRight } from "lucide-react";
import { tidyTitle } from "@/lib/article";
import { DAILY, keepInRotation, retire, todaysReview } from "@/lib/review";
import { useStore } from "@/lib/store";

/**
 * The day's few highlights to look back on, from the books on your shelf.
 * Shared by the library's Today button and the review itself, so the logic
 * lives once.
 */
export function useReviewDeck() {
  const hydrated = useStore((s) => s.hydrated);
  const highlights = useStore((s) => s.highlights);
  const library = useStore((s) => s.library);

  const titleOf = useMemo(() => {
    const m = new Map<string, { title: string; author?: string }>();
    for (const x of library) m.set(x.id, { title: x.title, author: x.author });
    return m;
  }, [library]);

  const all = useMemo(() => Object.values(highlights).flat().filter((h) => titleOf.has(h.articleId)), [highlights, titleOf]);
  const { deck, done } = useMemo(() => todaysReview(all), [all]);

  return { hydrated, titleOf, deck, done };
}

/**
 * Today's review, in the library: one highlight at a time, on a sheet laid
 * over the shelf. Keep it and it comes back later; mark it done and it leaves
 * the review. When the day's few are seen, it settles. Esc puts it away.
 */
export function Today({ onClose }: { onClose: () => void }) {
  const updateHighlight = useStore((s) => s.updateHighlight);
  const { titleOf, deck, done } = useReviewDeck();
  const keepRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const pick = deck[0];
  const src = pick ? titleOf.get(pick.articleId) : undefined;
  const total = Math.min(DAILY, done + deck.length);

  useEffect(() => {
    if (pick) keepRef.current?.focus({ preventScroll: true });
    else closeRef.current?.focus({ preventScroll: true });
  }, [pick?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const onKeep = () => pick && updateHighlight(pick.articleId, pick.id, { review: keepInRotation(pick) });
  const onDone = () => pick && updateHighlight(pick.articleId, pick.id, { review: retire(pick) });

  return createPortal(
    <div className="ob-stage" role="dialog" aria-modal aria-label="Today, from your highlights">
      <div className="ob-backdrop" onClick={onClose} />
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="relative flex w-full max-w-[620px] flex-col gap-4">
          <p className="flex items-center justify-between text-[13px] text-ink-3">
            <span>
              Today, from your highlights
              {total > 1 && pick && <span className="ml-2 font-normal tabular-nums text-ink-4">{`${done + 1} of ${total}`}</span>}
            </span>
            <button type="button" onClick={onClose} className="rounded-full px-3 py-1 text-ink-3 transition-colors hover:bg-sunk hover:text-ink">
              Close <kbd className="ml-1 font-sans text-[11px]">Esc</kbd>
            </button>
          </p>

          {pick && src ? (
            <div key={pick.id} className="desk-tile is-review">
              <Link href={`/read/${pick.articleId}?hl=${pick.id}`} className="group flex min-w-0 flex-1 flex-col">
                <blockquote className="line-clamp-3 font-serif text-[19px] leading-[1.45] text-ink [font-variation-settings:'opsz'_24]">
                  <span className="m-hl" data-c={pick.color && pick.color !== "yellow" ? pick.color : undefined}>
                    {pick.anchor.quote.trim()}
                  </span>
                </blockquote>
                {pick.note && <p className="mt-1.5 text-[13.5px] text-ink-2">{pick.note}</p>}
                <p className="desk-source">
                  <span className="truncate">
                    {tidyTitle(src.title)}
                    {src.author ? `, ${src.author}` : ""}
                  </span>
                  <ArrowRight size={13} className="desk-source-go" aria-hidden />
                </p>
              </Link>
              <div className="flex shrink-0 flex-col items-stretch justify-center gap-1.5 border-l border-rule pl-5 max-sm:flex-row max-sm:border-l-0 max-sm:border-t max-sm:pl-0 max-sm:pt-3">
                <button
                  ref={keepRef}
                  type="button"
                  onClick={onKeep}
                  data-tip="Keep it coming back"
                  data-tip-hint="In a few days, then less often"
                  className="h-9 rounded-full bg-ink px-4 text-[13px] font-medium text-bg transition-transform active:scale-[0.97]"
                >
                  Keep
                </button>
                <button
                  type="button"
                  onClick={onDone}
                  data-tip="Done with this one"
                  data-tip-hint="It stays a highlight, but leaves the review"
                  className="h-9 rounded-full px-4 text-[13px] text-ink-3 transition-colors hover:bg-sunk hover:text-ink"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="desk-tile is-review items-center justify-center text-center">
              <p className="font-serif text-[18px] text-ink">{done > 0 ? `That's today's ${done}` : "Nothing to review today"}</p>
            </div>
          )}

          {!pick && (
            <div className="flex justify-center">
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                className="h-9 rounded-full bg-ink px-5 text-[13px] font-medium text-bg transition-transform active:scale-[0.97]"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
