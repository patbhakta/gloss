"use client";

import { memo, useEffect, useState } from "react";
import { paintedUrl } from "@/lib/covers";
import { topicMeta, iconSrc, lookOf, hasTopicArt, emotionLabel, EMOTION_CLOTH, TOPIC, topicArtSrc, type Book, type EmotionKey, type Look, type TagKey, type Topic, type TopicKey } from "@/lib/library";

/** One of the library's own emoji: a small clay figure for a topic or a tag. */
export function Glyph({ k, size = 18, className = "" }: { k: TopicKey | TagKey; size?: number; className?: string }) {
  // A topic with no clay figure of its own shows its emoji (the feelings, the EI baseline).
  const emoji = TOPIC[k]?.emoji;
  if (emoji) return <span aria-hidden className={`glyph glyph-emoji ${className}`} style={{ width: size, height: size, fontSize: size * 0.82 }}>{emoji}</span>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={iconSrc(k)} alt="" width={size} height={size} draggable={false} decoding="async" className={`glyph ${className}`} />;
}

const lastName = (a: string) => a.split(/&|,| and /)[0].trim().split(/\s+/).slice(-1)[0] || a;

/** A book seen end-on: cloth, a title running down it, the author at the foot. */
export const Spine = memo(function Spine({ book, look = lookOf(book) }: { book: Book; look?: Look }) {
  const { w, h, color, fg, style } = look;
  const t = topicMeta(book.topic);
  const wide = w >= 52;
  const by = lastName(book.author);
  // The author across the foot, as large as fits; on a spine too slim for the
  // whole name, it runs down after the title instead of being cut off.
  const bySize = Math.min(11, w * 0.22, (w - 12) / Math.max(1, by.length * 0.56));
  const narrow = w < 44 || bySize < 8;
  // Fit the title down the spine: shrink a long one, within reason, before it is cut short.
  const per = style === "sans" ? 0.54 : 0.5;
  const room = h - (style === "label" ? 92 : style === "bands" ? 96 : 70);
  const chars = book.title.length + (narrow ? by.length * 0.8 + 2 : 0);
  const base = Math.max(10.5, Math.min(15.5, w * 0.36)) * (style === "sans" ? 0.86 : 1);
  const size = Math.max(9, Math.min(base, (room * (wide ? 2 : 1)) / (chars * per)));
  const reading = book.pct > 0 && book.pct < 1;
  return (
    <div
      className={`spine ${narrow ? "is-narrow" : ""} ${wide ? "is-wide" : ""}`}
      data-style={style}
      data-light={look.light || undefined}
      style={{ width: w, height: h, background: color, color: fg, ["--fg" as string]: fg }}
    >
      {reading && <span className="spine-ribbon" aria-hidden />}
      {style === "bands" && (
        <>
          <span className="spine-bands top" />
          <span className="spine-bands bottom" />
        </>
      )}
      {style === "foil" && <span className="spine-orn">{book.favorite ? "★" : "◆"}</span>}
      {t.emoji ? (
        <span aria-hidden className="spine-emoji" style={{ fontSize: Math.min(16, w * 0.34) }}>{t.emoji}</span>
      ) : (
        style === "sans" && <Glyph k={t.key} size={15} className="spine-emoji" />
      )}
      <span className={`spine-title-wrap ${style === "label" ? "is-label" : ""}`}>
        <span className="spine-title" style={{ fontSize: size }}>
          {book.title}
          {narrow && <span className="spine-by">{by}</span>}
        </span>
      </span>
      {!narrow && (
        <span className="spine-author" style={{ fontSize: bySize }}>
          {by}
        </span>
      )}
    </div>
  );
});

/**
 * A topic's own plate when it has no bundled picture: its cloth, with its emoji
 * (or initial) set in the middle. Replaces the beige "unsorted" art that used to
 * stand in for every topic without one.
 */
export function TopicCloth({ topic, reveal = false }: { topic: string; reveal?: boolean }) {
  const t = topicMeta(topic);
  return <Cloth shades={t.shades} mark={t.emoji ?? t.name.charAt(0)} reveal={reveal} />;
}

/** An unsorted text with a feeling wears that feeling's cloth, the same colour as its spine. */
function FeelingCloth({ emotion, reveal = false }: { emotion: EmotionKey; reveal?: boolean }) {
  return <Cloth shades={EMOTION_CLOTH[emotion]} mark={emotionLabel(emotion).charAt(0)} reveal={reveal} />;
}

function Cloth({ shades, mark, reveal }: { shades: Topic["shades"]; mark: string; reveal: boolean }) {
  return (
    <span aria-hidden className={`plate-cloth ${reveal ? "is-revealing" : ""}`} style={{ background: shades[0], color: shades[3] }}>
      <span className="plate-mark">{mark}</span>
    </span>
  );
}

/**
 * The picture on a cover, best first: a painted cover (bundled, or painted for
 * this text), then the page's own picture printed in the topic's ink, then the
 * topic's plate.
 */
export function Plate({ book, reveal = false }: { book: Book; reveal?: boolean }) {
  const [painted, setPainted] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (book.cover !== "painted") return;
    let live = true;
    void paintedUrl(book.id).then((u) => live && setPainted(u));
    return () => {
      live = false;
    };
  }, [book.id, book.cover]);

  const cls = reveal ? "is-revealing" : "";
  if (book.cover?.startsWith("/") || painted) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={painted ?? book.cover} alt="" decoding="async" draggable={false} className={cls} />;
  }
  if (book.image && !broken) {
    const t = topicMeta(book.topic);
    return (
      <span className="duotone" style={{ ["--ink-c" as string]: t.shades[2] }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={book.image} alt="" decoding="async" loading="lazy" draggable={false} referrerPolicy="no-referrer" className={cls} onError={() => setBroken(true)} />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  if (book.topic === "unsorted" && book.emotion) return <FeelingCloth emotion={book.emotion} reveal={reveal} />;
  if (!hasTopicArt(book.topic)) return <TopicCloth topic={book.topic} reveal={reveal} />;
  return <img src={topicArtSrc(book.topic)} alt="" decoding="async" draggable={false} className={cls} />;
}

/**
 * The front of a book, for face-out display and for the book in your hands.
 * Sized by its container, so the same cover works at any scale.
 */
export const Cover = memo(function Cover({ book, look = lookOf(book), draw = false }: { book: Book; look?: Look; draw?: boolean }) {
  const t = topicMeta(book.topic);
  return (
    <div className="cover" data-light={look.light || undefined} style={{ background: look.color, color: look.fg }}>
      <div className="cover-plate">
        <Plate book={book} reveal={draw} />
      </div>
      <div className="cover-type">
        <p className="cover-kicker">
          <Glyph k={t.key} size={14} className="cover-glyph" />
          <span>{t.name}</span>
          {book.year && <span className="tabular-nums">{book.year}</span>}
        </p>
        <p className="cover-title">{book.title}</p>
        <p className="cover-author">{book.author}</p>
      </div>
      <span className="cover-hinge" aria-hidden />
    </div>
  );
});
