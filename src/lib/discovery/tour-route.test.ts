import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { pageTourAt, tourHrefFrom } from "./tour-route";
import type { PageTour } from "./page-tours";

const APP = join(process.cwd(), "src", "app");

/** The component each page tour is mounted as, so a route's file says which tour it draws. */
const MOUNTS: Record<string, PageTour> = {
  CollectionTour: "collection",
  CommandersTour: "commanders",
  DeckTour: "deck",
  FriendsTour: "friends",
  FriendPageTour: "friendPage",
};

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return pages(full);
    return e.name === "page.tsx" ? [full] : [];
  });
}

/** The tour the page or any layout above it mounts, read from the source. */
function mounted(page: string): PageTour | null {
  const files = [page];
  for (let dir = dirname(page); dir.startsWith(APP); dir = dirname(dir)) {
    const layout = join(dir, "layout.tsx");
    if (existsSync(layout)) files.push(layout);
    if (dir === APP) break;
  }
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const [name, tour] of Object.entries(MOUNTS)) {
      if (new RegExp(`<${name}\\b`).test(source)) return tour;
    }
  }
  return null;
}

/** The URL a page answers, with each dynamic segment filled by a sample and route groups dropped. */
function urlOf(page: string): string {
  const segments = relative(APP, dirname(page))
    .split(sep)
    .filter((s) => s !== "" && !/^\(.*\)$/.test(s))
    .map((s) => (/^\[.*\]$/.test(s) ? "sample-id" : s));
  return `/${segments.join("/")}`;
}

describe("pageTourAt", () => {
  it("matches exactly the routes that mount each page tour, and no other", () => {
    const rows = pages(APP).map((page) => ({ url: urlOf(page), tour: mounted(page) }));
    // The walk found the five tours, so an empty or broken walk cannot pass.
    expect(new Set(rows.map((r) => r.tour).filter(Boolean))).toEqual(new Set(Object.values(MOUNTS)));
    for (const row of rows) expect({ url: row.url, tour: pageTourAt(row.url) }).toEqual(row);
  });

  it("ignores a trailing slash", () => {
    expect(pageTourAt("/collection/")).toBe("collection");
  });
});

describe("tourHrefFrom", () => {
  it("asks for the page's own tour on the same route, keeping its other parameters", () => {
    expect(tourHrefFrom("/collection")).toBe("/collection?tour=1");
    expect(tourHrefFrom("/decks/abc", "?view=cards")).toBe("/decks/abc?view=cards&tour=1");
    expect(tourHrefFrom("/friends/p1/spares", "?tour=1")).toBe("/friends/p1/spares?tour=1");
  });

  it("goes to Home's tour from a page without its own", () => {
    expect(tourHrefFrom("/")).toBe("/?tour=1");
    expect(tourHrefFrom("/settings", "?x=1")).toBe("/?tour=1");
    expect(tourHrefFrom("/decks/abc/changes")).toBe("/?tour=1");
  });
});
