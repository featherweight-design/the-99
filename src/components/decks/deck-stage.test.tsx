import { act, render, screen } from "@testing-library/react";
import { Component, startTransition, Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

/** The builder, standing in: what it was handed, and whether it is the same one it was. */
let mounts = 0;
vi.mock("./builder-shell", () => ({
  BuilderShell: function Shell(p: { waiting?: boolean; suggestions: unknown[]; deck: { name: string } }) {
    const [n] = useState(() => (mounts += 1));
    return <p data-testid="shell">{`${p.deck.name} ${p.waiting ? "waiting" : "whole"} ${p.suggestions.length} #${n}`}</p>;
  },
}));

const { DeckStage } = await import("./deck-stage");
type Rest = import("./deck-stage").DeckRest;

const rest = (n: number) => ({ suggestions: Array.from({ length: n }, () => ({})) }) as unknown as Rest;
const list = (name = "Zimone") => ({ deck: { name } }) as unknown as Omit<ComponentProps<typeof DeckStage>, "rest">;
const shell = () => screen.getByTestId("shell").textContent;
function later() {
  let land!: (r: Rest) => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<Rest>((a, b) => { land = a; fail = b; });
  return { promise, land, fail };
}
class Caught extends Component<{ children: ReactNode }, { failed: string | null }> {
  override state: { failed: string | null } = { failed: null };
  static getDerivedStateFromError(e: Error) { return { failed: e.message }; }
  override render() { return this.state.failed ? <p data-testid="error">{this.state.failed}</p> : this.props.children; }
}

afterEach(() => { mounts = 0; vi.restoreAllMocks(); });

describe("DeckStage", () => {
  it("draws the list while the rest is out, then gives the same builder the rest", async () => {
    const r = later();
    render(<DeckStage {...list()} rest={r.promise} />);
    expect(shell()).toBe("Zimone waiting 0 #1");
    await act(async () => { r.land(rest(3)); });
    expect(shell()).toBe("Zimone whole 3 #1");
  });

  it("never waits when the page waited for everything", () => {
    render(<DeckStage {...list()} rest={rest(2)} />);
    expect(shell()).toBe("Zimone whole 2 #1");
  });

  it("draws whole on its first frame over a rest that already landed, as a prefetched page's has", async () => {
    const r = later();
    const first = render(<DeckStage {...list()} rest={r.promise} />);
    await act(async () => { r.land(rest(1)); });
    first.unmount();
    // Read before any effect or promise callback runs: the server's markup would say waiting, a client mount must not.
    render(<DeckStage {...list()} rest={r.promise} />);
    expect(shell()).toBe("Zimone whole 1 #2");
  });

  it("prints the waiting list on the server, so hydration meets the markup it was sent", async () => {
    // The answer is recorded first, so only the server snapshot can still say waiting.
    const r = later();
    const client = render(<DeckStage {...list()} rest={r.promise} />);
    await act(async () => { r.land(rest(1)); });
    expect(shell()).toBe("Zimone whole 1 #1");
    client.unmount();
    expect(renderToString(<DeckStage {...list()} rest={r.promise} />)).toContain("waiting");
  });

  it("keeps the loaded deck up while a refresh's rest is out, and never waits again", async () => {
    const one = later();
    const two = later();
    let refresh!: () => void;
    function Page() {
      const [v, setV] = useState({ name: "Before", promise: one.promise });
      refresh = () => startTransition(() => setV({ name: "After", promise: two.promise }));
      return <Suspense fallback={<p>fell back</p>}><DeckStage {...list(v.name)} rest={v.promise} /></Suspense>;
    }
    render(<Page />);
    await act(async () => { one.land(rest(1)); });
    await act(async () => { refresh(); });
    expect(shell()).toBe("Before whole 1 #1");
    expect(screen.queryByText("fell back")).toBeNull();
    await act(async () => { two.land(rest(4)); });
    expect(shell()).toBe("After whole 4 #1");
  });

  it("takes an action's whole answer at once, over a rest still out", async () => {
    const r = later();
    const view = render(<DeckStage {...list()} rest={r.promise} />);
    view.rerender(<DeckStage {...list("Edited")} rest={rest(5)} />);
    expect(shell()).toBe("Edited whole 5 #1");
  });

  it("throws a failed rest to the route's error page", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = later();
    render(<Caught><DeckStage {...list()} rest={r.promise} /></Caught>);
    await act(async () => { r.fail(new Error("no suggestions")); });
    expect(screen.getByTestId("error").textContent).toBe("no suggestions");
  });
});
