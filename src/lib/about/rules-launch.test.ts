import { describe, expect, it } from "vitest";

import { BRACKET_RULES_VERSION } from "../bracket/rules-version";
import { rulesPageCopy } from "../rules-history/entries";
import type { AboutLine } from "./banner-line";
import { rulesLaunch, rulesLaunchClaim, rulesLaunchKey, withRulesLaunch } from "./rules-launch";
import { NEVER_SEEN, type SeenState } from "./visible";

const behind: SeenState = { version: 10, ids: [] };

describe("rulesLaunch", () => {
  it("says nothing at rules version 1, where the log began", () => {
    expect(rulesLaunch(behind, 1)).toBeNull();
  });

  it("tells a returning reader once per rules version, with the diamond mark and the rules page", () => {
    expect(rulesLaunch(behind, 2)).toEqual({
      key: "rules-launch@2", ack: ["rules-launch@2"],
      lead: rulesPageCopy.banner.lead, text: rulesPageCopy.banner.text,
      href: "/about/rules", leavesAbout: false, icon: null,
    });
    expect(rulesLaunch({ ...behind, ids: [rulesLaunchKey(2)] }, 2)).toBeNull();
    expect(rulesLaunch({ ...behind, ids: [rulesLaunchKey(2)] }, 3)?.key).toBe("rules-launch@3");
  });

  it("tells a returning reader at the shipped rules version, with no version passed", () => {
    expect(rulesLaunch(behind)?.key).toBe(rulesLaunchKey(BRACKET_RULES_VERSION));
    expect(BRACKET_RULES_VERSION).toBeGreaterThan(1);
  });

  it("leaves a first-run account alone", () => {
    expect(rulesLaunch(NEVER_SEEN, 2)).toBeNull();
  });
});

describe("withRulesLaunch", () => {
  it("puts the rules line first, ahead of About's launches", () => {
    const about: AboutLine = {
      kind: "launches",
      launches: [{ key: "k", ack: ["k"], lead: "New on Decks:", text: "t", href: "/about/decks", leavesAbout: false, icon: "/decks" }],
      ids: ["k"],
    };
    const line = withRulesLaunch(about, behind, 2);
    expect(line?.kind === "launches" && line.launches.map((l) => l.key)).toEqual(["rules-launch@2", "k"]);
    expect(line?.kind === "launches" && line.ids).toEqual(["rules-launch@2", "k"]);
  });

  it("stands alone when About has nothing to say, and leaves a first-run line as it is", () => {
    expect(withRulesLaunch(null, behind, 2)).toMatchObject({ kind: "launches", ids: ["rules-launch@2"] });
    const first: AboutLine = { kind: "firstRun", ids: [], ack: [] };
    expect(withRulesLaunch(first, NEVER_SEEN, 2)).toBe(first);
    expect(withRulesLaunch(null, behind, 1)).toBeNull();
  });
});

describe("rulesLaunchClaim", () => {
  it("writes the key only when it was claimed and still stands", () => {
    expect(rulesLaunchClaim(["rules-launch@2"], behind, 2)).toEqual(["rules-launch@2"]);
    expect(rulesLaunchClaim(["other"], behind, 2)).toEqual([]);
    expect(rulesLaunchClaim("rules-launch@2", behind, 2)).toEqual([]);
    expect(rulesLaunchClaim(["rules-launch@2"], { ...behind, ids: ["rules-launch@2"] }, 2)).toEqual([]);
  });
});
