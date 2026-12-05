import * as React from "react";
import { createRoot } from "react-dom/client";
import { refreshCopy } from "@/lib/copy/refresh";
import { showcaseCopy } from "@/lib/copy/discovery";

const FIX: any = (window as any).FIX;
const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 5, 18);
const facts = (lot: string, left: number, days: number) => ({ lot, units: 15, left, expiresAtMs: NOW + days * DAY, days, teaser: true, free: 1 });

const P = (id: string, name: string, where: string, cost: string, href: string | null) => ({ id, name, where, cost, tryHref: href });
const PAID = [
  P("overview", "Overview", "A deck’s Analysis tab", "1 credit", "/decks/d1?tab=analysis"),
  P("suggested", "Suggested changes", "A deck’s Tuning tab", "1–2 credits", "/decks/d1?tab=tuning"),
  P("look-deeper", "Proposed cuts", "A deck’s Tuning tab", "1 credit", "/decks/d1?tab=tuning"),
  P("help-me-choose", "Help me choose, with “Anything else?”", "New deck", "1 credit", "/decks/new/choose"),
  P("find-a-deck-read", "Which deck needs it most?", "A card in no deck", "1 credit", null),
  P("upgrade", "Upgrade this precon", "A precon’s page", "2 credits", "/decks/precons"),
];
const FREE = [
  { id: "consider", name: "Consider", where: "A deck’s Tuning tab", cost: null, tryHref: "/decks/d1?tab=tuning" },
  { id: "mana", name: "Mana Balance", where: "A deck’s Tuning tab", cost: null, tryHref: "/decks/d1?tab=tuning" },
  { id: "find-a-deck", name: "Find a deck", where: "A card in no deck", cost: null, tryHref: "/collection?avail=free" },
];
const noTry = (rs: any[]) => rs.map((r) => ({ ...r, tryHref: null }));

async function main() {
  const root = createRoot(document.getElementById("root")!);
  let el: React.ReactNode = null;
  if (FIX.kind === "base-where") {
    const { WhereCreditsWork } = await import("@/components/welcome/where-credits-work");
    const { writtenForYouCopy, welcomeFreeCopy } = await import("@/lib/copy/discovery");
    const href: any = { overview: "/x", suggested: "/x", "look-deeper": "/x", "help-me-choose": "/x", upgrade: "/x" };
    const rows = writtenForYouCopy.rows.map((r: any) => ({ ...r, ...(r.id === "suggested" ? { short: writtenForYouCopy.suggestedV2.short } : {}), tryHref: href[r.id] ?? null }));
    const sheet: any = { shape: "decks", lead: [], line: null, rows, freeLine: welcomeFreeCopy.line, free: welcomeFreeCopy.rows.map((r) => ({ ...r, tryHref: "/x" })) };
    el = <WhereCreditsWork facts={facts("held", 15, 30) as any} sheet={sheet} teaser onClose={() => {}} />;
  } else if (FIX.kind === "base-what") {
    const { WhatUsesCreditsSheet } = await import("@/components/credits/what-uses-credits-sheet");
    el = <WhatUsesCreditsSheet onClose={() => {}} suggestedTwo upgradeUnits={2} />;
  } else {
    const { CreditsModal } = await import("@/components/credits/credits-modal");
    const s = FIX.state;
    const status: any = s === "out" ? { kind: "out", line: "0 of 1 left · reset at 2:01 AM" } : s === "paid" ? null : s === "expiring" ? { kind: "welcome", facts: facts("expiring", 4, 2) } : s === "partly" ? { kind: "welcome", facts: facts("partly", 9, 21) } : { kind: "welcome", facts: facts("held", 15, 30) };
    let sheet: any = { shape: "decks", line: null }, paid: any = { lead: [], rows: PAID }, free: any = FREE;
    if (s === "locked") { sheet = { shape: "locked", line: { kind: "lock", text: refreshCopy.firstRun.step2Locked } }; paid = { lead: [], rows: noTry(PAID) }; free = noTry(FREE); }
    if (s === "nodeck") { sheet = { shape: "noDeck", line: { kind: "reason", text: showcaseCopy.needsADeck } }; paid = { lead: PAID.filter((r) => r.id === "help-me-choose" || r.id === "upgrade"), rows: noTry(PAID.filter((r) => r.id !== "help-me-choose" && r.id !== "upgrade")) }; free = noTry(FREE); }
    el = <CreditsModal onClose={() => {}} sheet={sheet} paid={paid} free={free} suggestedTwo status={status} foot={FIX.foot !== false} tip={FIX.tip ?? null} layout={FIX.layout ?? "b"} />;
  }
  root.render(<div className="min-h-screen">{el}</div>);
}
main();
