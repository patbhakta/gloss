"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageCircle, Plus } from "lucide-react";

type Source = { number: number; title: string; id: string; blockId: string };
type Turn = { text: string; who: "you" | "persona"; sources?: Source[] };
type Limbic = { id: string; name: string; builtin: boolean };
const label = (p: string) => p[0].toUpperCase() + p.slice(1);

export default function PersonaPage() {
  const [limbics, setLimbics] = useState<Limbic[]>([]);
  const [persona, setPersona] = useState("chandler");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newVoice, setNewVoice] = useState("");
  const [createError, setCreateError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const r = await fetch("/api/limbics", { headers: { "Cache-Control": "no-store" } });
      const data = await r.json();
      setLimbics(data.limbics || []);
      return (data.limbics || []) as Limbic[];
    } catch { return []; }
  }

  useEffect(() => {
    (async () => {
      const list = await load();
      const selected = new URLSearchParams(window.location.search).get("persona") ?? "chandler";
      if (list.some(l => l.id === selected)) {
        document.cookie = `limbic=${selected}; Path=/; SameSite=Lax`;
        setPersona(selected);
      }
    })();
  }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [turns, busy]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !message.trim()) return;
    const q = message.trim(); setMessage(""); setBusy(true);
    setTurns(t => [...t, { who: "you", text: q }]);
    try {
      const r = await fetch("/api/vault-chat", { method: "POST", headers: {
        "Content-Type": "application/json", "X-Tenant-ID": persona,
      }, body: JSON.stringify({ q, personaChat: true }) });
      const data = await r.json();
      setTurns(t => [...t, { who: "persona", text: data.answer || data.error || "Please try again.", sources: data.sources }]);
    } catch { setTurns(t => [...t, { who: "persona", text: "I couldn't connect. Please try again." }]); }
    finally { setBusy(false); }
  }

  async function createLimbic(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreateError("");
    try {
      const r = await fetch("/api/limbics", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, voice: newVoice }) });
      const data = await r.json();
      if (!r.ok || data.error) { setCreateError(data.error || "Could not create it."); return; }
      const id = data.limbic.id as string;
      setCreating(false); setNewName(""); setNewVoice("");
      await load();
      document.cookie = `limbic=${id}; Path=/; SameSite=Lax`;
      setPersona(id); setTurns([]);
      window.history.replaceState(null, "", `?persona=${id}`);
    } catch { setCreateError("Could not create it."); }
  }

  const currentName = limbics.find(l => l.id === persona)?.name ?? label(persona);

  return <main className="mx-auto flex min-h-[80vh] max-w-2xl flex-col px-4 py-10" style={{ maxWidth: 720 }}>
    <header className="mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[16px] font-medium text-ink"><MessageCircle size={17} /> Talk with {currentName}</div>
        <div className="flex items-center gap-2">
          <button onClick={() => setCreating(c => !c)} disabled={busy}
            className="flex items-center gap-1 rounded border border-rule bg-bg px-2 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-ink-3 hover:text-ink"
            aria-label="Create a new limbic"><Plus size={12} /> New limbic</button>
          <label className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">Persona
            <select aria-label="Persona" value={persona} disabled={busy} onChange={e => {
              const next = e.target.value;
              // Keep the existing tailnet tenant cookie consistent with the explicit request header.
              document.cookie = `limbic=${next}; Path=/; SameSite=Lax`;
              setPersona(next); setTurns([]);
              window.history.replaceState(null, "", `?persona=${next}`);
            }} className="ml-2 rounded border border-rule bg-bg px-2 py-1 text-[13px] normal-case tracking-normal text-ink">
              {limbics.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </div>
      </div>
      <p className="mt-1 text-[12px] text-ink-3">A conversation grounded in their library — every claim cites a real page.</p>
      {creating && <form onSubmit={createLimbic} className="mt-3 space-y-2 rounded-lg border border-rule bg-bg p-3">
        <p className="text-[12px] text-ink-3">Create a limbic, then give it a library: add texts at <a href="/library" className="underline">the library</a> while it's selected.</p>
        <input aria-label="Name" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Name (e.g. Sherlock)"
          className="w-full rounded border border-rule bg-bg px-2 py-1.5 text-[13px] text-ink outline-none placeholder:text-ink-4" />
        <textarea aria-label="Voice" value={newVoice} onChange={e => setNewVoice(e.target.value)} rows={2}
          placeholder="How they speak (optional) — e.g. precise, dry, deductive; never wastes a word"
          className="w-full rounded border border-rule bg-bg px-2 py-1.5 text-[13px] text-ink outline-none placeholder:text-ink-4" />
        {createError && <p className="text-[12px] text-red-600">{createError}</p>}
        <button type="submit" disabled={!newName.trim()}
          className="rounded-full bg-ink px-4 py-1.5 text-[13px] text-bg disabled:opacity-30">Create</button>
      </form>}
    </header>
    <div aria-live="polite" className="flex-1 space-y-3">
      {!turns.length && <p className="pt-16 text-center font-serif text-[20px] italic text-ink-3">Start a conversation.</p>}
      {turns.map((t, i) => <div key={i} className={t.who === "you" ? "flex justify-end" : ""}>
        <div className={t.who === "you"
          ? "max-w-[84%] rounded-2xl rounded-br-sm bg-ink px-3 py-2 text-[14px] leading-relaxed text-bg"
          : "max-w-[90%] font-serif text-[17px] leading-[1.45] text-ink"}>
          {t.text.split(/(\[\d+\])/).map((part, j) => /^\[\d+\]$/.test(part) ? <sup key={j}>{part}</sup> : part)}
          {!!t.sources?.length && <ol aria-label="References" className="mt-2 list-decimal border-t border-rule pl-5 text-[12px] text-ink-3">
            {t.sources.map(s => s.blockId?.startsWith("web:") && s.blockId.length > 4
              ? <li key={s.number} value={s.number}><a href={s.blockId.slice(4)} target="_blank" rel="noreferrer">{s.title}</a></li>
              : s.id === "clock"
                ? <li key={s.number} value={s.number}>{s.title}</li>
                : <li key={s.number} value={s.number}><a href={`/read/${encodeURIComponent(s.id)}#block-${encodeURIComponent(s.blockId)}`}>{s.title}</a></li>)}
          </ol>}
        </div>
      </div>)}
      {busy && <p role="status" className="text-[12px] text-ink-3">{currentName} is typing…</p>}
      <div ref={endRef} />
    </div>
    <form onSubmit={send} className="mt-4 flex items-center gap-2 rounded-full border border-rule bg-bg px-4 py-2">
      <input aria-label="Message" value={message} onChange={e => setMessage(e.target.value)} disabled={busy} autoFocus
        placeholder={`Say something to ${currentName}…`}
        className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-4" />
      <button type="submit" disabled={busy || !message.trim()} aria-label="Send"
        className="grid size-8 place-items-center rounded-full bg-ink text-bg disabled:opacity-30"><ArrowUp size={15} /></button>
    </form>
  </main>;
}
