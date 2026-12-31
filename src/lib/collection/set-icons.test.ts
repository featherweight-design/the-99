import { describe, expect, it } from "vitest";
import { iconsByCode, setCodesOf } from "./set-icons";

describe("the list's set symbols", () => {
  it("asks for the drawn set and every held one, once each, as the table stores them", () => {
    expect(setCodesOf([
      { primarySetCode: "RVR", setCounts: [["RVR", 1], ["RNA", 2]] },
      { primarySetCode: "TLTC", setCounts: [] },
      { primarySetCode: "", setCounts: [["RNA", 1]] },
    ])).toEqual(["rvr", "rna", "tltc"]);
  });

  it("keys them by the code a card carries and leaves out a set with none", () => {
    expect(iconsByCode([{ code: "rvr", iconSvgUri: "https://icons.example/rvr.svg" }, { code: "xyz", iconSvgUri: null }]))
      .toEqual({ RVR: "https://icons.example/rvr.svg" });
  });
});
