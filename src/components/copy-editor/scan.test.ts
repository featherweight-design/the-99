// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { indexRows } from "../../lib/copy-editor/match";
import { landingCopy } from "../../lib/copy/landing";
import type { EditorRow } from "../../lib/copy-editor/rows";
import { entryAt, mostlyOnTop, onTop, OVERLAY_ATTR, scanPage, type Placed } from "./scan";

const row = (key: string, text: string, readOnly = ""): EditorRow => ({ key, kind: readOnly ? "edit in code" : "text", text, placeholders: [], context: "", readOnly });
const index = indexRows([row("a#title", "Zzyzx gadget heading"), row("a#count", "{n} picks"), row("a#locked", "Fixed words", "edit in code: built by x")]);

afterEach(() => {
  document.body.innerHTML = "";
});

describe("scanPage", () => {
  it("finds a known line, a template across text nodes, and leaves unknown text alone", () => {
    document.body.innerHTML = `<h1>Zzyzx gadget heading</h1><p><span>3</span> picks</p><p>Thrasios, Triton Hero</p>`;
    const found = scanPage(index).map((e) => e.matches[0].row.key);
    expect(found).toEqual(["a#title", "a#count"]);
  });

  it("gives a bold lead and its body their own rows, beside the whole line's template row (the smaller outline wins a press)", () => {
    const { b, rest } = landingCopy.bring.firstTimer.steps[1];
    const steps = indexRows([row("s#b", b), row("s#rest", rest), { ...row("t#add", "Add {h1}"), placeholders: ["h1"] }]);
    document.body.innerHTML = `<li><span><b>${b}</b> ${rest}</span></li>`;
    expect(scanPage(steps).map((e) => e.matches[0].row.key)).toEqual(["s#b", "s#rest", "t#add"]);
  });

  it("keeps a template row for the whole line beside the rows of its parts", () => {
    const i = indexRows([row("a#card", "card"), { ...row("a#add", "Add {name}"), placeholders: ["name"] }]);
    document.body.innerHTML = `<p>Add <b>card</b></p>`;
    expect(scanPage(i).map((e) => e.matches[0].row.key).sort()).toEqual(["a#add", "a#card"]);
  });

  it("finds a paragraph longer than 300 characters that holds a fill-in, in pieces of text side by side", () => {
    const words = "zork plinth frobozz quendor ".repeat(14).trim();
    const i = indexRows([{ ...row("a#long", `{who} ${words}`), placeholders: ["who"] }]);
    document.body.innerHTML = `<p><b>Wren</b> ${words}</p>`;
    expect(scanPage(i).map((e) => e.matches[0].row.key)).toEqual(["a#long"]);
  });

  it("marks a read-only row", () => {
    document.body.innerHTML = `<p>Fixed words</p>`;
    expect(scanPage(index)[0].readOnly).toBe("edit in code: built by x");
  });

  it("never scans the overlay's own nodes, scripts or fields", () => {
    document.body.innerHTML = `<div ${OVERLAY_ATTR}><p>Zzyzx gadget heading</p></div><script>Zzyzx gadget heading</script><textarea>Zzyzx gadget heading</textarea>`;
    expect(scanPage(index)).toEqual([]);
  });
});

describe("scanPage, a field's placeholder", () => {
  it("finds the placeholder of an empty field as its own entry, outlined on the field and showing the placeholder text", () => {
    document.body.innerHTML = `<input type="search" placeholder="Zzyzx gadget heading"><textarea placeholder="{n} picks"></textarea>`;
    const found = scanPage(index);
    expect(found.map((e) => e.matches[0].row.key)).toEqual(["a#title", "a#count"]);
    expect(found[0].visible).toBe("Zzyzx gadget heading");
    expect(found[0].range.startContainer).toBe(document.body);
    expect(found[0].range.endOffset - found[0].range.startOffset).toBe(1);
  });

  it("leaves a placeholder alone when the field holds a value (the page draws the value, not the placeholder), or the placeholder is not copy", () => {
    document.body.innerHTML = `<input placeholder="Zzyzx gadget heading" value="typed"><input placeholder="Search anything else"><input placeholder="">`;
    expect(scanPage(index)).toEqual([]);
  });

  it("never scans a field's own overlay nodes and gives a text entry no override", () => {
    document.body.innerHTML = `<div ${OVERLAY_ATTR}><input placeholder="Zzyzx gadget heading"></div><h1>Zzyzx gadget heading</h1>`;
    const found = scanPage(index);
    expect(found).toHaveLength(1);
    expect(found[0].visible).toBeNull();
  });
});

