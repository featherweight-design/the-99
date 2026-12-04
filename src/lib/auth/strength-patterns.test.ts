// @vitest-environment node
//
// The third guide's own checks, against zxcvbn's date and recent-year rules (which they mirror) and the common-password rule.
import { describe, expect, it } from "vitest";
import { hasDate, hasPlayerWord, hasRecentYear, isMostlyCommonPassword } from "./strength-patterns";

describe("hasRecentYear", () => {
  it.each([["x1994"], ["2001!"], ["ab2099"]])("finds %s", (pw) => expect(hasRecentYear(pw)).toBe(true));
  it.each([["x1894"], ["2147"], ["Kq#7mzpa"]])("not %s", (pw) => expect(hasRecentYear(pw)).toBe(false));
});

describe("hasDate", () => {
  it.each([["x12/05/1994"], ["4/7/12"], ["a1205b"], ["120594"], ["1994-12-05"], ["4712"]])("finds %s", (pw) => expect(hasDate(pw)).toBe(true));
  it.each([["Kq#7mzpa"], ["#47x"], ["0000"], ["123"], ["99/99/99"]])("not %s", (pw) => expect(hasDate(pw)).toBe(false));
  // 1.5: four digits inside a longer random password are not a date the guide is about.
  it.each([["Kx4729!mRtQw"], ["mJ7$4829vKp"], ["Gh6&2931xYn"], ["random-9473-pass"]])("a bare four-digit run does not hold %s", (pw) => expect(hasDate(pw)).toBe(false));
  // The half-the-password boundary: a bare 4-digit run at exactly half still holds, one digit more of the rest does not.
  it("a bare run holds at exactly half the password and not below it", () => {
    expect(hasDate("ab4712cd")).toBe(true);
    expect(hasDate("ab4712cde")).toBe(false);
  });
  it.each([["Kx120594mRtQw"], ["Kx4/7/12mRtQw"]])("a longer or separated date still holds %s", (pw) => expect(hasDate(pw)).toBe(true));
});

describe("hasPlayerWord", () => {
  it("reads a word of 3 or more characters, ignoring case", () => {
    expect(hasPlayerWord("xxBOBxx", ["bob"])).toBe(true);
    expect(hasPlayerWord("xxALxx", ["al"])).toBe(false);
  });
});

describe("isMostlyCommonPassword", () => {
  const common = new Set(["strawberry", "copper", "abc"]);
  it("holds when one common password makes up half", () => {
    expect(isMostlyCommonPassword("Strawberry!123", common, 10)).toBe(true);
    expect(isMostlyCommonPassword("Str4wb3rry!123", common, 10)).toBe(true);
  });
  it("not for a phrase that contains one, or a short token", () => {
    expect(isMostlyCommonPassword("copper fox casts ninety", common, 10)).toBe(false);
    expect(isMostlyCommonPassword("abcabc", common, 10)).toBe(false);
  });
});
