import { describe, expect, it } from "vitest";
import { parseSitemapFile, partsFor, SITEMAP_PAGE, sitemapFile, sitemapIndexXml, sitemapQuery, sitemapXml } from "./sitemap";

describe("the sitemap's parts", () => {
  it("reads back the file names it writes, and refuses anything else", () => {
    for (const part of [{ kind: "cards", page: 1 }, { kind: "commanders", page: 12 }] as const) {
      expect(parseSitemapFile(sitemapFile(part))).toEqual(part);
    }
    for (const file of ["cards-0.xml", "cards-01.xml", "cards.xml", "cards-1", "cards-1.xml.gz", "decks-1.xml", "cards-1000.xml", "cards--1.xml", ""]) {
      expect(parseSitemapFile(file), file).toBeNull();
    }
  });

  it("covers every address and adds no empty part", () => {
    expect(partsFor("cards", 0)).toEqual([]);
    expect(partsFor("cards", SITEMAP_PAGE)).toHaveLength(1);
    expect(partsFor("cards", SITEMAP_PAGE + 1).map((p) => p.page)).toEqual([1, 2]);
  });

  it("pages by oracle id, and lists only commanders with a page of their own", () => {
    const cards = sitemapQuery({ kind: "cards", page: 3 }).toSQL();
    expect(cards.sql).toMatch(/from "cards" order by "cards"\."oracle_id" asc limit \$1 offset \$2$/);
    expect(cards.params).toEqual([SITEMAP_PAGE, SITEMAP_PAGE * 2]);
    const commanders = sitemapQuery({ kind: "commanders", page: 1 });
    expect(commanders.toSQL().sql).toMatch(/inner join "commander_support" on "commander_support"\."commander_oracle_id" = "cards"\."oracle_id"/);
  });
});

describe("the sitemap's XML", () => {
  it("writes full addresses", () => {
    expect(sitemapIndexXml("https://the-99.dev", [{ kind: "commanders", page: 1 }])).toContain("<sitemap><loc>https://the-99.dev/sitemaps/commanders-1.xml</loc></sitemap>");
    expect(sitemapXml("https://the-99.dev", ["/card/sol-ring-6ad8011d3471"])).toContain("<url><loc>https://the-99.dev/card/sol-ring-6ad8011d3471</loc></url>");
  });
});
