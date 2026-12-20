import * as React from "react";
import { createRoot } from "react-dom/client";
import { TodoFoot } from "@/components/decks/todo-foot";
import { ProvenanceLedger } from "@/components/decks/provenance-line";
import { ZoneProvider } from "@/components/zone-context";
const FIX: any = (window as any).FIX;
const mk = (pfx: string, n: number, buy: number) => Array.from({ length: n }, (_, i) => ({ oracleId: pfx + i, quantity: 1, owned: i >= buy, auto: true }));
const P: any[] = FIX.passes;
const cards: any[] = []; const passes: any[] = [];
P.forEach((p, i) => { const live = mk(p.kind + i, p.live, p.buy ?? 0); cards.push(...live); passes.push({ id: "p" + i, kind: p.kind, ordinal: p.ordinal ?? 0, openSlots: p.open ?? 0, createdAt: new Date(), live: p.live, kept: p.kept ?? 0, removed: p.removed ?? 0, liveCards: live.map((c) => ({ oracleId: c.oracleId, quantity: 1 })), strategyLabel: p.strategy ?? null, origin: p.origin ?? null }); });
const total = cards.length;
const panel = <ProvenanceLedger deckId="d1" cards={cards} total={total} passes={passes} bodySize={99} onShow={() => {}} onAnnounce={() => {}} />;
const facts: any = { version: null, noVersion: true, proxies: 0, provenance: { count: total, panel }, otherDrafts: null, nearCombos: { count: 76, onOpen: () => {} }, tokens: { count: 7, makers: 9, onOpen: () => {} } };
createRoot(document.getElementById("root")!).render(<ZoneProvider zone="America/Chicago"><div className="min-h-dvh p-[16px] md:p-[40px] md:max-w-[760px]">
  <div className="overflow-hidden rounded-[12px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)]">
    <div className="flex items-center justify-between px-[14px] py-[10px] font-mono text-[11px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]"><span>Before Thranduil is ready</span><span className="normal-case tracking-normal">2 to do</span></div>
    <TodoFoot facts={facts} quiet={false} />
  </div></div></ZoneProvider>);
