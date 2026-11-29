// The Friends tour and its Pods catch-up (walkthroughs plan, PR E): the five stops, Pods dropped where `PodsPane`
// draws nothing, the claim stamping Pods when the run shows it, the pictures empty sections carry, the catch-up on the
// lone card, and the retake from About › Friends. The claim and the retake are the shared `PageTour`'s;
// collection-tour.test.tsx pins the rest of its rules.
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TargetId } from "../../lib/discovery/targets";
import { FRIENDS_TOUR_HREF, friendsTourCopy } from "../../lib/copy/friends-tour";
import { toursCopy } from "../../lib/copy/tours";
import { tourCopy } from "../../lib/copy/discovery";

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

const { FriendsTour } = await import("./friends-tour");
const { TargetsProvider, useTarget } = await import("../discovery/targets-provider");
const { ARRIVE_MS } = await import("../moments/moments-provider");

function Lit({ id, label }: { id: TargetId; label: string }) {
  return (
    <button type="button" ref={useTarget(id)}>
      {label}
    </button>
  );
}

const FILLED = { requests: false, friends: false, pods: false };

/** /friends: the head, Add a friend, the requests box, the list, the Pods pane (absent with no friends and no pods). */
function Friends({
  due = true,
  podsOwed = false,
  podsPane = true,
  empty = FILLED,
}: {
  due?: boolean;
  podsOwed?: boolean;
  podsPane?: boolean;
  empty?: { requests: boolean; friends: boolean; pods: boolean };
}) {
  return (
    <TargetsProvider>
      <Lit id="tour:friends-head" label="head" />
      <Lit id="tour:friends-add" label="add" />
      <Lit id="tour:friends-requests" label="requests" />
      <Lit id="tour:friends-list" label="list" />
      {podsPane && <Lit id="tour:friends-pods" label="pods" />}
      <FriendsTour due={due} podsOwed={podsOwed} empty={empty} />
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
  window.history.replaceState(null, "", "/friends");
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("FriendsTour", () => {
  it("opens once the page settles plus ARRIVE_MS, claims the tour with Pods stamped, and takes the visit", async () => {
    render(<Friends />);
    act(() => vi.advanceTimersByTime(ARRIVE_MS - 50));
    expect(screen.queryByRole("dialog")).toBeNull();
    await arrive();
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.head.title);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("friends", ["pods"]);
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    expect(card()).not.toHaveTextContent(/stops? ·/);
    await act(async () => {});
    expect(takeVisit).toHaveBeenCalledTimes(1);
  });

  it("walks the five stops in page order, the last card ending at its buttons", async () => {
    render(<Friends />);
    await arrive();
    for (const key of ["head", "add", "requests", "friends"] as const) {
      expect(card()).toHaveAccessibleName(friendsTourCopy.steps[key].title);
      next();
    }
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.pods.title);
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
  });

  it("drops Pods where the pane draws nothing: four stops, the list last, and Pods left unstamped (decision 19)", async () => {
    render(<Friends podsPane={false} />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("friends", []);
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    for (let i = 0; i < 3; i++) next();
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.friends.title);
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
  });

  it("lights an empty requests box and list anyway, each card carrying its picture and caption (decision 25)", async () => {
    render(<Friends podsPane={false} empty={{ requests: true, friends: true, pods: true }} />);
    await arrive();
    expect(card().querySelector("img")).toBeNull();
    next();
    next();
    const requests = within(card()).getByRole("img", { name: friendsTourCopy.steps.requests.pictureAlt });
    expect(requests.getAttribute("src")).toMatch(/\/tour-requests\.webp$/);
    expect(within(card()).getByText(friendsTourCopy.steps.requests.picture)).toBeInTheDocument();
    next();
    const friends = within(card()).getByRole("img", { name: friendsTourCopy.steps.friends.pictureAlt });
    expect(friends.getAttribute("src")).toMatch(/\/tour-friends\.webp$/);
    expect(within(card()).getByText(friendsTourCopy.steps.friends.picture)).toBeInTheDocument();
  });

  it("carries no picture for a section with something in it", async () => {
    render(<Friends />);
    await arrive();
    for (let i = 0; i < 4; i++) {
      expect(card().querySelector("img")).toBeNull();
      next();
    }
    expect(card().querySelector("img")).toBeNull();
  });

  it("stays shut once spent with nothing owed, and claims nothing", async () => {
    render(<Friends due={false} />);
    await arrive();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(spend).not.toHaveBeenCalled();
  });

  it("opens on About › Friends' ask whatever the stamp says, and strips the parameter through mirrorUrl", async () => {
    const asked = new URL(FRIENDS_TOUR_HREF, "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<Friends due={false} />);
    const url = mirror.mock.calls[0][0] as URL;
    expect(url.pathname).toBe("/friends");
    expect(url.searchParams.has("tour")).toBe(false);
    await arrive();
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.head.title);
  });
});

describe("the Pods catch-up (CATCH-UP.md)", () => {
  it("plays Pods alone on the lone card once owed, claims its own mark, and carries the pod picture while empty", async () => {
    render(<Friends due={false} podsOwed empty={{ requests: false, friends: false, pods: true }} />);
    await arrive();
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.pods.title);
    expect(spend).toHaveBeenCalledTimes(1);
    expect(spend).toHaveBeenCalledWith("pods", []);
    expect(within(card()).getByText(toursCopy.lone.kicker(friendsTourCopy.steps.pods.place))).toBeInTheDocument();
    expect(within(card()).getByRole("button", { name: tourCopy.skip })).toBeInTheDocument();
    // The lone card carries no foot line, and its ✕ is named Close to skip like every card (discovery r4).
    expect(within(card()).queryByText(tourCopy.skip)).toBeNull();
    expect(card()).not.toHaveTextContent(/See this tour again|stops? ·/);
    const pod = within(card()).getByRole("img", { name: friendsTourCopy.steps.pods.pictureAlt });
    expect(pod.getAttribute("src")).toMatch(/\/tour-pods\.webp$/);
    expect(within(card()).getByText(friendsTourCopy.steps.pods.picture)).toBeInTheDocument();
  });

  it("stays shut when another tab already took it", async () => {
    spend.mockImplementation(() => Promise.resolve({ claimed: false }));
    render(<Friends due={false} podsOwed />);
    await arrive();
    expect(spend).toHaveBeenCalledWith("pods", []);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gives way to a retake from About: the tour plays Pods and stamps it, and the catch-up never claims", async () => {
    const asked = new URL(FRIENDS_TOUR_HREF, "http://localhost");
    nav.query = asked.search.slice(1);
    window.history.replaceState(null, "", `${asked.pathname}${asked.search}`);
    render(<Friends due={false} podsOwed />);
    await arrive();
    expect(card()).toHaveAccessibleName(friendsTourCopy.steps.head.title);
    expect(spend).toHaveBeenCalledWith("friends", ["pods"]);
    expect(spend).not.toHaveBeenCalledWith("pods", expect.anything());
  });
});
