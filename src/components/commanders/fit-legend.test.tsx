// FitLegend's trigger (commander page R1, K2, K6): the accent underline link at both widths, never a dashed pill.
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { explainedCopy } from "../../lib/copy/commander-explained";
import { FitLegend, type FitLegendSegment } from "./fit-legend";

const SEGMENTS: FitLegendSegment[] = [
  { key: "pool", points: 13, weight: 15 },
  { key: "roles", points: 19, weight: 25 },
  { key: "synergy", points: 37, weight: 60 },
];

describe("FitLegend trigger", () => {
  for (const width of ["desktop", "phone"] as const) {
    it(`draws the underline link and opens the key on ${width}`, () => {
      render(<FitLegend segments={SEGMENTS} score={69} width={width} />);
      const trigger = screen.getByRole("button", { name: explainedCopy.key.openAria });
      expect(trigger.className).toContain("underline");
      expect(trigger.className).not.toContain("dashed");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(trigger);
      const open = screen.getByRole("button", { name: explainedCopy.key.close });
      expect(open).toHaveAttribute("aria-expanded", "true");
      expect(open.className).toContain("underline");
    });
  }
});
