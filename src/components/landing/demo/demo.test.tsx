import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { landingCopy } from "../../../lib/copy/landing";
import type { DemoCardData } from "../../../lib/demo/project-cards";
import type { Projected } from "../../../lib/demo/projected";
import { useCardDetail } from "../../cards/card-detail-context";

const loaded = vi.hoisted(() => ({ run: null as null | (() => unknown), stepsFail: false, opens: false, cards: ((_step?: string) => Promise.resolve(null)) as (step?: string) => Promise<unknown>, cardLoads: 0, loadSteps: [] as string[] }));
// The data module and the steps are the Start press's two dynamic imports: stood in for, so the test sets what the data returns
// or throws and whether the steps' chunk fails.
vi.mock("../../../lib/demo/projected", () => ({ projected: () => loaded.run?.() }));
// The browser's Back reaches the dialog through `useDialogA11y`'s `onBackStep`: the test takes hold of what the dialog handed it and
// calls it, rather than driving a traversal (which jsdom delivers on its own schedule).
const backHook = vi.hoisted(() => ({ onBackStep: null as null | (() => boolean) }));
vi.mock("../../../lib/a11y/dialog", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../../lib/a11y/dialog")>();
  return {
    ...real,
    useDialogA11y: (...args: Parameters<typeof real.useDialogA11y>) => {
      backHook.onBackStep = args[2]?.onBackStep ?? null;
      return real.useDialogA11y(...args);
    },
  };
});

// The frame is under test, not the drawing halves or the launch form: each is stood in for. The steps module is read once the
// press's imports land (`steps.StepBody`), so a getter that throws stands in for a chunk that failed to load. The rings' selectors
// (`demo-rings`) name controls inside the real steps, so the stand-in draws no ring. The body's press asks the card details
// context to open a card as a step's row does, and the host stands in for the dialog: it names the card, its list and its deck.
vi.mock("./demo-steps", () => ({
  get StepBody() {
    if (loaded.stepsFail) throw new Error("steps chunk failed");
    const Body = ({ index }: { index: number }) => {
      const { open, openOracleId, sessionActive } = useCardDetail();
      return (
        <div>
          <p data-testid="body">body {index + 1}</p>
          <button type="button" data-testid="press-o1" onClick={(e) => open("o1", [{ oracleId: "o1", imageUri: null }, { oracleId: "o2", imageUri: null }], undefined, { opener: e.currentTarget })}>press o1</button>
          <button type="button" data-testid="press-o9" onClick={() => open("o9")}>press o9</button>
          <p data-testid="context-state">{String(openOracleId)} {String(sessionActive)}</p>
        </div>
      );
    };
    return Body;
  },
  // The card details' loader and the lookup a press opens by, as the steps chunk re-exports them: the loader is counted, and answers
  // what the test sets (the data, null for a file with none, or a rejection).
  loadDemoCardDetails: (step?: string) => {
    loaded.cardLoads += 1;
    loaded.loadSteps.push(String(step));
    return loaded.cards(step);
  },
  // The chunks a step on screen needs (the real mapping is `cardStepsFor`, pinned in demo-detail.test.ts) and the merge of what has landed.
  cardStepsOf: (_data: unknown, index: number) => (index < 3 ? ["binder"] : index < 6 ? ["played"] : ["over", "under"]),
  mergeCardChunks: (parts: { cardDetails: Record<string, unknown>; deckCombos: unknown }[]) => ({ cardDetails: Object.assign({}, ...parts.map((p) => p.cardDetails)), deckCombos: parts[0].deckCombos }),
  detailFor: (cards: { cardDetails: Record<string, unknown> }, id: string) => cards.cardDetails[id],
  get DemoCardHost() {
    const Host = ({ opened, onPage, onClose }: { opened: { oracleId: string; siblings: readonly { oracleId: string }[]; opener: HTMLElement | null; role: string | null }; onPage: (id: string) => void; onClose: () => void }) => (
      <div role="dialog" data-testid="host" data-id={opened.oracleId} data-siblings={opened.siblings.map((x) => x.oracleId).join(",")} data-opener={opened.opener?.getAttribute("data-testid") ?? ""} data-role={opened.role ?? ""}>
        <button type="button" data-testid="host-page" onClick={() => onPage("o2")}>page</button>
        <button type="button" data-testid="host-close" onClick={onClose}>close</button>
      </div>
    );
    return Host;
  },
}));
vi.mock("./demo-rings", () => ({ ringTarget: () => null, ringPlace: () => "top", stepOpensCards: (_data: unknown, cards: unknown) => loaded.opens && cards !== null }));
const signUp = vi.hoisted(() => ({ open: false }));
vi.mock("../launch-panel", () => ({ LaunchPanel: () => <p data-testid="launch-panel">launch form</p>, useOpenSignUp: () => signUp.open }));

