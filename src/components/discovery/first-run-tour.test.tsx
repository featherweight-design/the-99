import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import type { TourCredits } from "../../lib/discovery/tour-steps";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { pwaInstallCopy } from "../../lib/copy/pwa-install";
import { creatorNoteCopy } from "../../lib/copy/discovery";
import { tourCopy } from "../../lib/copy/discovery";

const spend = vi.fn(() => Promise.resolve({ claimed: true }));
let account: string | null = "user_a";
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: account }) }));
vi.mock("../../app/tour-actions", () => ({ spendTourAction: () => spend() }));
vi.mock("../../lib/ui/reveal", () => ({ reveal: vi.fn(), noteAppScroll: vi.fn() }));
// A browser drops focus from a control the moment it goes inert; jsdom does not, so the mock does it, as Chrome would.
vi.mock("../../lib/a11y/inert-page", async (orig) => {
  const real = await orig<typeof import("../../lib/a11y/inert-page")>();
  const { useLayoutEffect } = await import("react");
  return {
    ...real,
    useInertPage: (host: HTMLElement | null, active: boolean) => {
      real.useInertPage(host, active);
      useLayoutEffect(() => {
        const el = document.activeElement;
        if (active && el instanceof HTMLElement && el.closest("[inert]")) el.blur();
      }, [host, active]);
    },
  };
});
const takeVisit = vi.fn();
vi.mock("../../lib/moments/visit", async (orig) => ({ ...(await orig<object>()), takeVisit: () => takeVisit() }));

const { FirstRunTour } = await import("./first-run-tour");
const { TargetsProvider, useTarget } = await import("./targets-provider");
const { useScrollLock } = await import("../../lib/a11y/dialog");
const { ARRIVE_MS } = await import("../moments/moments-provider");
const { offerInstallAsk, INSTALL_ROW_KEY } = await import("../pwa/install-ask");
const { useEffect, useRef, useState } = await import("react");
type InstallKind = import("../pwa/install-ask").InstallKind;
const installPress = vi.fn();
const installDismiss = vi.fn();

/** The header's Install slot as it draws: its target, and its ask offered. */
function InstallSlotStub({ kind }: { kind: InstallKind }) {
  const button = useRef<HTMLButtonElement | null>(null);
  const close = useRef<HTMLButtonElement | null>(null);
  const register = useTarget("tour:install");
  // As the real slot does: its ✕ dismisses it, and it goes, withdrawing its ask.
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (gone) return;
    return offerInstallAsk({
      kind,
      press: installPress,
      button: () => button.current,
      dismiss: () => {
        installDismiss();
        setGone(true);
      },
      closeButton: () => close.current,
    });
  }, [kind, gone]);
  // jsdom lays nothing out: the buttons report the header slot's boxes, so the pass-throughs have somewhere to sit.
  const boxed = (ref: { current: HTMLButtonElement | null }, x: number) => (el: HTMLButtonElement | null) => {
    ref.current = el;
    if (el) el.getBoundingClientRect = () => new DOMRect(x, 20, 44, 44);
  };
  if (gone) return null;
  return (
    <span ref={register}>
      <button type="button" ref={boxed(button, 150)}>
        Install
      </button>
      <button type="button" ref={boxed(close, 194)}>
        ✕
      </button>
    </span>
  );
}

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

function Sheet({ open }: { open: boolean }) {
  useScrollLock(open);
  return null;
}

