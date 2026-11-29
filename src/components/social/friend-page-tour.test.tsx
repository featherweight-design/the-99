// A friend's page tour and its Decks and Spares catch-ups (walkthroughs plan, PR F): the three stops on the friend
// strip, Decks and Spares dropped at 0, the claim stamping the catch-ups the run shows, the lone card a friend sharing
// only a wishlist gets, each catch-up alone on the lone card, the retake from About › Friends, and the friend's name
// drawn marked. The claim and the retake are the shared `PageTour`'s; collection-tour.test.tsx pins the rest of its rules.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import { friendPageTourCopy, friendPageTourHref } from "../../lib/copy/friend-page-tour";
import { toursCopy } from "../../lib/copy/tours";
import { tourCopy } from "../../lib/copy/discovery";
import { named } from "../../lib/person-name/mint";
import { NO_CAPTURE } from "../../lib/person-name";

const nav = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(nav.query) }));
const mirror = vi.hoisted(() => vi.fn());
vi.mock("../../lib/url/mirror", () => ({ mirrorUrl: mirror }));
const spend = vi.hoisted(() =>
  vi.fn((_tour: string, _stops?: readonly string[]): Promise<{ claimed: boolean }> => Promise.resolve({ claimed: true })),
);
vi.mock("../../app/page-tour-actions", () => ({
  spendPageTourAction: (tour: string, stops?: readonly string[]) => spend(tour, stops),
}));
// A fresh account per test: the tour keeps a spend in module memory for the tab's life, beside sessionStorage.
const auth = vi.hoisted(() => ({ n: 0 }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ userId: `user_${auth.n}` }) }));
vi.mock("../../lib/ui/reveal", () => ({ reveal: vi.fn(), noteAppScroll: vi.fn() }));
const takeVisit = vi.hoisted(() => vi.fn());
vi.mock("../../lib/moments/visit", async (orig) => ({ ...(await orig<object>()), takeVisit: () => takeVisit() }));

const { FriendPageTour, friendPageTourStops } = await import("./friend-page-tour");
const { TargetsProvider, useTarget } = await import("../discovery/targets-provider");
const { ARRIVE_MS } = await import("../moments/moments-provider");

const PUBLIC_ID = "3a4b5c6d-aaaa-4bbb-8ccc-111122223333";
const COLIN = named("Colin");
// The titles as the reader reads them, Colin's name drawn in.
const TITLE = { decks: "Colin’s decks", wishlist: "What Colin is after", spares: "What Colin can spare" } as const;

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

type Has = { decks: boolean; spares: boolean; wishlistEmpty: boolean };
const ALL: Has = { decks: true, spares: true, wishlistEmpty: false };

/** The friend strip: all three tabs always drawn (the strip draws Decks and Spares at 0). */
function FriendPage({
  due = true,
  has = ALL,
  catchUp = null,
}: {
  due?: boolean;
  has?: Has;
  catchUp?: "friendDecks" | "friendSpares" | null;
}) {
  return (
    <TargetsProvider>
      <Lit id="tour:friend-decks" label="Decks" />
      <Lit id="tour:friend-wishlist" label="Wishlist" />
      <Lit id="tour:friend-spares" label="Spares" />
      <FriendPageTour due={due} name={COLIN} has={has} catchUp={catchUp} />
    </TargetsProvider>
  );
}

// The wait, then the claim's answer: a claim that lands re-arms the wait at zero, and one more tick opens it.
const arrive = async () => {
  await act(async () => {
    vi.advanceTimersByTime(ARRIVE_MS + 10);
  });
  await act(async () => {
    vi.advanceTimersByTime(1);
  });
};
const card = () => screen.getByRole("dialog");
const next = () => fireEvent.click(within(card()).getByRole("button", { name: /^Next$/ }));

