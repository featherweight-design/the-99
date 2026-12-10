import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { NavigationPendingProvider, ShellMain } from "@/components/shell/navigation-pending";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { BuilderShell } from "@/components/decks/builder-shell";
import { recommendedMix } from "@/lib/decks/mix";
import { provenanceForm } from "@/lib/cards/price-fact";
import { SwapToolsProvider } from "@/lib/swaps/context";
import { GotItProvider } from "@/components/decks/got-it";
import { ChangeCommanderProvider } from "@/components/decks/change-commander-context";
import { usePathname } from "next/navigation";
import { DECK, SUGS, NEW } from "./fxd/deckfx";
import { setPath } from "next/navigation";
import { setPressedSlot } from "@/components/shell/nav-pill";
(window as any).__clearPressed = () => setPressedSlot(null);

const g = window as any;
// The prototype's router: a press lands after `__delay` ms (the server's answer), unless cancelled first.
let timer: number | undefined;
g.__delay = 450;
g.__go = (h: string) => { clearTimeout(timer); if (g.__nav.path === h) return; timer = window.setTimeout(() => { timer = undefined; setPath(h); window.scrollTo(0, 0); parent.postMessage({ landed: h }, "*"); }, g.__delay); };
g.__cancel = () => { clearTimeout(timer); timer = undefined; g.__clearPressed?.(); };
if (!(crypto as any).randomUUID) (crypto as any).randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c: any) => (+c ^ (Math.random() * 16) >> (+c / 4)).toString(16));
g.__WIDE = window.innerWidth >= 768;

const deck = (
  <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
    <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">
      <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={SUGS} degraded={false} firstRun={false}
        commanderIdentity={["G"]} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} {...({} as any)} />
    </GotItProvider></SwapToolsProvider>
  </ChangeCommanderProvider>
);

const NAMES: Record<string, string> = { "/": "Home", "/commanders": "Commanders", "/decks": "Decks", "/collection": "Collection", "/friends": "Friends" };
function Body() {
  const path = usePathname();
  if (path.startsWith("/decks")) return deck;
  return (
    <div className="flex flex-col gap-[14px] px-[20px] py-[28px] md:px-[40px]">
      <h1 className="m-0 font-display text-[28px] font-semibold text-[color:var(--fg)]">{NAMES[path] ?? path}</h1>
      {Array.from({ length: 14 }, (_, i) => <div key={i} className="h-[64px] rounded-[10px] bg-[color:var(--surface)] [border:1px_solid_var(--border)]" />)}
    </div>
  );
}

function App() {
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  return (
    <NavigationPendingProvider stall={null}>
      <CardDetailProvider fetchCard={async () => null}>
        <div className="flex min-h-dvh flex-1">
          <NavRail locked={false} openLock={null as any} theme={"amonkhet" as any} credits={null} face={null as any} friendsMoment={false} badges={badges} />
          <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
            <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
            <ShellMain className="flex min-w-0 flex-1 flex-col"><Body /></ShellMain>
          </div>
          <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
        </div>
      </CardDetailProvider>
    </NavigationPendingProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
