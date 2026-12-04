import { describe, expect, it } from "vitest";
import { signInCopy } from "../copy/join";
import { MAX_PASSWORD, holdsEmail } from "./password";

describe("holdsEmail", () => {
  it("is the whole address, any case", () => {
    expect(holdsEmail("My-SAM@Example.com-9", "sam@example.com")).toBe(true);
  });

  it("is the address's name at 4 or more characters, any case, and no shorter", () => {
    expect(holdsEmail("Colin-loves-9", "colin@example.com")).toBe(true);
    expect(holdsEmail("sam-is-here-9", "sam@example.com")).toBe(false);
  });

  it("is false for a password without it, and for no email", () => {
    expect(holdsEmail("correct horse battery staple", "colin@example.com")).toBe(false);
    expect(holdsEmail("colin-9-colin", "")).toBe(false);
  });
});

describe("MAX_PASSWORD", () => {
  it("is the number the too-long line names", () => {
    expect(signInCopy.tooLong).toContain(String(MAX_PASSWORD));
  });
});
