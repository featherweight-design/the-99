import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hide = vi.fn();
vi.mock("../../app/decks/tuning-actions", () => ({ hideTuningIntro: () => hide() }));
vi.mock("../../app/decks/tuning-hub-actions", () => ({ readTuningHub: vi.fn(), readTuningHistory: vi.fn(), readTuningPastRun: vi.fn() }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));
vi.mock("../../lib/ui/reveal", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/ui/reveal")>()),
  noteAppScroll: vi.fn(),
}));

import { tuningIntroCopy as copy } from "../../lib/copy/tuning-intro";
import type { IntroFacts } from "../../lib/tuning/intro-steps";
import { STRATEGY_HEADING_ID } from "./strategy-block";
import { TUNING_TOOLS_HEAD_ID } from "./tuning-hub";
import { TuningIntro, type TuningIntroPresses } from "./tuning-intro";

const art = { fan: { left: null, right: null, commander: null }, pair: { out: null, in: null } };
const facts = (f: Partial<IntroFacts> = {}): IntroFacts => ({ built: 99, bodySize: 99, games: 3, focused: false, suggestedRan: false, ...f });
let presses: TuningIntroPresses;

beforeEach(() => {
  hide.mockReset();
  hide.mockResolvedValue({ ok: true });
  presses = { onDeck: vi.fn(), onCuts: vi.fn(), onLogGame: vi.fn(), onHistory: vi.fn() };
});

/** The shell's side: it holds the fold, as BuilderShell does. */
function Held({ initiallyOpen = true, f = facts(), hasStrategy = true }: { initiallyOpen?: boolean; f?: IntroFacts; hasStrategy?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  return <TuningIntro open={open} onOpenChange={setOpen} facts={f} hasStrategy={hasStrategy} focus={null} ring={[]} art={art} presses={presses} />;
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("the Tuning intro", () => {
  it("draws open with no mark: the title and four steps, the first unmet one Next", () => {
    const { container } = render(<Held />);
    expect(screen.getByRole("heading", { name: copy.title })).toBeTruthy();
    const states = [...container.querySelectorAll("[data-intro-step]")].map((li) => li.getAttribute("data-intro-state"));
    expect(states).toEqual(["done", "done", "next", "later"]);
  });

  it("draws folded once the account carries the mark, naming this deck's next step", () => {
    const { container } = render(<Held initiallyOpen={false} />);
    expect(container.querySelector('[data-tuning-intro="open"]')).toBeNull();
    const line = screen.getByRole("button", { name: copy.foldedAria });
    expect(line.getAttribute("aria-expanded")).toBe("false");
    expect(line.textContent).toContain(copy.foldedStep(3));
  });

  it("Hide folds it and writes the mark; the folded press opens it again without writing", async () => {
    const { container } = render(<Held />);
    press(copy.hide);
    expect(container.querySelector('[data-tuning-intro="open"]')).toBeNull();
    await vi.waitFor(() => expect(hide).toHaveBeenCalledTimes(1));
    press(copy.foldedAria);
    expect(container.querySelector('[data-tuning-intro="open"]')).not.toBeNull();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("each step's press reaches its place", () => {
    render(<Held />);
    press(copy.steps[0].press);
    expect(presses.onDeck).toHaveBeenCalledTimes(1);
    press(copy.steps[1].press);
    expect(presses.onLogGame).toHaveBeenCalledTimes(1);
  });

  it("over the body size, step 1 opens Proposed cuts; a pair's 98 is the full list", () => {
    const { unmount } = render(<Held f={facts({ built: 100 })} />);
    press(copy.steps[0].pressOver);
    expect(presses.onCuts).toHaveBeenCalledTimes(1);
    unmount();
    const { container } = render(<Held f={facts({ built: 98, bodySize: 98 })} />);
    expect(container.querySelector('[data-intro-step="1"]')?.getAttribute("data-intro-state")).toBe("done");
  });

  it("Choose ↓ and Tools ↓ move focus to their headings", () => {
    render(
      <>
        <Held />
        <h2 id={STRATEGY_HEADING_ID} tabIndex={-1}>strategy</h2>
        <h2 id={TUNING_TOOLS_HEAD_ID} tabIndex={-1}>tools</h2>
      </>,
    );
    Element.prototype.scrollIntoView = vi.fn();
    press(copy.steps[2].press);
    expect(document.activeElement?.id).toBe(STRATEGY_HEADING_ID);
    press(copy.steps[3].press);
    expect(document.activeElement?.id).toBe(TUNING_TOOLS_HEAD_ID);
  });

  it("with no strategy box on the landing, step 3 draws no press", () => {
    render(<Held hasStrategy={false} />);
    expect(screen.queryByRole("button", { name: copy.steps[2].press })).toBeNull();
  });

  it("after a run, step 4 reads History and opens it", () => {
    render(<Held f={facts({ focused: true, suggestedRan: true })} />);
    press(copy.steps[3].pressDone);
    expect(presses.onHistory).toHaveBeenCalledTimes(1);
  });
});
