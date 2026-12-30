"use client";
// The stack guide in every state it has, for the admin's preview screens. The players are the example's made-up table, and
// it is the tracker's own guide, so a line changed here changes it there.
import { EXAMPLE_ACTIVE, EXAMPLE_ART, EXAMPLE_CARDS, EXAMPLE_SEATS } from "../../lib/rules/example";
import { newStack, type Event, type NewItem } from "../../lib/rules/stack";
import type { StateOf } from "../../lib/preview/screens";
import { RulesPage } from "../rules/rules-page";
import { StackGuide, type StackTab, type StackView } from "../tracker/stack-guide";

const nothing = () => {};
const start = newStack(EXAMPLE_SEATS.map((s) => s.seat), EXAMPLE_ACTIVE);
const hoof: NewItem = { name: EXAMPLE_CARDS.craterhoof, seat: 1, kind: "spell", art: EXAMPLE_ART.craterhoof, counters: false };
const counter: NewItem = { name: EXAMPLE_CARDS.counterspell, seat: 0, kind: "spell", art: EXAMPLE_ART.counterspell, counters: true };
const trigger = (seat: number): NewItem => ({ name: null, seat, kind: "trigger", art: null, counters: null });
const play = (item: NewItem): Event => ({ t: "play", item });
const pass: Event = { t: "pass" };

const SHOWN: Record<Exclude<StateOf<"stackGuide">, "stackTab">, { events?: readonly Event[]; tab?: StackTab; view?: StackView }> = {
  stackEmpty: {},
  stackPlayed: { events: [play(hoof), pass, pass, pass, play(counter)] },
  stackPassed: { events: [play(hoof), pass] },
  stackTriggers: { events: [{ t: "triggers", items: [trigger(1), trigger(2)] }] },
  stackSplit: { events: [play({ ...hoof, splitSecond: true })] },
  stackResolved: { events: [play(hoof), play(counter), { t: "everyone" }] },
  stackSpecial: { events: [play(hoof), { t: "special" }] },
  stackLeft: { events: [play(hoof), play(counter), { t: "out", seat: 2 }] },
  stackCleared: { events: [play(hoof), { t: "everyone" }, { t: "everyone" }] },
  stackAdd: { events: [play({ ...hoof, splitSecond: true }), pass], view: { v: "add", seat: 1, kind: "spell", pending: [] } },
  stackAddMore: { events: [play(hoof), pass], view: { v: "add", seat: 1, kind: "trigger", pending: [trigger(1)] } },
  stackOrder: { view: { v: "order", seat: 1, items: [{ ...hoof, kind: "trigger" }, trigger(1)] } },
  stackRespond: { events: [play(hoof)], tab: "respond" },
  stackKeywords: { tab: "keywords" },
  stackHow: { view: { v: "how" } },
  stackExample: { view: { v: "example" } },
};

export function HeldStackGuide({ state }: { state: StateOf<"stackGuide"> }) {
  if (state === "stackTab") return <RulesPage stack start="stack" changes={null} />;
  const { events = [], tab, view } = SHOWN[state];
  return (
    <div className="relative min-h-[760px] flex-1">
      <StackGuide seats={EXAMPLE_SEATS} session={{ start, events }} onEvents={nothing} tracked onTurn={nothing} onClose={nothing} search={async () => []} tab={tab} view={view} spread />
    </div>
  );
}