const { Demo } = await import("./demo");
const c = landingCopy.demo;
const art = [1, 2, 3, 4, 5, 6].map((n) => ({ src: `https://cards.example/${n}.jpg`, name: `Card ${n}` }));
const data = { collection: { totalCards: 2140, cards: [] } } as unknown as Projected;
/** The card data with details for two cards: a press on `o1` or `o2` opens, any other card opens nothing. */
const cardData = { cardDetails: { o1: { oracleId: "o1" }, o2: { oracleId: "o2" } }, deckCombos: { played: {}, over: {}, under: {} } } as unknown as DemoCardData;

beforeEach(() => {
  loaded.run = () => data;
  loaded.stepsFail = false;
  loaded.opens = false;
  loaded.cards = () => Promise.resolve(null);
  loaded.cardLoads = 0;
  loaded.loadSteps = [];
});
afterEach(async () => {
  cleanup();
  // The dialog mirrors its step into the address (`?demo=`) and a mount reads it back: the next test starts from the bare page.
  window.history.replaceState(null, "", "/");
  // A dialog let go of leaves its history entry a task for the next dialog to adopt or the browser to pop (`useBackDismiss`):
  // wait it out, so a test that presses Back finds only its own entry.
  await new Promise((r) => setTimeout(r, 40));
});

/** Press Start and wait for step 1: the data arrives through a promise. */
const start = async () => {
  fireEvent.click(screen.getByTestId("demo-start"));
  await screen.findByTestId("demo-step");
};
const next = () => fireEvent.click(screen.getByTestId("demo-next"));
/** The full-screen dialog Start opens: the section's own card keeps its heading behind it, so a heading is read inside the dialog. */
const dialog = () => within(screen.getByTestId("demo-dialog"));
const stepHeading = () => dialog().getByRole("heading", { level: 3 });

