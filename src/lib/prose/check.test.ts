import { describe, expect, it } from "vitest";
import { buildProseCheckPrompt, readProseVerdict } from "./check";

const CARD = { typeLine: "Legendary Creature — Demon", oracleText: "Flying, trample\nWhenever one or more opponents each lose exactly 1 life, put a +1/+1 counter on it." };

describe("buildProseCheckPrompt", () => {
  it("sets the sentence beside the rules text and the supported themes", () => {
    const p = buildProseCheckPrompt("Ob Nixilis, Captive Kingpin", [{ slug: "burn", label: "Burn", count: 441 }, { slug: "cats", label: "Cats", count: 1 }], CARD, "Ob Nixilis decks\npunish draws.");
    expect(p).toContain("lose exactly 1 life");
    expect(p).toContain("Burn (441).");
    expect(p).not.toContain("Cats");
    expect(p).toContain("Sentence:\nOb Nixilis decks punish draws.\n");
  });

  it("fails broken English and overstatement on either basis", () => {
    for (const tags of [[], [{ slug: "burn", label: "Burn", count: 441 }]]) {
      const p = buildProseCheckPrompt("Lady Orca", tags, CARD, "x");
      expect(p).toContain("- It is not correct, finished English");
      expect(p).toContain("- It overstates or softens the card");
    }
  });

  it("fails a claim about decks when there are too few to say", () => {
    expect(buildProseCheckPrompt("Lady Orca", [], CARD, "x")).toContain("- It says what decks do, usually do or tend to do.");
  });
});

describe("readProseVerdict", () => {
  it.each(["PASS", "claim: fine\nPASS", "claim\n**PASS**\n", "PASS."])("reads %j as a pass", (r) => {
    expect(readProseVerdict(r)).toEqual({ ok: true });
  });

  it("carries what was false", () => {
    expect(readProseVerdict("claim: x\nFAIL: it triggers on life loss, not draws.")).toEqual({ ok: false, problem: "it triggers on life loss, not draws." });
  });

  it.each(["", "claim: supported", "PASS\nclaim: but one more thing", "PASSABLE"])("reads %j as no verdict", (r) => {
    expect(readProseVerdict(r)).toBeNull();
  });
});
