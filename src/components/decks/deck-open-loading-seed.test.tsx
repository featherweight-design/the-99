import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { OPEN_COOKIE, clearOpenEntry, writeOpenEntry, type OpenFacts } from "../../lib/decks/open-entry";

// Hugh, 2026-12-27: after a release, a deck press drew its loading screen with the commander's art, then the whole screen flashed
// away. The press had become a full page load, and the server's first paint could not read the press's facts.
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/decks/d1",
}));
vi.mock("../shell/nav-stall", () => ({ StallWatch: () => null }));

const { DeckOpenLoading } = await import("./deck-open-loading");
const { OpenSeedProvider } = await import("./deck-open-seed");

const facts: OpenFacts = {
  id: "d1", name: "Scrappy Survivors", commander: "Dogmeat, Ever Loyal", partnerName: null, identity: ["W", "R", "G"],
  artCropUri: "https://cards.scryfall.io/art_crop/dogmeat.jpg", artIdentity: ["W", "R", "G"], status: "Complete", built: 87, partner: false, intent: null,
};
let written: string[] = [];

/** What the browser sends back for the last press, decoded as the server's cookie reader decodes it. */
function sentCookie(): string | null {
  const value = written.at(-1)?.split("; ")[0]!.slice(OPEN_COOKIE.length + 1) ?? "";
  return value ? decodeURIComponent(value) : null;
}

const serverDraws = (raw: string | null, lean?: Parameters<typeof DeckOpenLoading>[0]["lean"]) =>
  renderToString(<OpenSeedProvider raw={raw}><DeckOpenLoading lean={lean} /></OpenSeedProvider>);

beforeEach(() => {
  written = [];
  vi.spyOn(document, "cookie", "set").mockImplementation((c) => { written.push(c); });
});
afterEach(() => {
  vi.restoreAllMocks();
  window.sessionStorage.clear();
});

describe("a deck press that ends in a full page load", () => {
  it("draws the art, the name and the count in the server's first paint", () => {
    writeOpenEntry(facts, null);
    const html = serverDraws(sentCookie());
    expect(html).toContain("dogmeat.jpg");
    expect(html).toContain("Scrappy Survivors");
    expect(html).toContain(">87<");
  });

  it("keeps the cookie to that deck's path, for a minute, and leaves it when the deck lands", () => {
    writeOpenEntry(facts, null);
    expect(written).toHaveLength(1);
    expect(written[0]).toContain("Path=/decks/d1; Max-Age=60; SameSite=Lax");
    clearOpenEntry();
    expect(written).toHaveLength(1);
  });

  it("draws shapes for another deck's cookie, and with none", () => {
    writeOpenEntry({ ...facts, id: "d2" }, null);
    expect(serverDraws(sentCookie())).not.toContain("dogmeat.jpg");
    expect(serverDraws(null)).not.toContain("dogmeat.jpg");
  });

  it("clears the cookie rather than send one a browser refuses", () => {
    writeOpenEntry({ ...facts, intent: "é".repeat(1000) }, null);
    expect(written[0]).toContain(`${OPEN_COOKIE}=; Path=/decks/d1; Max-Age=0`);
  });

  it("takes the page's own read over the press's, and keeps the press's count", () => {
    writeOpenEntry(facts, null);
    const html = serverDraws(sentCookie(), { ...facts, name: "Renamed since" });
    expect(html).toContain("Renamed since");
    expect(html).not.toContain("Scrappy Survivors");
    expect(html).toContain(">87<");
  });

  it("hydrates to the same screen", () => {
    writeOpenEntry(facts, null);
    const raw = sentCookie();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    container.innerHTML = serverDraws(raw);
    document.body.append(container);
    render(<OpenSeedProvider raw={raw}><DeckOpenLoading /></OpenSeedProvider>, { container, hydrate: true });
    expect(errors).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Scrappy Survivors");
    container.remove();
  });
});