describe("Try it's frame", () => {
  it("keeps the section header through every phase and draws the start inside one bordered card, a fan of the binder's own art beside the words", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(c.title);
    expect(screen.getByText(c.eyebrow)).toBeInTheDocument();
    expect(screen.getByText(c.lead("ten"))).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3 })).toHaveTextContent(c.startTitle("Chandra"));
    expect(screen.getByText(c.startBody("Chandra", "ten"))).toBeInTheDocument();
    expect(screen.getByTestId("demo-fan").querySelectorAll("img")).toHaveLength(3);
    expect(screen.queryByTestId("demo-app")).toBeNull();
    await start();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(c.title);
  });

  it("walks eleven steps when the Upgrade claim and the fixture have it: Precon Upgrade is step 7, built from the claim's units, and the steps after it keep their bodies", async () => {
    render(<Demo art={art} publicPages upgrade={{ units: 2 }} />);
    expect(screen.getByText(c.lead("eleven"))).toBeInTheDocument();
    await start();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 11));
    for (let i = 0; i < 6; i++) next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(7, 11));
    expect(stepHeading()).toHaveTextContent(c.upgradeStep.title());
    expect(screen.getByTestId("body")).toHaveTextContent("body 7");
    expect(screen.getByText(landingCopy.credits.many(2))).toBeInTheDocument();
    next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(8, 11));
    expect(stepHeading()).toHaveTextContent(c.steps[6].title());
    expect(screen.getByTestId("body")).toHaveTextContent("body 11");
  });

  it("walks twelve steps with the Guided build too: it is step 5, another player's build, and Precon Upgrade moves to 8 with its own body", async () => {
    render(<Demo art={art} publicPages upgrade={{ units: 2 }} guided={{ deckName: "Thranduil", budgetCents: 15000 }} />);
    expect(screen.getByText(c.lead("twelve"))).toBeInTheDocument();
    await start();
    for (let i = 0; i < 4; i++) next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(5, 12));
    expect(stepHeading()).toHaveTextContent(c.guidedStep.title());
    // One element with its blank line kept (`whitespace-pre-line`), so the text is matched as it stands.
    expect(screen.getByText(c.guidedStep.line("Chandra", "Thranduil", "$150"), { normalizer: (text) => text })).toBeInTheDocument();
    expect(screen.getByText(c.guidedStep.stage)).toBeInTheDocument();
    expect(screen.getByText(landingCopy.credits.many(3))).toBeInTheDocument();
    expect(screen.getByTestId("body")).toHaveTextContent("body 10");
    next();
    expect(stepHeading()).toHaveTextContent(c.steps[4].title());
    expect(screen.getByTestId("body")).toHaveTextContent("body 5");
    expect(screen.queryByText(c.guidedStep.stage)).toBeNull();
    next();
    next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(8, 12));
    expect(screen.getByTestId("body")).toHaveTextContent("body 7");
  });

  it("opens at its step from a link elsewhere on the page, without leaving it, and leaves a modified press to the browser", async () => {
    render(<><a href="?demo=step-4" data-demo-step={4}>Whole build</a><Demo art={art} publicPages upgrade={{ units: 2 }} guided={{ deckName: "Thranduil", budgetCents: 15000 }} /></>);
    const link = screen.getByRole("link", { name: "Whole build" });
    expect(fireEvent.click(link, { ctrlKey: true })).toBe(true);
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    expect(fireEvent.click(link)).toBe(false);
    expect(await screen.findByTestId("demo-step")).toHaveTextContent(c.step(5, 12));
    expect(stepHeading()).toHaveTextContent(c.guidedStep.title());
  });

  it("Start opens a full-screen dialog at step 1: Step N of 10, its heading and no Back, the app inside it and the section's card behind it", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    await start();
    expect(screen.getByTestId("demo-dialog")).toHaveAttribute("aria-modal", "true");
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10));
    expect(screen.getByTestId("demo-step")).toHaveAttribute("aria-live", "polite");
    expect(stepHeading()).toHaveTextContent(c.steps[0].title("Chandra"));
    expect(screen.getByTestId("demo-dialog").contains(screen.getByTestId("demo-app"))).toBe(true);
    expect(screen.getByTestId("demo").contains(screen.getByTestId("demo-app"))).toBe(false);
    expect(screen.getByText(c.startBody("Chandra", "ten"))).toBeInTheDocument();
    expect(screen.getByTestId("body")).toHaveTextContent("body 1");
    expect(screen.queryByRole("button", { name: c.back })).toBeNull();
    expect(screen.getByTestId("demo-app")).toBeInTheDocument();
  });

  it("names the collection's real count in step 1 and each step's own chips", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    expect(screen.getByText(/2,140 cards/)).toBeInTheDocument();
    next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(2, 10));
    next();
    expect(screen.getAllByTestId("demo-tag").map((t) => t.textContent)).toEqual(c.steps[2].tags.map((t) => t.label));
    next();
    next();
    // Step 5 carries one label: the Overview costs a credit and the bracket comes with it, so nothing on it reads Free.
    expect(screen.getAllByTestId("demo-tag").map((t) => t.textContent)).toEqual(landingCopy.demo.steps.find((s) => s.id === "analysis")!.tags.map((t) => t.label));
    expect(screen.queryByText("Free")).toBeNull();
  });

  it("moves focus to the step's heading on every press that changes the card", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    expect(screen.getByRole("heading", { level: 3 })).not.toHaveFocus();
    await start();
    expect(stepHeading()).toHaveFocus();
    next();
    expect(stepHeading()).toHaveTextContent(c.steps[1].title("Chandra"));
    expect(stepHeading()).toHaveFocus();
  });

  it("draws the bar from the copy's step count, lit through the step", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    const segments = screen.getByTestId("demo-step").parentElement!.querySelectorAll("[data-on], span.block");
    expect(segments).toHaveLength(c.steps.length);
    expect([...segments].filter((s) => s.hasAttribute("data-on"))).toHaveLength(2);
  });

  it("Back goes to the step before; step 1 has none", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    fireEvent.click(screen.getByRole("button", { name: c.back }));
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10));
    expect(screen.queryByRole("button", { name: c.back })).toBeNull();
  });

  it("Skip lands on the end and says what was skipped; Go back returns to the first skipped step", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    next();
    next();
    fireEvent.click(screen.getByRole("button", { name: c.skip }));
    expect(screen.getByTestId("demo-skipped")).toHaveTextContent(c.end.skipped(4, 10));
    expect(screen.getByTestId("launch-panel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: c.end.goBack(4) }));
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(4, 10));
  });

  it("draws no foot under the words: Skip to the end is pinned in the top bar and the end carries the launch panel", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    expect(screen.queryByText("Want to try it on your own cards?")).toBeNull();
    expect(screen.queryByTestId("launch-panel")).toBeNull();
    expect(screen.getByRole("button", { name: c.skip })).toBeInTheDocument();
  });

  it("closes by the bare close and by Escape, keeps the step, and the section then reads Carry on from step N with a quiet Start over", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    next();
    fireEvent.click(screen.getByRole("button", { name: c.closeAria }));
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    expect(screen.getByTestId("demo-start")).toHaveTextContent(c.carryOn(3));
    expect(screen.getByTestId("demo-start-over")).toHaveTextContent(c.end.startOver);
    await waitFor(() => expect(screen.getByTestId("demo-start")).toHaveFocus());
    fireEvent.click(screen.getByTestId("demo-start"));
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(3, 10));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    fireEvent.click(screen.getByTestId("demo-start-over"));
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10));
  });

  it("holds the page behind it: the dialog is the only thing a reader can scroll, and it names itself", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    expect(screen.getByTestId("demo-dialog")).toHaveAttribute("aria-label", c.title);
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: c.closeAria }));
    expect(document.body.style.overflow).not.toBe("hidden");
  });

  it("puts both of the dialog's scrollers back at the top when the step changes", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    // The column (below 1024px) and the app side (from 1024px): two scrollers, each carrying an overflow-y-auto class.
    const scrollers = [...screen.getByTestId("demo-dialog").querySelectorAll<HTMLElement>('[class*="overflow-y-auto"]')];
    expect(scrollers).toHaveLength(2);
    for (const el of scrollers) el.scrollTop = 120;
    next();
    for (const el of scrollers) expect(el.scrollTop).toBe(0);
  });

  it("the end card has no heading above the launch panel of its own: its title, the fan, the panel and Start over", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    fireEvent.click(screen.getByRole("button", { name: c.skip }));
    expect(dialog().getAllByRole("heading", { level: 3 })).toHaveLength(1);
    expect(stepHeading()).toHaveTextContent(c.end.title("Chandra"));
    expect(dialog().getByTestId("demo-fan").querySelectorAll("img")).toHaveLength(3);
    expect(screen.getByText(c.end.label)).toBeInTheDocument();
  });

  it.each([[true, c.end.lead], [false, c.end.leadInviteOnly]])("the end's lead with sign-up open: %s", async (open, lead) => {
    signUp.open = open;
    try {
      render(<Demo art={art} publicPages upgrade={null} />);
      await start();
      fireEvent.click(screen.getByRole("button", { name: c.skip }));
      expect(screen.getByText(lead)).toBeInTheDocument();
    } finally {
      signUp.open = false;
    }
  });

  it("step 10 says See the end and ends with no skipped line; Start over opens step 1 again, and Close returns the section to Start", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    for (let i = 0; i < 9; i++) next();
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(10, 10));
    expect(screen.getByTestId("demo-next")).toHaveTextContent(c.seeEnd);
    next();
    expect(screen.queryByTestId("demo-skipped")).toBeNull();
    expect(stepHeading()).toHaveTextContent(c.end.title("Chandra"));
    fireEvent.click(screen.getByRole("button", { name: c.end.startOver }));
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10));
    for (let i = 0; i < 9; i++) next();
    next();
    fireEvent.click(screen.getByTestId("demo-end-close"));
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    expect(screen.getByTestId("demo-start")).toHaveTextContent(c.start);
    expect(screen.queryByTestId("demo-start-over")).toBeNull();
  });

  it("Skip from the last step skips nothing", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    for (let i = 0; i < 9; i++) next();
    fireEvent.click(screen.getByRole("button", { name: c.skip }));
    expect(screen.queryByTestId("demo-skipped")).toBeNull();
  });

  it("loads the data on Start, not before: the button is busy while it loads, then step 1 opens", async () => {
    const load = vi.fn(() => data);
    loaded.run = load;
    render(<Demo art={art} publicPages upgrade={null} />);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("demo-start"));
    expect(screen.getByTestId("demo-start")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("demo-start")).toHaveTextContent(c.loading);
    await screen.findByTestId("demo-step");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("says the load failed and lets Start try again, then opens step 1", async () => {
    loaded.run = () => {
      throw new Error("chunk failed");
    };
    render(<Demo art={art} publicPages upgrade={null} />);
    fireEvent.click(screen.getByTestId("demo-start"));
    expect(await screen.findByTestId("demo-load-failed")).toHaveTextContent(c.loadFailed);
    expect(screen.getByTestId("demo-start")).toHaveTextContent(c.start);
    expect(screen.getByTestId("demo-start")).not.toHaveAttribute("aria-busy");
    loaded.run = () => data;
    fireEvent.click(screen.getByTestId("demo-start"));
    await waitFor(() => expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10)));
    expect(screen.queryByTestId("demo-load-failed")).toBeNull();
  });

  it("says the load failed when the steps' chunk fails though the data came, and Start tries again", async () => {
    loaded.stepsFail = true;
    render(<Demo art={art} publicPages upgrade={null} />);
    fireEvent.click(screen.getByTestId("demo-start"));
    expect(await screen.findByTestId("demo-load-failed")).toHaveTextContent(c.loadFailed);
    expect(screen.queryByTestId("demo-step")).toBeNull();
    loaded.stepsFail = false;
    fireEvent.click(screen.getByTestId("demo-start"));
    await waitFor(() => expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10)));
    expect(screen.getByTestId("body")).toHaveTextContent("body 1");
  });

  it("treats a file with no data as a failed load", async () => {
    loaded.run = () => null;
    render(<Demo art={art} publicPages upgrade={null} />);
    fireEvent.click(screen.getByTestId("demo-start"));
    expect(await screen.findByTestId("demo-load-failed")).toBeInTheDocument();
  });

  it("says Select any card to open it in step 1 only where a press opens a card, and draws it when the card details land", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
    expect(screen.getByTestId("demo-dialog")).not.toHaveTextContent("Select any card to open it.");
    cleanup();
    loaded.opens = true;
    loaded.cards = () => Promise.resolve(cardData);
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    expect(await screen.findByText(/Select any card to open it\./)).toBeInTheDocument();
  });

  it("says nothing of a card press while the card details have not landed, or when they never do (a file with none)", async () => {
    loaded.opens = true;
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
    expect(screen.getByTestId("demo-dialog")).not.toHaveTextContent("Select any card to open it.");
  });

  it("fetches the card details once the steps have landed, never before Start", async () => {
    loaded.cards = () => Promise.resolve(cardData);
    render(<Demo art={art} publicPages upgrade={null} />);
    await new Promise((r) => setTimeout(r, 300));
    expect(loaded.cardLoads).toBe(0);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
  });
});

