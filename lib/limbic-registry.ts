import { db } from "@/lib/db";
import { PERSONA_VOICES } from "@/lib/persona-chat";

/**
 * User-created limbics (Pat, Dec 2: "adding a limbic and the chat reference the
 * new limbic, and a way for users to add them"). Flat append-only rows — no
 * graph store, derived lists are always re-queried. The six built-in personas
 * stay code-defined; custom limbics live here and resolve exactly the same way
 * (limbic cookie / X-Tenant-ID = the limbic id, articles + chat keyed by it).
 */

export type Limbic = { id: string; name: string; voice: string; builtin: boolean };

let tableReady = false;

async function ensureTable(): Promise<void> {
  if (tableReady) return;
  await db().query(`create table if not exists limbics (
    id text primary key,
    name text not null,
    voice text not null,
    created_at timestamptz not null default now()
  )`);
  tableReady = true;
}

function slugify(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32);
  return base || `limbic-${Date.now().toString(36)}`;
}

export async function listLimbics(): Promise<Limbic[]> {
  await ensureTable();
  const builtins = Object.keys(PERSONA_VOICES).map(id => ({
    id, name: id[0].toUpperCase() + id.slice(1), voice: PERSONA_VOICES[id], builtin: true,
  }));
  const rows = await db().query("select id, name, voice from limbics order by created_at desc");
  const custom = (rows || []).map((r: Record<string, unknown>) => ({
    id: String(r.id), name: String(r.name), voice: String(r.voice), builtin: false,
  }));
  return [...builtins, ...custom];
}

/** Does this limbic id exist (built-in or user-created)? Used by authApi. */
export async function limbicExists(id: string): Promise<boolean> {
  if (PERSONA_VOICES[id]) return true;
  await ensureTable();
  const rows = await db().query("select 1 from limbics where id = $1", [id]);
  return !!(rows?.length);
}

/** Resolve the writer voice for a limbic id: built-in bank first, then custom rows. */
export async function limbicVoice(id: string): Promise<string | null> {
  if (PERSONA_VOICES[id]) return PERSONA_VOICES[id];
  await ensureTable();
  const rows = await db().query("select voice from limbics where id = $1", [id]);
  return rows?.length ? String(rows[0].voice) : null;
}

export async function createLimbic(name: string, voice: string): Promise<Limbic> {
  await ensureTable();
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) throw new Error("Name is required.");
  const cleanVoice = (voice.trim() || "A warm, direct conversational voice. Speak naturally and keep replies short.").slice(0, 500);
  let id = slugify(cleanName);
  // Never collide with built-ins or an existing custom limbic; append a suffix.
  const taken = new Set([...Object.keys(PERSONA_VOICES)]);
  const rows = await db().query("select id from limbics");
  for (const r of rows || []) taken.add(String(r.id));
  if (taken.has(id)) {
    let n = 2;
    while (taken.has(`${id}-${n}`)) n++;
    id = `${id}-${n}`;
  }
  await db().query("insert into limbics (id, name, voice) values ($1, $2, $3)", [id, cleanName, cleanVoice]);
  return { id, name: cleanName, voice: cleanVoice, builtin: false };
}
