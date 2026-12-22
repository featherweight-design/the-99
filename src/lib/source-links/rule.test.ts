import { describe, expect, it } from "vitest";
import { markNeeds, markValue, NAME_MAX, parseLinkName, parseMark, parseSlug, SLUG_MAX, slugChars, SOURCE_DAYS } from "./rule";

const AT = new Date("2027-01-28T12:00:00Z");
const after = (ms: number) => new Date(AT.getTime() + ms);
const DAY = 86_400_000;

describe("a link's ending", () => {
  it("reads one whatever its case, and refuses what a link cannot hold", () => {
    expect(parseSlug(" Reddit-EDH ")).toBe("reddit-edh");
    expect(parseSlug("a".repeat(SLUG_MAX))).not.toBeNull();
    for (const bad of ["", "-a", "a-", "a--b", "a b", "a.b", "a/b", "é", "a".repeat(SLUG_MAX + 1), 7, null]) expect(parseSlug(bad)).toBeNull();
  });

  it("keeps what is typed typable: spaces become hyphens, the rest is dropped", () => {
    expect(slugChars("Reddit  EDH_post!")).toBe("reddit-edh-post");
    expect(slugChars("-a--b-")).toBe("a-b-");
    expect(slugChars("a".repeat(99))).toHaveLength(SLUG_MAX);
  });
});

it("a link's name is trimmed, never empty, and bounded", () => {
  expect(parseLinkName("  Reddit   post ")).toBe("Reddit post");
  for (const bad of ["  ", "n".repeat(NAME_MAX + 1), undefined]) expect(parseLinkName(bad)).toBeNull();
});

describe("the cookie", () => {
  it("reads back what it wrote, counted or not", () => {
    for (const counted of [true, false]) {
      const mark = { slug: "reddit-edh", at: AT, counted };
      expect(parseMark(markValue(mark), after(1000))).toEqual(mark);
    }
  });

  it("is over after its 30 days, and nothing for a value this app did not write", () => {
    const value = markValue({ slug: "reddit", at: AT, counted: true });
    expect(parseMark(value, after(SOURCE_DAYS * DAY))).not.toBeNull();
    expect(parseMark(value, after(SOURCE_DAYS * DAY + 1))).toBeNull();
    expect(parseMark(value, after(-2 * 60_000))).toBeNull();
    for (const bad of [undefined, "", "reddit", "-x.1800000000", "reddit.1800000000.old", "reddit.12"]) expect(parseMark(bad, AT)).toBeNull();
  });

  it("asks the server for a visit once signed out, and for the account whenever signed in", () => {
    expect(markNeeds("a=1; came_from=reddit.1800000000.new", false)).toBe(true);
    expect(markNeeds("came_from=reddit.1800000000; a=1", false)).toBe(false);
    expect(markNeeds("came_from=reddit.1800000000", true)).toBe(true);
    for (const signedIn of [true, false]) expect(markNeeds("not_came_from=reddit.1800000000.new", signedIn)).toBe(false);
  });
});
