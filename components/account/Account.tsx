"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { useUser } from "@/lib/clerk-client-shim";
import { LIMBICS } from "@/lib/limbics";
import { barBtn, Popover } from "@/components/ui/Popover";
import { PersonaChatPanel } from "@/components/persona/PersonaChatPanel";

type Limbic = { id: string; name: string; builtin: boolean };

/**
 * bhakta.us: single-user interim account chip with a limbic (persona) switcher.
 * Each limbic keeps its own shelf, highlights, notes and agent tokens.
 *
 * The menu lists every limbic from /api/limbics (the six built-ins plus the
 * user-created rows in the `limbics` table). Choosing one writes the same
 * `limbic` cookie the /persona picker writes, then lands on that limbic's shelf.
 */
export function Account() {
  const [chatOpen, setChatOpen] = useState(false);
  const [limbics, setLimbics] = useState<Limbic[]>([]);
  const { user } = useUser();
  const currentLimbic = user?.id ?? "";
  // The owner's own limbic (pat) is not a persona row, so the list adds it in front.
  const menu: Limbic[] = limbics.length
    ? [...(limbics.some((l) => l.id === "pat") ? [] : [{ id: "pat", name: "Pat", builtin: true }]), ...limbics]
    : LIMBICS.map((l) => ({ id: l.id, name: l.label, builtin: true }));
  const currentName = menu.find((l) => l.id === currentLimbic)?.name ?? LIMBICS.find((l) => l.id === currentLimbic)?.label;
  const initials = currentName ? currentName.slice(0, 2).toUpperCase() : "PB";

  useEffect(() => {
    let alive = true;
    fetch("/api/limbics", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (alive && Array.isArray(d.limbics)) setLimbics(d.limbics); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  return (
    <>
    <Popover label="Account" tip="Account and limbic" width={264} triggerClass={barBtn} trigger={
      <span className="grid size-7 place-items-center rounded-full bg-sunk text-[12px] font-semibold text-ink-2 select-none">
        {initials}
      </span>
    }>
      {() => (
      <div className="px-1 py-0.5 text-[13px] leading-relaxed">
        <div className="font-medium text-ink">{currentName}</div>
        <div className="text-[12px] text-ink-3">Each limbic keeps its own shelf, highlights and notes.</div>
        <div className="mt-2 border-t border-rule pt-2">
          <div className="mb-1 text-[11.5px] font-medium text-ink-3">Limbic</div>
          {!currentLimbic && <p className="text-[12.5px] text-ink-3">Loading…</p>}
          <ul aria-label="Limbics" className="max-h-[min(50vh,240px)] overflow-y-auto">
            {menu.map((l) => {
              const on = l.id === currentLimbic;
              return (
                <li key={l.id}>
                  <button type="button" aria-current={on ? "true" : undefined}
                    onClick={() => {
                      if (on) return;
                      // Exactly the /persona picker's cookie, then the shelf of the chosen limbic.
                      document.cookie = `limbic=${l.id}; Path=/; SameSite=Lax`;
                      location.assign("/library");
                    }}
                    className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-2 text-left transition-colors ${on ? "bg-sunk font-medium text-ink" : "text-ink-2 hover:bg-sunk hover:text-ink"}`}>
                    <span className="truncate">{l.name}</span>
                    {on && <Check size={14} aria-hidden className="shrink-0 text-ink-3" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
        <Link href="/persona" className="mt-2 flex min-h-10 w-full items-center justify-center rounded-full border border-rule px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:bg-sunk">Talk</Link>
        <button type="button" onClick={() => setChatOpen(true)} className="mt-2 flex w-full items-center justify-center rounded-full bg-ink px-3 py-2 text-[12px] font-medium text-bg transition-opacity hover:opacity-85">Talk with {currentName ?? "your persona"}</button>
        <div className="mt-1.5 text-[11.5px] text-ink-3">Accounts and sync arrive with GLS-2 (Better Auth).</div>
      </div>
      )}
    </Popover>
    {chatOpen && <PersonaChatPanel initialPersona={currentLimbic} onClose={() => setChatOpen(false)} />}
    </>
  );
}
