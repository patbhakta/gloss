/**
 * The library: every text on your shelf, shelved by topic. A fixed set of
 * topics, each with a cloth colour (four shades, so its books look like a
 * set), a painted plate and a small clay icon. Books get their spine, height
 * and colour from their id, so the same book always looks the same.
 *
 * Shared by the client (the shelves) and the server (the classifier and the
 * agent server): no React, no store, no fetches.
 */

export type TopicKey = string;
export type FixedTopicKey =
  | "ai"
  | "programming"
  | "infra"
  | "data"
  | "security"
  | "tech"
  | "design"
  | "product"
  | "startups"
  | "business"
  | "work"
  | "economics"
  | "money"
  | "science"
  | "health"
  | "mind"
  | "climate"
  | "philosophy"
  | "history"
  | "politics"
  | "culture"
  | "writing"
  | "learning"
  | "living"
  | "unsorted";

export type Topic = {
  key: string;
  name: string;
  /** Cloth shades: [base, light, deep, pale]. */
  shades: [string, string, string, string];
  blurb: string;
  /** What belongs here, for the classifier. */
  hint: string;
  /** The two inks, for a painted cover in this topic. */
  inks: string;
  /** When a topic shows as an emoji instead of a clay figure (the feelings). */
  emoji?: string;
};