describe("Try it's step in the address", () => {
  it("writes the step to ?demo= while the dialog is up, marked to stop Back on, and takes it off when the dialog closes", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(window.location.search).toBe("?demo=step-0"));
    expect(window.history.state).toMatchObject({ keepOnBack: true });
    next();
    await waitFor(() => expect(window.location.search).toBe("?demo=step-1"));
    fireEvent.click(screen.getByRole("button", { name: c.closeAria }));
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("takes the step off the address on the end card, so a reload there does not reopen a step", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(window.location.search).toBe("?demo=step-0"));
    fireEvent.click(screen.getByRole("button", { name: c.skip }));
    expect(screen.getByTestId("demo-skipped")).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe(""));
  });

  it("takes the browser's Back from the end card to where it was reached from: the first skipped step, or the last", () => {
    const back = () => { act(() => { backHook.onBackStep?.(); }); };
    render(<Demo art={art} publicPages upgrade={null} />);
    return start().then(() => {
      next();
      fireEvent.click(screen.getByRole("button", { name: c.skip }));
      expect(screen.getByTestId("demo-skipped")).toBeInTheDocument();
      back();
      expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(2, 10));
      for (let i = 0; i < 9; i++) next();
      expect(screen.queryByTestId("demo-skipped")).toBeNull();
      expect(screen.getByTestId("demo-dialog")).toHaveTextContent(c.end.label);
      back();
      expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(10, 10));
    });
  });

  it("takes Back a step at a time and refuses it on the first, which then closes", async () => {
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    next();
    next();
    act(() => { expect(backHook.onBackStep?.()).toBe(true); });
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(2, 10));
    act(() => { expect(backHook.onBackStep?.()).toBe(true); });
    expect(screen.getByTestId("demo-step")).toHaveTextContent(c.step(1, 10));
    act(() => { expect(backHook.onBackStep?.()).toBe(false); });
  });

  it("opens the dialog again at the step the address names (the Back from a page a row left to), and ignores a step that is not one", async () => {
    window.history.replaceState(null, "", "/?demo=step-2");
    render(<Demo art={art} publicPages upgrade={null} />);
    expect(await screen.findByTestId("demo-step")).toHaveTextContent(c.step(3, 10));
    cleanup();
    window.history.replaceState(null, "", "/?demo=step-99");
    render(<Demo art={art} publicPages upgrade={null} />);
    // Past the chunks' imports: a step that is not one would open nothing, however long `start` takes to land.
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByTestId("demo-dialog")).toBeNull();
    expect(screen.getByTestId("demo-start")).toHaveTextContent(c.start);
  });
});

