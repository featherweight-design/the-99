import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { CardDetailProvider } from "../../cards/card-detail-provider";
import { dollars } from "../../../lib/copy/dollars";
import { guidedBuildCopy } from "../../../lib/copy/guided-build";
import { strategyIdeasCopy } from "../../../lib/copy/strategy-ideas";
import type { ReadyStrategy } from "../../../lib/guided/ready-v2";
import type { GuidedState } from "../../../lib/guided/store";
import { CARD_CAP_CENTS } from "../../../lib/precons/upgrade/constants";
import { ResultView } from "./guided-result-view";
import { GuidedRunPage } from "./guided-run-view";

const copy = strategyIdeasCopy.ready;
const wait = strategyIdeasCopy.wait;
const ready = (kind: "build" | "add", held: number, of: number, out: ReadyStrategy["out"] = null): ReadyStrategy => ({
  id: kind, kind, name: `Named ${kind}`, early: "Ramp first.", catch: "Exile stops it.", of, out,
  cards: Array.from({ length: held }, (_, i) => ({ oracleId: `${kind}${i}`, name: `${kind} card ${i}`, imageUri: null, reason: null, kept: false, buy: false, price: null })),
});
const run = (list: ReadyStrategy[], over: Partial<GuidedState> = {}): GuidedState => ({
  id: "r1", kind: "draft", draftApplied: null, state: "done", strategyKey: "plan", strategyLabel: "Named build", createdAt: new Date(), pairs: [], buyTotalCents: 0,
  bracketBefore: null, bracketAfter: null, bracketTarget: 3, poolMode: "cap", budgetCents: null, kept: [], direction: null, errorClass: null,
  themes: [{ label: "Graveyard", key: "graveyard" }], readyStrategies: list,
  strategies: list.map((s) => ({ id: s.id, kind: s.kind, name: s.name, pitch: "", wins: "", turns: "", early: s.early, catch: s.catch, hingeOracleId: null, cards: [] })), ...over,
});
const Cards = ({ children }: { children: ReactNode }) => <CardDetailProvider fetchCard={async () => null}>{children}</CardDetailProvider>;
const result = (r: GuidedState) => render(<ResultView run={r} deckName="Harvest" />, { wrapper: Cards });

describe("a strategy on Guided build's Ready screen", () => {
  it("puts the plan in the Themes fact's place, and an addition beside the themes", () => {
    const { unmount } = result(run([ready("build", 3, 3)]));
    expect(screen.getByText(copy.plan)).toBeTruthy();
    expect(screen.queryByText(guidedBuildCopy.run.result.themesFact)).toBeNull();
    expect(screen.getByText(copy.head.build)).toBeTruthy();
    expect(screen.getByText(copy.all(3))).toBeTruthy();
    unmount();
    result(run([ready("add", 3, 3)]));
    expect(screen.getByText(guidedBuildCopy.run.result.themesFact)).toBeTruthy();
    expect(screen.getByText(copy.also)).toBeTruthy();
    expect(screen.getByText(copy.head.add)).toBeTruthy();
  });

  it("says why the others are out only when that is known", () => {
    const line = (out: ReadyStrategy["out"]) => {
      const { unmount } = result(run([ready("build", 2, 5, out)]));
      const text = screen.getByTestId("guided-strategy").textContent ?? "";
      unmount();
      return text;
    };
    expect(line("owned")).toContain(`${copy.some(2, 5)} ${copy.out.owned(3, false)}`);
    expect(line("price")).toContain(copy.out.price(3, false, dollars(CARD_CAP_CENTS)));
    expect(line(null)).toContain(copy.some(2, 5));
    expect(line(null)).not.toContain(copy.out.owned(3, false));
  });

  it("speaks of no others when none are in", () => {
    result(run([ready("build", 0, 8, "owned")]));
    const text = screen.getByTestId("guided-strategy").textContent;
    expect(text).toContain(`${copy.some(0, 8)} ${copy.out.owned(8, true)}`);
    expect(copy.out.owned(8, true)).not.toContain("8");
  });

  it("opens every card and how to play it in place", () => {
    result(run([ready("build", 8, 8)]));
    const box = within(screen.getByTestId("guided-strategy"));
    expect(box.getAllByRole("listitem")).toHaveLength(6);
    fireEvent.click(box.getByRole("button", { name: copy.showAll(8) }));
    expect(box.getAllByRole("listitem")).toHaveLength(8);
    expect(box.getByRole("button", { name: copy.showFewer }).getAttribute("aria-expanded")).toBe("true");
    expect(box.queryByText("Ramp first.")).toBeNull();
    fireEvent.click(box.getByRole("button", { name: copy.how }));
    expect(box.getByText("Ramp first.")).toBeTruthy();
    expect(box.getByText("Exile stops it.")).toBeTruthy();
  });
});

describe("a strategy in Guided build's wait", () => {
  const page = (r: GuidedState) => render(<GuidedRunPage deckId="d1" deckName="Harvest" g={{ run: r, starting: false, refused: false, retry: () => {}, lost: false }} onOpenDeck={() => {}} />);
  const waiting = (held: number) => run([ready("build", 0, 5), ready("add", 0, 4)], { state: "running", stage: "lands", stageFacts: { candidates: 200, themes: ["Named build"], cards: 60, swaps: 0, strategyCards: 5, strategyHeld: held } });

  it("names the strategy as each step finishes", () => {
    page(waiting(5));
    expect(screen.getByText(new RegExp(wait.pool(5, "build")))).toBeTruthy();
    expect(screen.getByText(`${wait.toward("Named build")} · ${wait.plus("Named add")}`)).toBeTruthy();
    expect(screen.getByText(new RegExp(wait.held(5, "build")))).toBeTruthy();
  });

  it("never says the cards are all still in when one came out", () => {
    page(waiting(4));
    expect(screen.queryByText(new RegExp(wait.held(5, "build")))).toBeNull();
  });
});