export const TOPICS: Topic[] = [
  { key: "ai", name: "AI", shades: ["#5b4a9e", "#7a68bf", "#3b2f6e", "#a597d6"], inks: "deep violet and soft lavender", hint: "machine learning, language models, AI research, AI products and agents", blurb: "Machines that learn: models, agents, research and what it all means." },
  { key: "programming", name: "Programming", shades: ["#2f4f8f", "#4a6fb3", "#1d3263", "#8aa6d8"], inks: "navy blue and cornflower blue", hint: "software engineering, languages, code, developer tools, open source, engineering practice", blurb: "How software is made, and the people who make it." },
  { key: "infra", name: "Infrastructure", shades: ["#6b6a2a", "#8b8a43", "#4a491a", "#bdbb7f"], inks: "olive and pale khaki", hint: "systems, cloud, GPUs, inference, databases, distributed systems, performance, devops", blurb: "The machinery underneath: systems, chips, clouds and the bills that come with them." },
  { key: "data", name: "Data", shades: ["#2a6f8a", "#4a90a8", "#1a4c60", "#8fc0d0"], inks: "petrol blue and pale aqua", hint: "data science, analytics, statistics, visualisation, data engineering", blurb: "Counting things carefully, and showing what the numbers say." },
  { key: "security", name: "Security", shades: ["#3d4a52", "#5b6a73", "#262f35", "#9aa8b0"], inks: "slate grey and steel blue", hint: "security, privacy, cryptography, attacks, trust", blurb: "Locks, keys, and the people trying both." },
  { key: "tech", name: "Tech & internet", shades: ["#3e6c9e", "#5e8cbe", "#284b70", "#a3c2e2"], inks: "cobalt and sky blue", hint: "the tech industry, platforms, internet culture, gadgets, big tech news", blurb: "The industry, the platforms and the internet we live on." },
  { key: "design", name: "Design", shades: ["#c0603a", "#d9805a", "#8f4224", "#efb698"], inks: "coral and apricot", hint: "design, UX, typography, interfaces, craft, architecture", blurb: "How things look, feel and work." },
  { key: "product", name: "Product", shades: ["#8a5a9e", "#a87abb", "#62406f", "#cfb0dc"], inks: "mauve and lilac", hint: "product management, building products, user research, launches, growth", blurb: "Deciding what to build, and finding out if it worked." },
  { key: "startups", name: "Startups", shades: ["#a43848", "#c65767", "#782333", "#e39aa5"], inks: "crimson and dusty rose", hint: "startups, founders, fundraising, venture capital, go to market", blurb: "Building things people want, from the first users onward." },
  { key: "business", name: "Business", shades: ["#7a5230", "#9a7050", "#563820", "#c9a585"], inks: "walnut brown and tan", hint: "companies, strategy, management, markets, competition", blurb: "Companies, strategy and how markets move." },
  { key: "work", name: "Work & careers", shades: ["#7a4b32", "#9a6a4e", "#563220", "#c9a088"], inks: "chestnut brown and soft peach", hint: "careers, hiring, leadership, teams, productivity at work, remote work", blurb: "Jobs, teams, and doing good work for a long time." },
  { key: "economics", name: "Economics", shades: ["#40705a", "#5f9078", "#2a4e3e", "#a0c8b4"], inks: "jade green and mint", hint: "economics, policy, trade, labour markets, macro", blurb: "Incentives, trade-offs and how the whole system behaves." },
  { key: "money", name: "Money", shades: ["#8a7a20", "#a89838", "#5f5410", "#d6ca82"], inks: "old gold and pale brass", hint: "personal finance, investing, markets, crypto", blurb: "Saving, investing and the stories we tell about money." },
  { key: "science", name: "Science", shades: ["#3a6b45", "#5a8d5e", "#274a30", "#9cc29a"], inks: "forest green and sage", hint: "physics, biology, chemistry, maths, space, research and how science works", blurb: "How the world works, and how we find out." },
  { key: "health", name: "Health", shades: ["#b5485e", "#cf6a7e", "#86303f", "#eda9b6"], inks: "raspberry red and blush pink", hint: "health, medicine, fitness, nutrition, sleep", blurb: "Bodies, medicine and staying well." },
  { key: "mind", name: "Mind", shades: ["#4c5fa8", "#6c7ec4", "#33427a", "#aab6e6"], inks: "periwinkle and indigo", hint: "psychology, neuroscience, behaviour, habits, decision making", blurb: "Why we think, feel and decide the way we do." },
  { key: "climate", name: "Climate & energy", shades: ["#4f7f3a", "#6f9f55", "#355a25", "#aed096"], inks: "leaf green and lime", hint: "climate change, energy, environment, sustainability", blurb: "Energy, the planet and what we do next." },
  { key: "philosophy", name: "Philosophy", shades: ["#5e4b7a", "#7c6a99", "#3f3154", "#b9acd0"], inks: "plum grey and heather", hint: "philosophy, ethics, religion, meaning, big ideas", blurb: "The old questions, still open." },
  { key: "history", name: "History", shades: ["#8c5a2b", "#aa7745", "#633e1a", "#d9b48a"], inks: "sepia brown and parchment ochre", hint: "history, biography, how things came to be", blurb: "How we got here." },
  { key: "politics", name: "Politics & society", shades: ["#9a3a2e", "#b85a4c", "#6e261d", "#e0a196"], inks: "brick red and pale terracotta", hint: "politics, government, law, society, current affairs, cities", blurb: "Power, policy and how we live together." },
  { key: "culture", name: "Culture", shades: ["#b0447e", "#c9669a", "#82305b", "#e8a9cb"], inks: "magenta and pink", hint: "art, film, music, books, games, media, criticism", blurb: "Art, film, music, games and the things we love." },
  { key: "writing", name: "Writing", shades: ["#b0502d", "#cc7147", "#86381c", "#e6a580"], inks: "terracotta and burnt orange", hint: "writing, language, storytelling, journalism, communication", blurb: "Words, sentences and the craft of saying things clearly." },
  { key: "learning", name: "Learning", shades: ["#2c7a76", "#4c9b94", "#1c5654", "#8cc4bd"], inks: "deep teal and pale sea-green", hint: "education, learning, teaching, memory, tools for thought, note-taking", blurb: "How we learn, remember and think with tools." },
  { key: "living", name: "Living", shades: ["#b0841f", "#cda03a", "#835f15", "#e5c97a"], inks: "mustard ochre and olive green", hint: "life, relationships, attention, time, happiness, personal essays, food, travel", blurb: "Attention, time and the rest of life." },
  { key: "happy", name: "Happy", emoji: "😄", shades: ["#b8862a", "#d9a84e", "#8a6218", "#ecd09a"], inks: "warm gold and amber", hint: "memories whose strongest feeling is happiness", blurb: "The happy ones." },
  { key: "sad", name: "Sad", emoji: "😢", shades: ["#3d5a8a", "#5d7cad", "#273e63", "#9db4d4"], inks: "deep blue and slate", hint: "memories whose strongest feeling is sadness", blurb: "The sad ones." },
  { key: "angry", name: "Angry", emoji: "😠", shades: ["#a43838", "#c65b5b", "#782323", "#e5a1a1"], inks: "brick red and rose", hint: "memories whose strongest feeling is anger", blurb: "The angry ones." },
  { key: "anxious", name: "Anxious", emoji: "😰", shades: ["#6b4f8a", "#8b6fad", "#4a3563", "#c0a8d8"], inks: "violet and lilac", hint: "memories whose strongest feeling is anxiety or fear", blurb: "The anxious ones." },
  { key: "surprise", name: "Surprise", emoji: "😲", shades: ["#2a8a7a", "#4aad9c", "#1a6355", "#9cd4c6"], inks: "teal and sea green", hint: "memories whose strongest feeling is surprise or realization", blurb: "The surprises." },
  { key: "excited", name: "Excited", emoji: "🤩", shades: ["#c96a1f", "#e08a3f", "#9c4f12", "#f2c28c"], inks: "bright orange and apricot", hint: "memories whose strongest feeling is excitement or anticipation", blurb: "The exciting ones." },
  { key: "awkward", name: "Awkward", emoji: "😬", shades: ["#8a7f5a", "#ab9f76", "#635a3c", "#d4c9a4"], inks: "oatmeal and taupe", hint: "memories whose strongest feeling is awkwardness or embarrassment", blurb: "The awkward ones." },
  { key: "tender", name: "Tender", emoji: "🥰", shades: ["#c06a8a", "#d88ba8", "#94496a", "#efc0d2"], inks: "rose pink and blush", hint: "memories whose strongest feeling is love or affection", blurb: "The tender ones." },
  { key: "determined", name: "Determined", emoji: "💪", shades: ["#4a5a2a", "#6a7f46", "#32401a", "#b0c48c"], inks: "moss green and olive", hint: "memories whose strongest feeling is determination", blurb: "The determined ones." },
  { key: "calm", name: "Calm", emoji: "😌", shades: ["#5a7a6a", "#7a9c8a", "#3d584a", "#b4cfc2"], inks: "sage and mist green", hint: "memories whose strongest feeling is calm", blurb: "The calm ones." },
  { key: "unsorted", name: "Unsorted", shades: ["#5d5a55", "#7b776f", "#3f3d39", "#aaa59b"], inks: "warm grey and charcoal", hint: "", blurb: "Not shelved yet. Gloss sorts new texts as they arrive." },
];