/** A first-run Home: the app (every target but, optionally, the banner) and the tour beside it. */
function Home({
  banner = true,
  sheet = false,
  precons = true,
  credits = null,
  install = null,
  installHidden = false,
}: {
  banner?: boolean;
  sheet?: boolean;
  precons?: boolean;
  credits?: TourCredits | null;
  install?: InstallKind | null;
  installHidden?: boolean;
}) {
  return (
    <TargetsProvider>
      <div data-testid="app">
        <Lit id="tour:step-one" label="Upload" />
        <Lit id="tour:commanders" label="Commanders" />
        <Lit id="tour:decks" label="Decks" />
        <Lit id="tour:rules" label="Rules" />
        <Lit id="tour:account" label="Account" />
        {banner && <Lit id="tour:banner" label="About" />}
        {credits && <Lit id="tour:welcome" label="Fixture credits label" />}
        {install && (
          // `hidden`: the phone header at desktop width, mounted but not drawn, its ask still offered.
          <div hidden={installHidden}>
            <InstallSlotStub kind={install} />
          </div>
        )}
        <Sheet open={sheet} />
      </div>
      <FirstRunTour precons={precons} credits={credits} />
    </TargetsProvider>
  );
}

// The wait, then the claim's answer: the tour opens only once its claim comes back.
const arrive = async () => {
  await act(async () => {
    vi.advanceTimersByTime(ARRIVE_MS + 10);
  });
  // A claim that lands re-arms the wait at zero; one more tick opens it.
  await act(async () => {
    vi.advanceTimersByTime(1);
  });
};
const card = () => screen.getByRole("dialog");
const next = () => fireEvent.click(within(card()).getByRole("button", { name: /^(Next|Finish)$/ }));

