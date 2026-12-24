import { describe, expect, it } from "vitest";
import { decodeCsv, readCsvText } from "./decode";

const TEXT = "Name,Quantity\nJötun Grunt,1\n";
const utf8 = (s: string) => new TextEncoder().encode(s);
/** One byte a letter, as Excel's plain CSV writes the accents used here. */
const cp1252 = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
function utf16(s: string, order: "le" | "be"): Uint8Array {
  const out = new Uint8Array((s.length + 1) * 2);
  const view = new DataView(out.buffer);
  [..."\uFEFF" + s].forEach((c, i) => view.setUint16(i * 2, c.charCodeAt(0), order === "le"));
  return out;
}

describe("decodeCsv", () => {
  it.each([
    ["UTF-8", utf8(TEXT)],
    ["Windows-1252", cp1252(TEXT)],
    ["UTF-16 little-endian", utf16(TEXT, "le")],
    ["UTF-16 big-endian", utf16(TEXT, "be")],
  ])("reads %s", (_name, bytes) => {
    expect(decodeCsv(bytes)).toBe(TEXT);
  });

  it("keeps a UTF-8 file's other accents when one letter is damaged", () => {
    const damaged = new Uint8Array([...utf8("Jötun Grunt\nDéjà Vu\n"), 0xf6]);
    expect(decodeCsv(damaged)).toBe("Jötun Grunt\nDéjà Vu\n\uFFFD");
  });
});

describe("readCsvText", () => {
  it("reads a whole file, and only whole lines of one past the limit", async () => {
    expect(await readCsvText(new Blob([utf8(TEXT) as BlobPart]))).toBe(TEXT);
    // The limit falls inside the "ö": the cut line is dropped, so the head still reads as UTF-8.
    expect(await readCsvText(new Blob([utf8(TEXT) as BlobPart]), 16)).toBe("Name,Quantity");
  });

  it("cuts a UTF-16 file between whole letters", async () => {
    expect(await readCsvText(new Blob([utf16(TEXT, "le") as BlobPart]), 41)).toBe("Name,Quantity");
    expect(await readCsvText(new Blob([utf16(TEXT, "be") as BlobPart]), 41)).toBe("Name,Quantity");
  });
});
