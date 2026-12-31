import { describe, expect, it } from "vitest";

import { pathOf, pendingRouteFor } from "./pending-routes";

describe("pendingRouteFor: the screen each route shows while it loads", () => {
  it("maps each route to the screen its retired loading.tsx drew", () => {
    const key = (href: string) => {
      const r = pendingRouteFor(href);
      return r.kind === "overlay" ? r.key : `kept:${r.screen}`;
    };
    expect(key("/")).toBe("home");
    expect(key("/about")).toBe("about");
    expect(key("/privacy")).toBe("about");
    expect(key("/terms")).toBe("about");
    expect(key("/ai")).toBe("about");
    expect(key("/new/life-tracker")).toBe("about");
    expect(key("/collection")).toBe("collection");
    expect(key("/collection/new-cards?added=7")).toBe("kept:collection");
    expect(key("/collection/replace")).toBe("collection");
    expect(key("/collection/replace/summary/abc")).toBe("collection");
    expect(key("/collection/proxies")).toBe("proxies");
    expect(key("/collection/sets")).toBe("sets");
    expect(key("/collection/sets/mh3")).toBe("setGrid");
    expect(key("/commanders")).toBe("commanders");
    expect(key("/commanders/atraxa")).toBe("commanders");
    expect(key("/card/sol-ring-0b3f2c9e6a41")).toBe("home");
    expect(key("/commander/atraxa-praetors-voice-0b3f2c9e6a41")).toBe("commanders");
    expect(key("/discover")).toBe("discover");
    expect(key("/decks")).toBe("decks");
    expect(key("/decks/import")).toBe("decks");
    // The list keeps its own tile skeleton (kept); an open precon sits outside that route group and keeps the crown.
    expect(key("/decks/precons")).toBe("kept:precons");
    expect(key("/decks/precons?view=rows")).toBe("kept:precons");
    expect(key("/decks/precons/EldraziUnbound_CMM")).toBe("decks");
    expect(key("/decks/new")).toBe("deckNew");
    // Stats loading R1 (L1): only the Stats view of the list takes its own shape; the bare list and the Games view keep the crown.
    expect(pendingRouteFor("/decks?view=stats")).toEqual({ kind: "overlay", key: "decks", shape: "stats" });
    expect(pendingRouteFor("/decks?view=stats&tool=lineup")).toEqual({ kind: "overlay", key: "decks", shape: "stats" });
    expect(pendingRouteFor("/decks")).toEqual({ kind: "overlay", key: "decks" });
    expect(pendingRouteFor("/decks?view=games")).toEqual({ kind: "overlay", key: "decks" });
    // /credits draws its own skeleton (P6), never Home's crown.
    expect(key("/credits")).toBe("kept:credits");
    expect(key("/credits?checkout=done&session_id=cs_1")).toBe("kept:credits");
  });

  it("names the kept routes as kept, with their own screen", () => {
    const id = "6ad8011d-3471-4369-9d68-b264cc027487";
    expect(pendingRouteFor(`/decks/${id}`)).toEqual({ kind: "kept", screen: "decks" });
    expect(pendingRouteFor(`/decks/${id}/changes`)).toEqual({ kind: "kept", screen: "decks" });
    expect(pendingRouteFor(`/decks/${id}/import`)).toEqual({ kind: "kept", screen: "deckUpdate" });
    expect(pendingRouteFor("/decks/new/choose?t=elves")).toEqual({ kind: "kept", screen: "choose" });
    expect(pendingRouteFor("/commanders/choose?t=elves")).toEqual({ kind: "kept", screen: "choose" });
    expect(pendingRouteFor("/commanders/discover?c=g")).toEqual(pendingRouteFor("/discover?c=g"));
    expect(pendingRouteFor("/commanders/discover")).not.toEqual(pendingRouteFor("/commanders"));
  });

  it("gives a deck its own skeleton soon after a press, and keeps every other deck route's boundary", () => {
    const id = "0b49cb44-8ae2-4c19-b558-633344a2f4ed";
    const deck = { kind: "overlay", key: "decks", soon: true, shape: "deck" };
    for (const from of ["/decks", "/", "/decks/other", `/decks/${id}/changes`]) {
      expect(pendingRouteFor(`/decks/${id}`, from)).toEqual(deck);
      expect(pendingRouteFor(`/decks/${id}?tab=games`, from)).toEqual(deck);
    }
    // A guided build's page takes the deck's overlay too, which reads the address and draws the wait (`DeckOpenLoading`).
    expect(pendingRouteFor(`/decks/${id}?guided=building`, "/decks")).toEqual(deck);
    expect(pendingRouteFor(`/decks/${id}?guided=refused`, "/decks")).toEqual(deck);
    expect(pendingRouteFor(`/decks/${id}/changes`, "/decks")).toEqual({ kind: "kept", screen: "decks" });
    expect(pendingRouteFor(`/decks/${id}/import`, "/decks")).toEqual({ kind: "kept", screen: "deckUpdate" });
    expect(pendingRouteFor("/decks/precons", "/decks")).toEqual({ kind: "kept", screen: "precons" });
  });

  it("gives Help me choose the overlay when the press leaves a page outside the Commanders place (#3656)", () => {
    const overlay = { kind: "overlay", key: "deckNew" };
    for (const from of ["/", "/friends", "/decks/new", "/collection", "/commanders/atraxa-praetors-voice-0b3f2c9e6a41"]) {
      expect(pendingRouteFor("/commanders/choose?t=elves", from)).toEqual(overlay);
      expect(pendingRouteFor("/decks/new/choose", from)).toEqual(overlay);
    }
    // Inside the place the form address takes the form screen at press: the boundary commits only when the router can
    // paint it, so the wait for the server's first byte drew nothing before.
    for (const from of ["/commanders", "/commanders/discover?c=g", "/commanders/choose", "/commanders/hidden"]) {
      expect(pendingRouteFor("/commanders/choose", from)).toEqual({ kind: "overlay", key: "deckNew", atPress: true });
      // A results address keeps its own boundary: header and rows, which the overlay cannot draw.
      expect(pendingRouteFor("/commanders/choose?t=elves&v=results", from)).toEqual({ kind: "kept", screen: "choose" });
    }
    // No `from` (a direct load) and every other route are unchanged.
    expect(pendingRouteFor("/commanders/choose")).toEqual({ kind: "kept", screen: "choose" });
    expect(pendingRouteFor("/decks/precons", "/")).toEqual({ kind: "kept", screen: "precons" });
    expect(pendingRouteFor("/commanders", "/")).toEqual({ kind: "overlay", key: "commanders" });
  });

  it("reads the path alone, without its query, hash or trailing slash", () => {
    expect(pathOf("/commanders?a=free#top")).toBe("/commanders");
    expect(pathOf("/decks/")).toBe("/decks");
    expect(pathOf("?v=rows")).toBe("/");
    expect(pendingRouteFor("/discover?s=new")).toEqual({ kind: "overlay", key: "discover" });
  });
});