beforeEach(() => {
  account = "user_a";
  sessionStorage.clear();
  vi.useFakeTimers();
  spend.mockClear();
  takeVisit.mockClear();
  installPress.mockClear();
  installDismiss.mockClear();
  localStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe("FirstRunTour", () => {
  it("opens once the page settles plus ARRIVE_MS, spends the tour and takes the visit", async () => {
    render(<Home />);
    expect(screen.queryByRole("dialog")).toBeNull();
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(tourCopy.steps.collection.title);
    expect(spend).toHaveBeenCalledTimes(1);
    // The visit is taken under the shared visit lock, a microtask later.
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("waits while a sheet is open over Home, and opens once it closes", async () => {
    const { rerender } = render(<Home sheet />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
    rerender(<Home sheet={false} />);
    await arrive();
    expect(card()).toBeInTheDocument();
  });

  it("never opens before the page has loaded, even when a sheet closes first", async () => {
    const ready = vi.spyOn(document, "readyState", "get").mockReturnValue("loading");
    const { rerender } = render(<Home sheet />);
    rerender(<Home sheet={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
    ready.mockReturnValue("complete");
    act(() => window.dispatchEvent(new Event("load")));
    await arrive();
    expect(card()).toBeInTheDocument();
    ready.mockRestore();
  });

  it("never opens in a hidden tab, and starts the wait again when the tab comes back", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    render(<Home />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
    hidden.mockReturnValue(false);
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    await arrive();
    expect(card()).toBeInTheDocument();
    hidden.mockRestore();
  });

  it("gives focus back to the control that held it before the tour, once it ends", async () => {
    render(<Home />);
    screen.getByRole("button", { name: "Upload" }).focus();
    await arrive();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    expect(screen.getByRole("button", { name: "Upload" })).toHaveFocus();
  });

  it("keeps focus on the card when Back takes step 2 to step 1, which has no Back", async () => {
    render(<Home />);
    await arrive();
    next();
    const back = within(card()).getByRole("button", { name: "Back" });
    back.focus();
    fireEvent.click(back);
    expect(within(card()).getByRole("button", { name: "Next" })).toHaveFocus();
  });

  it("announces each new stop, and not the opening", async () => {
    render(<Home />);
    await arrive();
    const live = () => document.querySelector("[data-tour-announce]")!;
    expect(live().textContent).toBe("");
    next();
    expect(live().textContent).toBe("2 of 7 · Commanders. See what you could build");
  });

  it("opens each step at the card's top, however far the last one was scrolled", async () => {
    render(<Home />);
    await arrive();
    card().scrollTop = 200;
    next();
    expect(card().scrollTop).toBe(0);
  });

  it("holds moments off while it runs", async () => {
    const { overPageCount } = await import("../../lib/moments/hold");
    render(<Home />);
    await arrive();
    expect(overPageCount().holds).toBe(1);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(overPageCount().holds).toBe(0);
  });

  it("holds the app inert while it runs, and lets it go when it ends", async () => {
    render(<Home />);
    await arrive();
    expect(screen.getByTestId("app").closest("[inert]")).not.toBeNull();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("app").closest("[inert]")).toBeNull();
  });

  it("with the sheet's rows, walks seven: the Credits stop is fifth, lists the rows and points at the strip", async () => {
    const credits: TourCredits = [
      { id: "overview", name: "Overview", short: "each", cost: "Fixture cost" },
      { id: "upgrade", name: "Fixture upgrade", short: "fixture short", cost: "Fixture cost two" },
    ];
    render(<Home credits={credits} />);
    await arrive();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    for (let i = 0; i < 4; i++) next();
    expect(within(card()).getByText("5 of 8 · Credits")).toBeInTheDocument();
    expect(card().getAttribute("data-tour-card")).toBe("credits");
    expect(within(card()).getByText(tourCopy.steps.credits.title)).toBeInTheDocument();
    const rows = within(card()).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual(["OvervieweachFixture cost", "Fixture upgradefixture shortFixture cost two"]);
    // The card ends at its rows: no foot under them (Hugh's walkthrough, 2026-11-29).
    expect(within(card()).queryByText(/Where they work/)).toBeNull();
    next();
    expect(within(card()).getByText("6 of 8 · Rules")).toBeInTheDocument();
    next();
    expect(within(card()).getByText("7 of 8 · Your look")).toBeInTheDocument();
  });

  it("without rows it keeps the shipped seven, with no foot line (discovery r4)", async () => {
    render(<Home />);
    await arrive();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    expect(card()).not.toHaveTextContent(/stops|about a minute/);
    expect(screen.queryByText(tourCopy.steps.credits.title)).toBeNull();
  });

  it("walks seven steps, Back and Next, and Finish ends it", async () => {
    render(<Home />);
    await arrive();
    const kickers = [];
    for (let i = 0; i < 7; i++) {
      kickers.push(within(card()).getByText(/^\d of 7 · [^.]+$/).textContent);
      if (i < 6) next();
    }
    expect(kickers).toEqual(["1 of 7 · Collection", "2 of 7 · Commanders", "3 of 7 · Decks", "4 of 7 · Buying", "5 of 7 · Rules", "6 of 7 · Your look", "7 of 7 · What’s new"]);
    fireEvent.click(within(card()).getByRole("button", { name: "Back" }));
    expect(within(card()).getAllByText("6 of 7 · Your look")).toHaveLength(1);
    next();
    expect(within(card()).getByRole("button", { name: "Finish" })).toBeInTheDocument();
    next();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it("starts focus on Next and has no Back on step 1", async () => {
    render(<Home />);
    await arrive();
    expect(within(card()).getByRole("button", { name: "Next" })).toHaveFocus();
    expect(within(card()).queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("ends on Escape", async () => {
    render(<Home />);
    await arrive();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("names Precons I own on step 1 only with the precons line on", async () => {
    const { unmount } = render(<Home />);
    await arrive();
    expect(card()).toHaveTextContent("No file? Precons I own adds every card");
    unmount();
    sessionStorage.clear();
    render(<Home precons={false} />);
    await arrive();
    expect(card()).not.toHaveTextContent(collectionEditCopy.ways.precons);
  });

  it("draws the shipped theme picker on step 6", async () => {
    render(<Home />);
    await arrive();
    for (let i = 0; i < 5; i++) next();
    expect(within(card()).getByRole("radiogroup")).toBeInTheDocument();
    expect(within(card()).getAllByRole("radio")).toHaveLength(10);
    expect(within(card()).getByRole("status")).toHaveTextContent(/applied\.$/);
  });

  it("lights the banner on step 7, and without one stands the card centred and drops the line's sentence (R3 gap 6)", async () => {
    const { unmount } = render(<Home />);
    await arrive();
    for (let i = 0; i < 6; i++) next();
    expect(card()).toHaveTextContent(tourCopy.steps.whatsNew.body);
    expect(document.querySelector("[data-tour-ring]")).not.toBeNull();
    unmount();
    sessionStorage.clear();
    render(<Home banner={false} />);
    await arrive();
    for (let i = 0; i < 6; i++) next();
    expect(card()).not.toHaveTextContent(tourCopy.steps.whatsNew.body);
    expect(card()).toHaveTextContent(tourCopy.steps.whatsNew.notePress);
    expect(document.querySelector("[data-tour-ring]")).toBeNull();
  });

  it("ends and opens the creator's note from step 6", async () => {
    render(<Home />);
    await arrive();
    for (let i = 0; i < 6; i++) next();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.steps.whatsNew.notePress }));
    const note = screen.getByRole("dialog");
    expect(note).toHaveAccessibleName(creatorNoteCopy.title);
    expect(document.querySelector("[data-tour-card]")).toBeNull();
  });

  it("never runs again in this tab once spent, when Back restores a Home whose payload still says it is due", async () => {
    const first = render(<Home />);
    await arrive();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    first.unmount();
    render(<Home />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalledTimes(2);
  });

  it("opens only for the tab whose claim stamps the tour, never for one whose claim comes back empty", async () => {
    spend.mockResolvedValueOnce({ claimed: false });
    render(<Home />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByTestId("app").closest("[inert]")).toBeNull();
    // The visit is taken a microtask after opening, under the visit lock: flush it before saying it was not.
    await act(async () => {});
    expect(takeVisit).not.toHaveBeenCalled();
  });

  it("holds the claimed tour while a sheet opened during the claim is up, then opens it without asking again", async () => {
    let answer!: (r: { claimed: boolean }) => void;
    spend.mockImplementationOnce(() => new Promise((r) => (answer = r)));
    const { rerender } = render(<Home />);
    await arrive();
    rerender(<Home sheet />);
    await act(async () => answer({ claimed: true }));
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    rerender(<Home sheet={false} />);
    await act(async () => {
      vi.advanceTimersByTime(10);
    });
    expect(card()).toBeInTheDocument();
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it("still runs for another account signed in in the same tab", async () => {
    const first = render(<Home />);
    await arrive();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    first.unmount();
    account = "user_b";
    render(<Home />);
    await arrive();
    expect(card()).toBeInTheDocument();
  });

  it("runs again in that same tab when asked for (`?tour=1`, R3·2): the spent mark holds off only the unasked remount", async () => {
    const first = render(<Home />);
    await arrive();
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    first.unmount();
    render(
      <TargetsProvider>
        <Lit id="tour:step-one" label="Upload" />
        <FirstRunTour precons credits={null} again />
      </TargetsProvider>,
    );
    await arrive();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("FirstRunTour asked for again, with the stamp already set (R3·2 over the claim)", () => {
  it("opens without waiting on the claim, which only a null stamp wins, and still spends through the same action", async () => {
    spend.mockResolvedValueOnce({ claimed: false });
    render(
      <TargetsProvider>
        <Lit id="tour:step-one" label="Upload" />
        <FirstRunTour precons credits={null} again />
      </TargetsProvider>,
    );
    await arrive();
    expect(card()).toBeInTheDocument();
    expect(spend).toHaveBeenCalledTimes(1);
  });
});

describe("FirstRunTour asked for again does not wait out the arrival hush (walkthrough 3.13b)", () => {
  it("opens as soon as the page is clear, with no ARRIVE_MS wait", async () => {
    render(
      <TargetsProvider>
        <Lit id="tour:step-one" label="Upload" />
        <FirstRunTour precons credits={null} again />
      </TargetsProvider>,
    );
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(card()).toBeInTheDocument();
  });
});

/** A dashboard Home (R3·2): the shell's slots, its lock handed down, and the tour asked for again. */
function Dashboard({ locked, collection = true }: { locked: boolean; collection?: boolean }) {
  return (
    <TargetsProvider navLocked={locked}>
      <div data-testid="app">
        <Lit id="tour:step-one" label="Upload" />
        {collection && <Lit id="tour:collection" label="Collection" />}
        <Lit id="tour:commanders" label="Commanders" />
        <Lit id="tour:decks" label="Decks" />
        <Lit id="tour:rules" label="Rules" />
        <Lit id="tour:account" label="Account" />
        <Lit id="tour:banner" label="About" />
      </div>
      <FirstRunTour precons credits={null} mode="dashboard" again />
    </TargetsProvider>
  );
}

describe("FirstRunTour taken again on a dashboard (R3·2)", () => {
  it("lights the Collection slot on step 1, not step 1's card, and drops the precon line", async () => {
    const { unmount } = render(<Dashboard locked={false} />);
    await arrive();
    expect(card()).toHaveAccessibleDescription(/Pointing at Collection\.$/);
    expect(card()).not.toHaveTextContent(collectionEditCopy.ways.precons);
    expect(document.querySelector("[data-tour-ring]")).not.toBeNull();
    unmount();
    // Step 1's card is registered but the slot is not: nothing is lit, so the tour did not fall back to the card.
    render(<Dashboard locked={false} collection={false} />);
    await arrive();
    expect(document.querySelector("[data-tour-ring]")).toBeNull();
  });

  it("takes the replay's bodies with the shell's nav unlocked, and the pictures carry no caption", async () => {
    render(<Dashboard locked={false} />);
    await arrive();
    expect(card()).toHaveTextContent(tourCopy.steps.collection.replayBody);
    next();
    expect(card()).toHaveTextContent(tourCopy.steps.commanders.replayBody);
    expect(card()).not.toHaveTextContent("Unlocked once you import your collection.");
    expect(within(card()).getByRole("img", { name: tourCopy.steps.commanders.pictureAlt })).toBeInTheDocument();
    next();
    expect(within(card()).getByRole("img", { name: tourCopy.steps.decks.pictureAlt })).toBeInTheDocument();
    next();
    expect(within(card()).getByRole("img", { name: tourCopy.steps.buying.pictureAlt })).toBeInTheDocument();
    expect(card()).not.toHaveTextContent("Shopping, inside every deck");
  });

  it("keeps the lock sentence while the shell's nav is locked (decks, no cards)", async () => {
    render(<Dashboard locked />);
    await arrive();
    expect(card()).toHaveTextContent(tourCopy.steps.collection.body);
    next();
    expect(card()).toHaveTextContent(tourCopy.steps.commanders.body);
    expect(card()).toHaveTextContent("Unlocked once you import your collection.");
    next();
    expect(card()).toHaveTextContent(tourCopy.steps.decks.body);
  });

  it("is the same seven stops, spent through the same action (which writes only while the stamp is null)", async () => {
    render(<Dashboard locked={false} />);
    await arrive();
    expect(spend).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 6; i++) next();
    expect(within(card()).getByText("7 of 7 · What’s new")).toBeInTheDocument();
    expect(document.querySelector("[data-tour-ring]")).not.toBeNull();
  });
});

describe("FirstRunTour's Install stop (install onboarding)", () => {
  it("comes last when the header's slot draws, lights it, and marks the fallback row seen", async () => {
    render(<Home install="safari" />);
    await arrive();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    for (let i = 0; i < 7; i++) next();
    expect(within(card()).getByText("8 of 8 · Install")).toBeInTheDocument();
    expect(within(card()).getByText(tourCopy.steps.install.title)).toBeInTheDocument();
    expect(within(card()).getByText(tourCopy.steps.install.body)).toBeInTheDocument();
    expect(within(card()).queryByText(/up top now/)).toBeNull();
    expect(within(card()).getByText("Pointing at the Install button.")).toBeInTheDocument();
    expect(localStorage.getItem(INSTALL_ROW_KEY)).toBe("seen");
    // Finish only closes the tour: the slot keeps its own press.
    next();
    expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(10);
    });
    expect(installPress).not.toHaveBeenCalled();
  });

  it("counts nine with the Credits stop too, and ends on the Install body", async () => {
    const credits: TourCredits = [{ id: "overview", name: "Overview", short: "each", cost: "Fixture cost" }];
    render(<Home credits={credits} install="android" />);
    await arrive();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    for (let i = 0; i < 8; i++) next();
    expect(within(card()).getByText("9 of 9 · Install")).toBeInTheDocument();
    expect(within(card()).getByText(tourCopy.steps.install.body)).toBeInTheDocument();
  });

  it("lets the lit button be pressed from inside the card: the tour ends, then the slot's own press runs", async () => {
    render(<Home install="chrome" />);
    await arrive();
    for (let i = 0; i < 7; i++) next();
    const press = within(card()).getByRole("button", { name: pwaInstallCopy.slotAria });
    fireEvent.click(press);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(installPress).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(installPress).toHaveBeenCalledTimes(1);
  });

  it("holds the checklist's install row while it waits and runs, and lets it go when it ends", async () => {
    const { installState } = await import("../pwa/install-ask");
    render(<Home install="safari" />);
    expect(installState().tour).toBe(true);
    await arrive();
    expect(installState().tour).toBe(true);
    fireEvent.click(within(card()).getByRole("button", { name: tourCopy.skip }));
    expect(installState().tour).toBe(false);
    expect(localStorage.getItem(INSTALL_ROW_KEY)).toBeNull();
  });

  it("keeps the card docked when the slot goes mid-stop, and drops only the ring and the pass-through", async () => {
    const { rerender } = render(<Home install="safari" />);
    await arrive();
    for (let i = 0; i < 7; i++) next();
    expect(within(card()).getByRole("button", { name: pwaInstallCopy.slotAria })).toBeInTheDocument();
    rerender(<Home />);
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(within(card()).getByText("8 of 8 · Install")).toBeInTheDocument();
    // Not the centred What's new fallback: the lit sentence and the body stay.
    expect(within(card()).getByText("Pointing at the Install button.")).toBeInTheDocument();
    expect(within(card()).getByText(tourCopy.steps.install.body)).toBeInTheDocument();
    expect(within(card()).queryByRole("button", { name: pwaInstallCopy.slotAria })).toBeNull();
    expect(document.querySelector("[data-tour-ring]")).toBeNull();
  });

  it("lets the slot's ✕ be pressed mid-stop: the slot's own dismiss runs, focus lands on Finish, and Finish ends the tour", async () => {
    render(<Home install="safari" />);
    await arrive();
    for (let i = 0; i < 7; i++) next();
    fireEvent.click(within(card()).getByRole("button", { name: pwaInstallCopy.dismissAria }));
    expect(installDismiss).toHaveBeenCalledTimes(1);
    expect(installPress).not.toHaveBeenCalled();
    expect(within(card()).getByText("8 of 8 · Install")).toBeInTheDocument();
    expect(document.activeElement).toBe(within(card()).getByRole("button", { name: "Finish" }));
    // The slot is gone: both pass-throughs and the ring drop, the card stays docked.
    await act(async () => {
      vi.advanceTimersByTime(20);
    });
    expect(document.querySelector("[data-tour-install-dismiss]")).toBeNull();
    expect(document.querySelector("[data-tour-install-press]")).toBeNull();
    expect(document.querySelector("[data-tour-ring]")).toBeNull();
    expect(within(card()).getByText("8 of 8 · Install")).toBeInTheDocument();
    next();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("has no Install stop when the slot is not drawn as the run opens, even with its ask offered (the desktop header)", async () => {
    render(<Home install="safari" installHidden />);
    await arrive();
    for (let i = 0; i < 6; i++) next();
    expect(within(card()).getByText("7 of 7 · What’s new")).toBeInTheDocument();
    expect(localStorage.getItem(INSTALL_ROW_KEY)).toBeNull();
  });
});
