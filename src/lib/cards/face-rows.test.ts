import { describe, expect, it } from "vitest";
import { faceRowsOf } from "./face-rows";

describe("faceRowsOf", () => {
  it("splits a two-cost card into its faces", () => {
    expect(faceRowsOf("Find // Finality", "{B/G}{B/G} // {4}{B}{G}")).toEqual([
      { name: "Find", cost: "{B/G}{B/G}" }, { name: "Finality", cost: "{4}{B}{G}" },
    ]);
  });

  it("gives a modal double-faced card a row per face, a land back keeping its row with no cost", () => {
    expect(faceRowsOf("Valki, God of Lies // Tibalt, Cosmic Impostor", "{1}{B} // {5}{B}{R}", "modal_dfc")).toHaveLength(2);
    // The ingest stores a land back's card as the front's cost alone (`joinedFaceCost`).
    expect(faceRowsOf("Shatterskull Smashing // Shatterskull, the Hammer Pass", "{X}{R}{R}", "modal_dfc")).toEqual([
      { name: "Shatterskull Smashing", cost: "{X}{R}{R}" }, { name: "Shatterskull, the Hammer Pass", cost: null },
    ]);
  });

  it("keeps a costless front face's empty half", () => {
    expect(faceRowsOf("Costless Front // Priced Back", " // {3}{R}")).toEqual([
      { name: "Costless Front", cost: null }, { name: "Priced Back", cost: "{3}{R}" },
    ]);
  });

  it("leaves one-cost cards, transform cards and costless cards alone", () => {
    expect(faceRowsOf("Smothering Tithe", "{3}{W}")).toBeNull();
    expect(faceRowsOf("Delver of Secrets // Insectile Aberration", "{U}", "transform")).toBeNull();
    expect(faceRowsOf("Who // What // When // Where // Why", "{2}{W} // {2}{U} // {2}{B} // {2}{R} // {2}{G}", "split")).toBeNull();
    expect(faceRowsOf("Asmoranomardicadaistinaculdacar", "")).toBeNull();
    expect(faceRowsOf("Forest", null)).toBeNull();
  });
});