describe("Try it's card details, step by step", () => {
  const binderData = { cardDetails: { o2: { oracleId: "o2" } }, deckCombos: { played: {}, over: {}, under: {} } } as unknown as DemoCardData;
  const playedData = { cardDetails: { o1: { oracleId: "o1" } }, deckCombos: { played: {}, over: {}, under: {} } } as unknown as DemoCardData;
  const byStep = (step?: string) => Promise.resolve(step === "played" ? playedData : binderData);
  const next3 = () => {
    next();
    next();
    next();
  };

  it("fetches only the chunk of the step on screen on idle, and the next step's once it has landed", async () => {
    loaded.cards = byStep;
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    // Step 1 asks for the binder alone: no played, over or under chunk rides along.
    await waitFor(() => expect(loaded.loadSteps).toContain("binder"));
    expect(loaded.loadSteps.filter((s) => s !== "binder")).toEqual([]);
    next();
    next();
    // Step 3's idle fetch lands, and the step after it (the played deck's) is fetched ahead.
    await waitFor(() => expect(loaded.loadSteps).toContain("played"), { timeout: 3000 });
    expect(loaded.loadSteps).not.toContain("over");
    expect(loaded.loadSteps).not.toContain("under");
  });

  it("fetches the step's own chunk on a press that finds none, and opens the card on arrival", async () => {
    loaded.cards = byStep;
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.loadSteps).toContain("binder"));
    await new Promise((r) => setTimeout(r, 0));
    // Step 4 is the played deck's: the binder's details do not hold o1, so the press fetches the played chunk and opens it.
    next3();
    fireEvent.click(screen.getByTestId("press-o1"));
    expect(await screen.findByTestId("host")).toHaveAttribute("data-id", "o1");
    expect(loaded.loadSteps).toContain("played");
  });
});

