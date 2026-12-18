import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Rows } from "./review-parts";
import { deckNoticesCopy } from "../../lib/copy/notices";
import type { PreviewListRow } from "../../lib/collection/upload-preview";

const row = (name: string, over: Partial<PreviewListRow> = {}): PreviewListRow => ({
  oracleId: `o-${name}`, name, setCode: "m10", collectorNumber: "1", finish: "nonfoil", before: 1, after: 2, edited: false, ...over,
});

describe("Rows, a card not legal in Commander (banned mark handoff, C1)", () => {
  it("draws the ! after a not-legal card's name, and the row says it", () => {
    render(<Rows heading="Going up · 2" tone="up" list={{ total: 2, rows: [row("Primeval Titan", { notLegal: true }), row("Sol Ring")] }} />);
    expect(screen.getAllByTestId("not-legal-mark")).toHaveLength(1);
    const items = screen.getAllByRole("listitem");
    expect(items[0].textContent).toContain(deckNoticesCopy.card.spoken);
    expect(items[1].textContent).not.toContain(deckNoticesCopy.card.spoken);
  });
});
