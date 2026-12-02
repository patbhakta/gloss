"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, MessageCircle } from "lucide-react";

type Source = { number: number; title: string; id: string; blockId: string };
type Turn = { text: string; who: "you" | "persona"; sources?: Source[] };
const personas = ["chandler", "monica", "joey", "rachel", "phoebe", "ross"];
const label = (p: string) => p[0].toUpperCase() + p.slice(1);
export default function PersonaPage() {
  const [persona, setPersona] = useState("chandler");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const selected = new URLSearchParams(window.location.search).get("persona") ?? "chandler";
    if (personas.includes(selected)) {
      document.cookie = `limbic=${selected}; Path=/; SameSite=Lax`;
      setPersona(selected);
    }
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
  return <main className="mx-auto flex min-h-[80vh] max-w-2xl flex-col px-4 py-10" style={{ maxWidth: 720 }}>
    <header className="mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[16px] font-medium text-ink"><MessageCircle size={17} /> Talk with {label(persona)}</div>
        <label className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-3">Persona
          <select aria-label="Persona" value={persona} disabled={busy} onChange={e => {
            const next = e.target.value;
            // Keep the existing tailnet tenant cookie consistent with the explicit request header.
            document.cookie = `limbic=${next}; Path=/; SameSite=Lax`;
            setPersona(next); setTurns([]);
            window.history.replaceState(null, "", `?persona=${next}`);
          }} className="ml-2 rounded border border-rule bg-bg px-2 py-1 text-[13px] normal-case tracking-normal text-ink">
            {personas.map(p => <option key={p} value={p}>{label(p)}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-1 text-[12px] text-ink-3">A conversation grounded in their library — every claim cites a real page.</p>
    </header>
    <div aria-live="polite" className="flex-1 space-y-3">
      {!turns.length && <p className="pt-16 text-center font-serif text-[20px] italic text-ink-3">Start a conversation.</p>}
      {turns.map((t, i) => <div key={i} className={t.who === "you" ? "flex justify-end" : ""}>
        <div className={t.who === "you"
          ? "max-w-[84%] rounded-2xl rounded-br-sm bg-ink px-3 py-2 text-[14px] leading-relaxed text-bg"
          : "max-w-[90%] font-serif text-[17px] leading-[1.45] text-ink"}>
          {t.text.split(/(\[\d+\])/).map((part, j) => /^\[\d+\]$/.test(part) ? <sup key={j}>{part}</sup> : part)}
          {!!t.sources?.length && <ol aria-label="References" className="mt-2 list-decimal border-t border-rule pl-5 text-[12px] text-ink-3">
            {t.sources.map(s => <li key={s.number} value={s.number}><a href={`/read/${encodeURIComponent(s.id)}#block-${encodeURIComponent(s.blockId)}`}>{s.title}</a></li>)}
          </ol>}
        </div>
      </div>)}
      {busy && <p role="status" className="text-[12px] text-ink-3">{label(persona)} is typing…</p>}
      <div ref={endRef} />
    </div>
    <form onSubmit={send} className="mt-4 flex items-center gap-2 rounded-full border border-rule bg-bg px-4 py-2">
      <input aria-label="Message" value={message} onChange={e => setMessage(e.target.value)} disabled={busy} autoFocus
        placeholder={`Say something to ${label(persona)}…`}
        className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-ink-4" />
      <button type="submit" disabled={busy || !message.trim()} aria-label="Send"
        className="grid size-8 place-items-center rounded-full bg-ink text-bg disabled:opacity-30"><ArrowUp size={15} /></button>
    </form>
  </main>;
}
