import { describe, expect, it } from "vitest";
import { landingCopy } from "../copy/landing";
import { openSignUpCopy } from "../copy/open-sign-up";
import { llmsText } from "./llms";

describe("llmsText and who can join", () => {
  it("says invite-only until sign-up opens, then that anyone can make an account", () => {
    expect(llmsText("https://x.test", false)).toContain(landingCopy.launch.body);
    const open = llmsText("https://x.test", false, true);
    expect(open).toContain(openSignUpCopy.anyone);
    expect(open).not.toMatch(/invite-only/i);
  });
});