describe("Try it's card details", () => {
  /** Start with the card data on offer, and wait until the idle fetch has asked for it. */
  const startLoaded = async () => {
    loaded.cards = () => Promise.resolve(cardData);
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
    await Promise.resolve();
  };

  it("opens the card a press names, from the loaded details, with the list it pages and the control that opened it", async () => {
    await startLoaded();
    expect(screen.queryByTestId("host")).toBeNull();
    fireEvent.click(screen.getByTestId("press-o1"));
    const host = screen.getByTestId("host");
    expect(host).toHaveAttribute("data-id", "o1");
    expect(host).toHaveAttribute("data-siblings", "o1,o2");
    expect(host).toHaveAttribute("data-opener", "press-o1");
    // The context says the same: the open card, and a session while it is up.
    expect(screen.getByTestId("context-state")).toHaveTextContent("o1 true");
    // The press found the details in hand: it asked for nothing more.
    expect(loaded.cardLoads).toBe(1);
  });

  it("retries a failed card details fetch on the next press, and opens the card on arrival", async () => {
    let fail = true;
    loaded.cards = () => (fail ? Promise.reject(new Error("chunk failed")) : Promise.resolve(cardData));
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
    fireEvent.click(screen.getByTestId("press-o1"));
    await waitFor(() => expect(loaded.cardLoads).toBe(2));
    expect(screen.queryByTestId("host")).toBeNull();
    fail = false;
    fireEvent.click(screen.getByTestId("press-o1"));
    expect(await screen.findByTestId("host")).toHaveAttribute("data-id", "o1");
  });

  it("does not open a late card on a step the reader has left", async () => {
    let land: (cards: unknown) => void = () => {};
    loaded.cards = () => new Promise((resolve) => (land = resolve));
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    fireEvent.click(screen.getByTestId("press-o1"));
    next();
    land(cardData);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("host")).toBeNull();
  });

  it("opens nothing for a card with no details, and nothing at all from a file with none", async () => {
    await startLoaded();
    fireEvent.click(screen.getByTestId("press-o9"));
    expect(screen.queryByTestId("host")).toBeNull();
    expect(screen.getByTestId("context-state")).toHaveTextContent("null false");
    cleanup();
    loaded.cards = () => Promise.resolve(null);
    loaded.cardLoads = 0;
    render(<Demo art={art} publicPages upgrade={null} />);
    await start();
    await waitFor(() => expect(loaded.cardLoads).toBe(1));
    fireEvent.click(screen.getByTestId("press-o1"));
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByTestId("host")).toBeNull();
  });

  it("follows the dialog's page into the context and drops the card on close and on a step change", async () => {
    await startLoaded();
    fireEvent.click(screen.getByTestId("press-o1"));
    fireEvent.click(screen.getByTestId("host-page"));
    expect(screen.getByTestId("host")).toHaveAttribute("data-id", "o2");
    expect(screen.getByTestId("context-state")).toHaveTextContent("o2 true");
    fireEvent.click(screen.getByTestId("host-close"));
    expect(screen.queryByTestId("host")).toBeNull();
    expect(screen.getByTestId("context-state")).toHaveTextContent("null false");
    fireEvent.click(screen.getByTestId("press-o1"));
    expect(screen.getByTestId("host")).toBeInTheDocument();
    next();
    expect(screen.queryByTestId("host")).toBeNull();
  });
});
