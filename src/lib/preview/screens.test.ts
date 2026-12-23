import { describe, expect, it } from "vitest";
import { DRAWN, GROUPS, isDrawn, linksOf, screenHref, stateOf } from "./screens";
import { previewScreensCopy } from "../copy/preview-screens";

describe("the admin's preview screens", () => {
  it("lists every named screen exactly once", () => {
    const listed = GROUPS.flatMap((g) => [...g.screens]);
    expect([...listed].sort()).toEqual(Object.keys(previewScreensCopy.screens).sort());
    expect(listed.filter(isDrawn).sort()).toEqual(Object.keys(DRAWN).sort());
  });

  it("gives every state its own address", () => {
    const hrefs = GROUPS.flatMap((g) => g.screens.flatMap((s) => linksOf(s).map((l) => l.href)));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("leaves the defaults out of an address, and the sign-up switch off a screen it does not change", () => {
    expect(screenHref("signIn", "email", false)).toBe("/preview/screens/signIn");
    expect(screenHref("signIn", "code", true)).toBe("/preview/screens/signIn?state=code&sign-up=open");
    expect(screenHref("offline", "page", true)).toBe("/preview/screens/offline");
  });

  it("opens on the first state for one it does not have", () => {
    expect(stateOf("signIn", "nope")).toBe("email");
    expect(stateOf("signIn", ["code"])).toBe("email");
    expect(stateOf("signIn", "code")).toBe("code");
  });
});
