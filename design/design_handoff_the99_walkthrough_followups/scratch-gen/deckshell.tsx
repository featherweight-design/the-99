import { G, DECK, SUGS, NEW } from "./fx";
import { BuilderShell } from "../src/components/decks/builder-shell";
import { recommendedMix } from "../src/lib/decks/mix";
import { provenanceForm } from "../src/lib/cards/price-fact";
import { SwapToolsProvider } from "../src/lib/swaps/context";
import { GotItProvider } from "../src/components/decks/got-it";
import { ChangeCommanderProvider } from "../src/components/decks/change-commander-context";
export const shellFor = (over: any = {}) => (
  <ChangeCommanderProvider deckId="d1" deckName={DECK.name} pair={false} hasVersion addPartner={null as any}>
  <SwapToolsProvider deckId="d1" deckName={DECK.name} storedLimitCents={null}><GotItProvider deckId="d1">
  <BuilderShell mix={recommendedMix(null, false)} deck={DECK} suggestions={SUGS} degraded={false} firstRun={false}
    commanderIdentity={["R"]} arrivedFromImport={false} newestAsOf={NEW} provenance={provenanceForm(NEW, new Date("2026-12-02T03:00:00Z"))} {...over} />
  </GotItProvider></SwapToolsProvider></ChangeCommanderProvider>
);
