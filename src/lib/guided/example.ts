import type { GuidedState } from "./store";
import stored from "./example-build.json";

/**
 * The example build a player can open before spending credits (See an example, New deck's Guided build row): Thranduil, a real
 * drafted run of the owner's from 2026-12-22 (bracket 4, a $150 budget), shown with their permission. Stored as the Ready screen
 * reads a run, so every surface that shows an example draws this one. CLIENT-SAFE: no user id and no deck id. The prices are that
 * day's and are never refreshed: To buy is the run's own stored total.
 */
type Stored = typeof stored;
type ExampleBuild = { deckName: string; commander: Stored["commander"]; run: GuidedState };

/** JSON holds the dates as strings; the run's type wants them as dates. */
const roles = stored.run.roles.map((r) => ({
  ...r,
  cards: r.cards.map((c) => ({ ...c, price: c.price ? { ...c.price, asOf: new Date(c.price.asOf) } : null })),
}));

export const exampleBuild: ExampleBuild = {
  deckName: stored.deckName,
  commander: stored.commander,
  run: { ...stored.run, createdAt: new Date(stored.run.createdAt), roles } as GuidedState,
};
