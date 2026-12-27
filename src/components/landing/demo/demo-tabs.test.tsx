import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { landingCopy } from "../../../lib/copy/landing";
import { DemoTabs } from "./demo-tabs";

const t = landingCopy.demo.tabs;

describe("DemoTabs cost chips", () => {
  it("labels each tab with its own cost, the free and the credit ones apart", () => {
    render(
      <DemoTabs tabs={[{ id: "cuts", label: t.cuts, cost: t.cost.cuts }, { id: "topOff", label: t.topOff, cost: t.cost.topOff }]} value="cuts" onChange={() => {}} label={t.aria}>
        <p>panel</p>
      </DemoTabs>,
    );
    expect(within(screen.getByTestId("demo-tab-cuts")).getByText(landingCopy.demo.tabs.cost.cuts.label)).toBeInTheDocument();
    expect(within(screen.getByTestId("demo-tab-topOff")).getByText("Free")).toBeInTheDocument();
  });

  it("keeps Get it to 99 free of chips above the heading (its tabs carry their own), and each other step says its own cost", () => {
    const steps = landingCopy.demo.steps;
    expect(steps.find((s) => s.id === "get-to-99")!.tags).toEqual([]);
    expect(steps.find((s) => s.id === "which")!.tags.map((t) => t.kind)).toEqual(["credit"]);
    expect(steps.find((s) => s.id === "buy")!.tags.map((t) => t.kind)).toEqual(["free"]);
    const analysis = steps.find((s) => s.id === "analysis")!.tags;
    expect(analysis).toHaveLength(1);
    expect(analysis[0].kind).toBe("credit");
  });
});