/**
 * Shelf topics a text lands in by its source, not by the classifier: they are
 * looked up like any topic (spine, emoji, cloth) but are never offered to the
 * model or to the MCP topic enum.
 */
export const SHELF_TOPICS: Topic[] = [
  { key: "emotional-intelligence", name: "Emotional intelligence", emoji: "🎙️", shades: ["#4a5a6e", "#66788f", "#33404f", "#9fb0c4"], inks: "slate blue and pale steel", hint: "", blurb: "How emotion sounds: the baseline readings every limbic starts from." },
];

export const TOPIC = Object.fromEntries([...TOPICS, ...SHELF_TOPICS].map((t) => [t.key, t])) as Record<string, Topic>;
export const isTopic = (v: unknown): v is TopicKey => typeof v === "string" && (TOPIC[v] !== undefined || isCustomTopic(v));
/** A reader-made topic: any lowercase slug with a dash, e.g. "friends-moments". */
export const isCustomTopic = (v: unknown): v is string =>
  typeof v === "string" && /^[a-z][a-z0-9-]{1,23}$/.test(v) && v.includes("-");
export const topicOf = (v: unknown): string => (isTopic(v) ? v : "unsorted");

/** The palette a reader-made topic draws from: every fixed topic lends its cloth. */
const CUSTOM_PALETTE = TOPICS.filter((t) => t.key !== "unsorted").map((t) => t.shades);
const hashStr = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A topic that exists only because a reader made it: stable shades from its name, no art of its own. */
export const customTopic = (key: string): Topic => {
  const shades = CUSTOM_PALETTE[hashStr(key) % CUSTOM_PALETTE.length];
  const name = key.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  return { key, name, shades, inks: "reader-made", hint: "", blurb: "A topic you made." };
};

/** Any topic key — fixed or reader-made — resolved to its look. */
export const topicMeta = (key: string): Topic => TOPIC[key] ?? customTopic(key);
export const slugTopic = (name: string): string =>
  name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "unsorted";

/** One text as the shelves see it: the shelf entry, with your reading laid over it. */
export type Book = {
  id: string;
  title: string;
  author: string;
  year?: number;
  url?: string;
  topic: string;
  minutes: number;
  dek?: string;
  tags: string[];
  /** Emotional bookshelf lanes assigned by the annotation pass. */
  emotions: string[];
  /** The dominant emotion (the first lane): spine colour, and the Unsorted buckets. */
  emotion?: EmotionKey;
  favorite: boolean;
  /** 0 to 1. */
  pct: number;
  highlights: number;
  added: number;
  finished?: number;
  /** The page's own picture, shown duotone. */
  image?: string;
  /** A painted cover: a bundled one by path, or "painted" for one made for you. */
  cover?: string;
  /** Saved by an agent rather than by hand. */
  agent: boolean;
  /** A bundled sample: always there, cannot be removed. */
  sample: boolean;
};

