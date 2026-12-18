import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoreIndexView } from "./lore-index";
import { loreCopy as copy } from "../../lib/copy/lore";
import { arcById } from "../../lib/lore/arcs";
import { arcView, pieceData, type LoreOutWeek } from "../../lib/lore/view";

const arc = arcById("back-to-strixhaven")!;
const out = new Map<number, LoreOutWeek>([
  [1, { card: "Rootha, Mastering the Moment", art: null, slug: "rootha" }],
  [2, { card: "Killian, Decisive Mentor", art: null, slug: "killian" }],
]);
const piece = pieceData(
  { arcId: arc.id, week: 2, title: "Killian has a lesson plan", hook: "Hook.", writer: "Robin Hale", body: "One.\n\nTwo.", artNote: "", sources: [] },
  null,
  out,
)!;

describe("LoreIndexView", () => {
  it("leads with this week's piece and links it", () => {
    render(<LoreIndexView latest={{ piece, slug: "killian", thisWeek: true }} arcs={[arcView(arc, out)]} />);
    expect(screen.getByText(copy.thisWeek(arc.name, 2, 5))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: copy.readStory })).toHaveAttribute("href", "/lore/killian");
  });

  it("says Latest in an off week", () => {
    render(<LoreIndexView latest={{ piece, slug: "killian", thisWeek: false }} arcs={[arcView(arc, out)]} />);
    expect(screen.getByText(copy.latest(arc.name, 2, 5))).toBeInTheDocument();
  });

  it("links the out weeks on the strip, but not the current one or weeks not out", () => {
    render(<LoreIndexView latest={{ piece, slug: "killian", thisWeek: true }} arcs={[arcView(arc, out)]} />);
    const strip = screen.getByRole("list");
    const links = within(strip).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/lore/rootha"]);
  });

  it("shows the empty line before the first piece is out", () => {
    render(<LoreIndexView latest={null} arcs={[]} />);
    expect(screen.getByText(copy.empty)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: copy.readStory })).toBeNull();
  });
});
