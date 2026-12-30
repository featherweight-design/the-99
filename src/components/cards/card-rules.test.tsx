import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { rulesCopy } from "../../lib/copy/rules";
import { CardKeywords, CardRulings } from "./card-rules";

const copy = rulesCopy.card;

describe("CardKeywords", () => {
  it("opens one definition at a time, with its number and the way to all of them", () => {
    render(<CardKeywords keywords={["Flying", "Haste"]} oracleText="Flying, haste" cardName="Fixture" />);
    fireEvent.click(screen.getByRole("button", { name: "Flying" }));
    expect(screen.getByRole("region", { name: "Flying" })).toBeTruthy();
    expect(screen.getByRole("link", { name: copy.all }).getAttribute("href")).toBe("/rules");
    fireEvent.click(screen.getByRole("button", { name: "Haste" }));
    expect(screen.queryByRole("region", { name: "Flying" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Haste" }));
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("names the card a cost is from when this one doesn't print its own", () => {
    render(<CardKeywords keywords={["Ward"]} oracleText="Ward {4}" cardName="Fixture" />);
    fireEvent.click(screen.getByRole("button", { name: "Ward" }));
    expect(screen.getByText(rulesCopy.page.printed("Adrix and Nev, Twincasters"))).toBeTruthy();
  });

  it("draws nothing on a card with no keyword we define", () => {
    const { container } = render(<CardKeywords keywords={["Landfall"]} oracleText="Landfall — Draw." cardName="Fixture" />);
    expect(container.innerHTML).toBe("");
  });
});

describe("CardRulings", () => {
  const rulings = [{ date: "2024-06-07", text: "Newer." }, { date: "2021-03-19", text: "Older." }];

  it("stays closed until pressed, then lists them by day", () => {
    render(<CardRulings name="Fixture // Back" rulings={rulings} />);
    expect(screen.queryByText("Newer.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(copy.rulings) }));
    expect(screen.getAllByRole("listitem").map((e) => e.textContent)).toEqual(["Newer.", "Older."]);
    expect(screen.getByText(copy.rulingsLine(2, "Jun 7, 2024", true))).toBeTruthy();
  });

  it("says when Wizards has published none, and searches Reddit by the front face", () => {
    render(<CardRulings name="Fixture // Back" rulings={[]} />);
    expect(screen.getByText(copy.rulingsNone)).toBeTruthy();
    const href = screen.getByRole("link", { name: new RegExp(copy.reddit) }).getAttribute("href")!;
    expect(new URL(href).searchParams.get("q")).toBe('"Fixture" (subreddit:mtgrules OR subreddit:EDH)');
  });
});
