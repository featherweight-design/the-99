import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { rulesCopy } from "../../lib/copy/rules";
import { KEYWORDS } from "../../lib/rules/keywords";
import { RulesPage } from "./rules-page";

const copy = rulesCopy.page;
const search = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: copy.search }), { target: { value } });

describe("RulesPage", () => {
  beforeEach(() => window.history.replaceState(null, "", "/rules"));

  it("opens on every keyword, and narrows as you type", () => {
    const { container } = render(<RulesPage changes={<p>changes</p>} />);
    expect(container.querySelectorAll("dt")).toHaveLength(KEYWORDS.length);
    search("trample");
    expect([...container.querySelectorAll("dt")].map((e) => e.textContent)).toEqual(["Trample"]);
    search("zzz");
    expect(screen.getByText(copy.none.title)).toBeTruthy();
    expect(screen.getByText(copy.none.body("zzz"))).toBeTruthy();
  });

  it("opens the changes from their address, and keeps the address with the tab", () => {
    render(<RulesPage start="changes" changes={<p>changes</p>} />);
    expect(screen.getByText("changes")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: copy.tabs.keywords }));
    expect(window.location.search).toBe("");
    fireEvent.click(screen.getByRole("tab", { name: copy.tabs.changes }));
    expect(window.location.search).toBe("?tab=changes");
  });

  it("has the stack's tab only while its switch is on, at its own address", () => {
    const { rerender } = render(<RulesPage changes={<p>changes</p>} />);
    expect(screen.queryByRole("tab", { name: copy.tabs.stack })).toBeNull();
    expect(screen.getByText(copy.line)).toBeTruthy();
    rerender(<RulesPage stack changes={<p>changes</p>} />);
    expect(screen.getByText(copy.lineStack)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: copy.tabs.stack }));
    expect(window.location.search).toBe("?tab=stack");
    expect(screen.getByTestId("example-next")).toBeTruthy();
    expect(screen.getByText(copy.guide.lead).closest("a")!.getAttribute("href")).toBe("/play");
  });

  it("says where AI isn't used only when someone opens the tip, with the way to the AI policy", () => {
    render(<RulesPage changes={<p>changes</p>} />);
    expect(screen.queryByText(copy.ai.lead)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.ai.aria }));
    expect(screen.getByText(copy.ai.lead)).toBeTruthy();
    expect(screen.getByText(copy.ai.link).closest("a")!.getAttribute("href")).toBe("/ai");
  });
});