beforeEach(() => {
  auth.n += 1;
  nav.query = "";
  mirror.mockClear();
  spend.mockClear();
  spend.mockImplementation(() => Promise.resolve({ claimed: true }));
  takeVisit.mockClear();
  sessionStorage.clear();
  window.history.replaceState(null, "", `/friends/${PUBLIC_ID}`);
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("friendPageTourStops", () => {
  it("is Decks, Wishlist and Spares in strip order, each a slot lit under its tab, Decks and Spares stamping their catch-ups", () => {
    expect(friendPageTourStops(ALL)).toEqual([
      { key: "decks", target: "tour:friend-decks", kind: "slot", place: "under", stamps: "friendDecks" },
      { key: "wishlist", target: "tour:friend-wishlist", kind: "slot", place: "under", picture: undefined },
      { key: "spares", target: "tour:friend-spares", kind: "slot", place: "under", stamps: "friendSpares" },
    ]);
  });

  it("leaves out Decks and Spares at 0, never Wishlist (decisions 19 and 20)", () => {
    expect(friendPageTourStops({ decks: false, spares: true, wishlistEmpty: false }).map((s) => s.key)).toEqual(["wishlist", "spares"]);
    expect(friendPageTourStops({ decks: true, spares: false, wishlistEmpty: false }).map((s) => s.key)).toEqual(["decks", "wishlist"]);
    expect(friendPageTourStops({ decks: false, spares: false, wishlistEmpty: true }).map((s) => s.key)).toEqual(["wishlist"]);
  });

  it("gives an empty wishlist its picture, and a filled one none (decision 25)", () => {
    const wishlist = (wishlistEmpty: boolean) => friendPageTourStops({ ...ALL, wishlistEmpty }).find((s) => s.key === "wishlist");
    expect(wishlist(true)?.picture).toBe("tour-wishlist");
    expect(wishlist(false)?.picture).toBeUndefined();
  });
});

describe("FriendPageTour", () => {
  it("opens once the page settles plus ARRIVE_MS, claims the tour with both catch-ups stamped, and takes the visit", async () => {
    render(<FriendPage />);
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.decks);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("friendPage", ["friendDecks", "friendSpares"]);
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("walks the three stops in strip order", async () => {
    render(<FriendPage />);
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.decks);
    next();
    expect(card()).toHaveAccessibleName(TITLE.wishlist);
    next();
    expect(card()).toHaveAccessibleName(TITLE.spares);
  });

  it("draws the friend's name marked for PostHog, in the title and the body (decision 9)", async () => {
    render(<FriendPage />);
    await arrive();
    const title = within(card()).getByText(TITLE.decks);
    expect(title.closest(`.${NO_CAPTURE}`)).not.toBeNull();
    const body = within(card()).getByText(/^The decks Colin shares/);
    expect(body.closest(`.${NO_CAPTURE}`)).not.toBeNull();
  });

  it("drops Decks with no deck shared: two stops, Wishlist first, Decks left unstamped (decision 19)", async () => {
    render(<FriendPage has={{ decks: false, spares: true, wishlistEmpty: false }} />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("friendPage", ["friendSpares"]);
    expect(card()).toHaveAccessibleName(TITLE.wishlist);
  });

  it("is the lone card for a friend sharing only a wishlist (decision 22)", async () => {
    render(<FriendPage has={{ decks: false, spares: false, wishlistEmpty: false }} />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("friendPage", []);
    expect(card()).toHaveAccessibleName(TITLE.wishlist);
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByRole("button", { name: /^Next$/ })).toBeNull();
  });

  it("draws the empty wishlist's picture with its caption and alt text (decision 25)", async () => {
    render(<FriendPage has={{ decks: false, spares: false, wishlistEmpty: true }} />);
    await arrive();
    const picture = within(card()).getByRole("img", { name: friendPageTourCopy.steps.wishlist.pictureAlt });
    expect(picture.getAttribute("src")).toContain("tour-wishlist");
    expect(within(card()).getByText(friendPageTourCopy.steps.wishlist.picture)).toBeInTheDocument();
  });

  it("draws no picture on a filled wishlist", async () => {
    render(<FriendPage has={{ decks: false, spares: false, wishlistEmpty: false }} />);
    await arrive();
    expect(card().querySelector("img")).toBeNull();
  });

  it("stays shut once spent with nothing owed, and claims nothing", async () => {
    render(<FriendPage due={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });

  it("opens on About › Friends' ask whatever the stamp says, and strips the parameter through mirrorUrl", async () => {
    const asked = new URL(friendPageTourHref(PUBLIC_ID), "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<FriendPage due={false} />);
    const url = mirror.mock.calls[0][0] as URL;
    expect(url.pathname).toBe(`/friends/${PUBLIC_ID}`);
    expect(url.searchParams.has("tour")).toBe(false);
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.decks);
  });
});

describe("the Decks and Spares catch-ups (CATCH-UP.md)", () => {
  it("plays Decks alone on the lone card once owed, and claims its own mark", async () => {
    render(<FriendPage due={false} catchUp="friendDecks" />);
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.decks);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("friendDecks", []);
    expect(within(card()).getByText(toursCopy.lone.kicker(friendPageTourCopy.steps.decks.place))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
  });

  it("plays Spares alone when it is the one owed", async () => {
    render(<FriendPage due={false} catchUp="friendSpares" />);
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.spares);
    expect(spend).toHaveBeenCalledWith("friendSpares", []);
    expect(within(card()).getByText(toursCopy.lone.kicker(friendPageTourCopy.steps.spares.place))).toBeInTheDocument();
  });

  it("stays shut when another tab already took it", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    render(<FriendPage due={false} catchUp="friendDecks" />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("friendDecks", []);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gives way to a retake from About: the tour plays both and stamps them, and the catch-up never claims", async () => {
    // The run reads the live address (`useLiveQuery`), so the ask goes in both, as the retake test above sets it.
    const asked = new URL(friendPageTourHref(PUBLIC_ID), "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<FriendPage due={false} catchUp="friendDecks" />);
    await arrive();
    expect(card()).toHaveAccessibleName(TITLE.decks);
    expect(spend).toHaveBeenCalledWith("friendPage", ["friendDecks", "friendSpares"]);
    expect(spend).not.toHaveBeenCalledWith("friendDecks", expect.anything());
  });
});

describe("a run with no stops (decision 21)", () => {
  it("neither opens nor is spent, though it is due", async () => {
    const { PageTour } = await import("../tour/page-tour");
    render(
      <TargetsProvider>
        <Lit id="tour:friend-wishlist" label="Wishlist" />
        <PageTour tour="friendPage" due ready stops={[]} copy={{ steps: {}, lit: {} }} waitFor="tour:friend-wishlist" />
      </TargetsProvider>,
    );
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });

  it("a catch-up owed for a tab at 0 plays nothing and spends nothing", async () => {
    render(<FriendPage due={false} has={{ ...ALL, decks: false }} catchUp="friendDecks" />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });
});