/* ---------- looks ---------- */

/** FNV-1a, then a small PRNG: the same id always gives the same book. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SpineStyle = "bands" | "label" | "sans" | "foil";

export type Look = {
  color: string;
  /** Text and rules on the cloth. */
  fg: string;
  light: boolean;
  style: SpineStyle;
  w: number;
  h: number;
  hue: number;
};

const STYLES: SpineStyle[] = ["bands", "label", "sans", "foil"];

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function hueOf(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 0.08) return 400 + luminance(hex) * 100; // greys after the rainbow
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360 + 20) % 360; // start the rainbow at red
}

const looks = new Map<string, Look>();

export function lookOf(b: Pick<Book, "id" | "topic" | "minutes" | "emotion">): Look {
  const minutes = Number.isFinite(b.minutes) && b.minutes > 0 ? b.minutes : 1;
  const key = `${b.id}:${b.topic}:${b.emotion ?? ""}:${minutes}`;
  const hit = looks.get(key);
  if (hit) return hit;
  const r = rng(hash(b.id));
  // A text with a dominant emotion wears that feeling's cloth; the rest wear their topic's.
  const shades = b.emotion ? EMOTION_CLOTH[b.emotion] : topicMeta(b.topic).shades;
  // Mostly the base and deep cloths; the light and pale ones now and then, for rhythm.
  const pick = r();
  const color = shades[pick < 0.38 ? 0 : pick < 0.7 ? 2 : pick < 0.88 ? 1 : 3];
  const light = luminance(color) > 0.3;
  const look: Look = {
    color,
    fg: light ? "#2a2520" : "#f6efe2",
    light,
    style: STYLES[Math.floor(r() * STYLES.length)],
    w: Math.round(Math.min(74, Math.max(30, 22 + Math.sqrt(minutes) * 4.8))),
    h: Math.round(204 + r() * 54),
    hue: hueOf(color),
  };
  looks.set(key, look);
  return look;
}

/* ---------- pictures ---------- */

/** A topic with a bundled picture and clay icon. Emoji topics and reader-made ones have none: they wear their cloth and emoji instead. */
export const hasTopicArt = (k: string): boolean => TOPICS.some((t) => t.key === k && !t.emoji);
export const topicArtSrc = (k: TopicKey) => `/library/topics/${hasTopicArt(k) ? k : "unsorted"}.webp`;
export const iconSrc = (k: TopicKey | TagKey) => `/library/icons/${hasTopicArt(k) || TAGS.find((t) => t.key === k) ? k : "unsorted"}.webp`;

/* ---------- shelving ---------- */

export type Sort = "topic" | "recent" | "color" | "length";

export const SORTS: { key: Sort; label: string }[] = [
  { key: "topic", label: "Topic" },
  { key: "recent", label: "Recent" },
  { key: "color", label: "Color" },
  { key: "length", label: "Length" },
];

const TOPIC_ORDER = Object.fromEntries([...TOPICS, ...SHELF_TOPICS].map((t, i) => [t.key, i])) as Record<TopicKey, number>;

/** Unsorted texts with a feeling sit in that feeling's bucket, in EMOTIONS order; the rest last. */
const feelingOrd = (b: Book) => (b.topic !== "unsorted" || !b.emotion ? EMOTIONS.length : EMOTIONS.indexOf(b.emotion));

export function sortBooks(books: Book[], sort: Sort): Book[] {
  const by = [...books];
  const ord = (k: string) => (k in TOPIC_ORDER ? TOPIC_ORDER[k] : TOPICS.length);
  if (sort === "topic") by.sort((a, b) => ord(a.topic) - ord(b.topic) || feelingOrd(a) - feelingOrd(b) || a.added - b.added);
  if (sort === "recent") by.sort((a, b) => b.added - a.added);
  if (sort === "color") by.sort((a, b) => lookOf(a).hue - lookOf(b).hue || lookOf(a).h - lookOf(b).h);
  if (sort === "length") by.sort((a, b) => a.minutes - b.minutes);
  return by;
}

/** Shelf-run keys that are feelings, not topics: they open nothing when clicked. */
export const FEELING_KEY = "feeling:";

