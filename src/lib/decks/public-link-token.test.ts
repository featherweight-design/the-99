// The public deck link's token: the minted shape, the shape check, and no bias in the mint.
import { describe, expect, it } from "vitest";
import { isPublicToken, mintPublicToken, PUBLIC_TOKEN_ALPHABET, publicDeckPath } from "./public-link-token";

describe("mintPublicToken", () => {
  it("mints 12 URL-safe characters that pass the shape check", () => {
    for (let i = 0; i < 200; i++) expect(isPublicToken(mintPublicToken())).toBe(true);
  });

  it("maps each byte's low 6 bits onto the 64-symbol alphabet, so every symbol is equally likely", () => {
    expect(PUBLIC_TOKEN_ALPHABET).toHaveLength(64);
    expect(new Set(PUBLIC_TOKEN_ALPHABET).size).toBe(64);
    const bytes = Uint8Array.from({ length: 12 }, (_, i) => i * 64 + 5);
    expect(mintPublicToken((b) => (b.set(bytes), b))).toBe(PUBLIC_TOKEN_ALPHABET[5].repeat(12));
  });
});

describe("isPublicToken", () => {
  it("refuses everything but the minted shape", () => {
    for (const bad of [null, undefined, 12, "", "short", "abcdefghijkl/", "abcdefghijk", "abcdefghijklm", "abcdefghij.k", "abcdefghijk%"]) {
      expect(isPublicToken(bad)).toBe(false);
    }
    expect(isPublicToken("Ab3_-Zz09xYq")).toBe(true);
  });
});

it("publicDeckPath", () => {
  expect(publicDeckPath("Ab3_-Zz09xYq")).toBe("/d/Ab3_-Zz09xYq");
});