describe("entryAt", () => {
  const at = (id: number, x: number, y: number, w: number, h: number) => ({ entry: { id } as never, box: { x, y, w, h }, clipped: false }) as Placed;
  it("takes the smallest box that holds the point, so a word inside a paragraph wins", () => {
    const list = [at(1, 0, 0, 400, 200), at(2, 10, 10, 50, 20)];
    expect(entryAt(list, 20, 15)?.entry.id).toBe(2);
    expect(entryAt(list, 300, 150)?.entry.id).toBe(1);
    expect(entryAt(list, 900, 900)).toBeNull();
  });
});

describe("scanPage under a modal", () => {
  const behind = `<main inert><h1>Zzyzx gadget heading</h1></main>`;
  it("leaves out the page a modal holds, and finds the modal's own lines", () => {
    document.body.innerHTML = `${behind}<div role="dialog" aria-modal="true"><p>4 picks</p></div>`;
    expect(scanPage(index).map((e) => e.matches[0].row.key)).toEqual(["a#count"]);
  });

  it("still finds the lines of a figure drawn inert on an open page", () => {
    document.body.innerHTML = behind;
    expect(scanPage(index)).toHaveLength(1);
    document.body.innerHTML = `<figure inert><h1>Zzyzx gadget heading</h1><div role="dialog" aria-modal="true"><p>4 picks</p></div></figure>`;
    expect(scanPage(index)).toHaveLength(2);
  });

  it("keeps an entry's id across scans, whatever is found before it", () => {
    document.body.innerHTML = `<p id="late"></p><h1>Zzyzx gadget heading</h1>`;
    const [first] = scanPage(index);
    document.getElementById("late")!.textContent = "4 picks";
    const again = scanPage(index);
    expect(again).toHaveLength(2);
    expect(again.find((e) => e.host === first.host)!.id).toBe(first.id);
    expect(new Set(again.map((e) => e.id)).size).toBe(2);
  });
});

describe("onTop", () => {
  const stack = (...ids: string[]) => {
    document.elementsFromPoint = () => ids.map((id) => document.getElementById(id)!);
  };
  afterEach(() => {
    Reflect.deleteProperty(document, "elementsFromPoint");
  });
  const setup = () => {
    document.body.innerHTML = `<main id="page"><h1 id="line">Zzyzx gadget heading</h1><a id="link"></a></main><div id="menu" style="background-color: rgb(1, 2, 3)"><span id="item">x</span></div><div id="scrim" style="background-color: rgba(1, 2, 3, 0.2)"></div>`;
    return scanPage(index)[0];
  };
  it("is false for a line under an open menu's filled panel, true once the menu is gone", () => {
    const line = setup();
    stack("item", "menu", "line", "page");
    expect(onTop(line, 0, 0)).toBe(false);
    expect(mostlyOnTop({ entry: line, box: { x: 0, y: 0, w: 50, h: 10 }, clipped: false })).toBe(false);
    stack("line", "page");
    expect(onTop(line, 0, 0)).toBe(true);
  });
  it("sees through a clear or faint element drawn over the line", () => {
    const line = setup();
    stack("link", "scrim", "line", "page");
    expect(onTop(line, 0, 0)).toBe(true);
  });
});