/** The label on the shelf under the first book of each run: a topic, a month or a length. */
export function groupOf(b: Book, sort: Sort): { key: string; label: string; icon?: TopicKey | TagKey; emoji?: string } | null {
  if (sort === "topic" && b.topic === "unsorted" && b.emotion) return { key: `${FEELING_KEY}${b.emotion}`, label: emotionLabel(b.emotion) };
  if (sort === "topic") { const t = topicMeta(b.topic); return { key: b.topic, label: t.name, icon: t.emoji ? undefined : b.topic, emoji: t.emoji }; }
  if (sort === "recent") {
    const label = new Date(b.added).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    return { key: label, label };
  }
  if (sort === "length") {
    if (b.minutes < 10) return { key: "quick", label: "Under 10 min", icon: "quick" };
    if (b.minutes < 30) return { key: "sitting", label: "One sitting" };
    return { key: "long", label: b.minutes < 60 ? "An evening" : "A weekend", icon: "long" };
  }
  return null;
}

/* ---------- tags you can filter by ---------- */

export type TagKey = "favorite" | "reading" | "finished" | "quick" | "long" | "agent";

export const TAGS: { key: TagKey; label: string; test: (b: Book) => boolean }[] = [
  { key: "reading", label: "Reading now", test: (b) => b.pct > 0 && b.pct < 1 },
  { key: "favorite", label: "Favorites", test: (b) => b.favorite },
  { key: "finished", label: "Finished", test: (b) => b.pct >= 1 },
  { key: "quick", label: "Under 10 min", test: (b) => b.minutes < 10 },
  { key: "long", label: "Long reads", test: (b) => b.minutes >= 45 },
  { key: "agent", label: "From your agent", test: (b) => b.agent },
];

export const tagsOf = (b: Book) => TAGS.filter((t) => t.key !== "agent" && t.test(b));

export const fmtMinutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

export const hostOf = (url?: string) => {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
};

/** A year from what an importer found ("2019", an ISO date), when it is a plausible one. */
export function yearOf(published?: string): number | undefined {
  const y = Number(published?.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]);
  return y && y <= new Date().getFullYear() + 1 ? y : undefined;
}

/* ---------- what the classifier returns ---------- */

export type Shelving = { topic: string; tags: string[]; emotions: string[]; scene?: string };

export const EMOTIONS = [
  "bittersweet", "hopeful", "tender", "joyful", "playful", "peaceful", "curious",
  "inspired", "nostalgic", "reflective", "anxious", "sad", "angry", "lonely",
] as const;
export type EmotionKey = (typeof EMOTIONS)[number];
export const emotionLabel = (key: string) => key.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Each feeling's cloth, as a topic has its own: [base, light, deep, pale], derived from one colour. */
const tint = (hex: string, toward: number, t: number) => {
  const n = parseInt(hex.slice(1), 16);
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => Math.round(v + (toward - v) * t).toString(16).padStart(2, "0")).join("");
};
const cloth = (base: string): Topic["shades"] => [base, tint(base, 255, 0.18), tint(base, 0, 0.28), tint(base, 255, 0.55)];
const FEELING_BASE: Record<EmotionKey, string> = {
  joyful: "#d9a21f", playful: "#e0743a", hopeful: "#4f9e6a", tender: "#c96a8e",
  peaceful: "#6f9f8a", curious: "#2f9ab0", inspired: "#3d6fc4", nostalgic: "#a0703a",
  reflective: "#7a6a4a", bittersweet: "#9a5a7a", anxious: "#7d5fb0", sad: "#2f4a6e",
  angry: "#b03a2e", lonely: "#6b7480",
};
export const EMOTION_CLOTH = Object.fromEntries(
  EMOTIONS.map((e) => [e, cloth(FEELING_BASE[e])])
) as Record<EmotionKey, Topic["shades"]>;

/** The dominant emotion of a text: its first lane that is on the list. */
export const dominantEmotion = (emotions: readonly string[] | undefined): EmotionKey | undefined =>
  emotions?.find((e): e is EmotionKey => (EMOTIONS as readonly string[]).includes(e));

/** Tags: a few short lowercase words, never the topic's own name. */
export function cleanTags(v: unknown, topic: string): string[] {
  if (!Array.isArray(v)) return [];
  const name = topicMeta(topic).name.toLowerCase();
  const out: string[] = [];
  for (const t of v) {
    if (typeof t !== "string") continue;
    const s = t.toLowerCase().replace(/[^a-z0-9 &+.-]/g, "").replace(/\s+/g, " ").trim();
    if (s.length > 32) continue;
    if (s && s !== name && !out.includes(s)) out.push(s);
    if (out.length === 3) break;
  }
  return out;
}

export function cleanEmotions(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && (EMOTIONS as readonly string[]).includes(x.toLowerCase()))
    .map((x) => x.toLowerCase()).filter((x, i, all) => all.indexOf(x) === i).slice(0, 3);
}
