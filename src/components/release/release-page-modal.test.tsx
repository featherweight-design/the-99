import { releaseCopy } from "../../lib/copy/release";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { createContext, useContext, type ReactNode } from "react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
// The real provider's context, reduced to `open`: the page must supply it itself (no provider above it on this route).
const open = vi.hoisted(() => vi.fn());
vi.mock("../cards/card-detail-provider", async () => {
  const Ctx = createContext<{ open: typeof open } | null>(null);
  return (await import("../../test/card-detail-mock")).withSplitHooks({
    CardDetailProvider: ({ children }: { children: ReactNode }) => <Ctx.Provider value={{ open }}>{children}</Ctx.Provider>,
    useCardDetailIfAny: () => useContext(Ctx),
  });
});

import { ReleasePage } from "./release-page";
import type { ReleaseView } from "../../lib/releases/page";

afterEach(cleanup);

const view: ReleaseView = {
  code: "nau", name: "Nauctis", decksName: "Nauctis", theme: "nauctis", iconSvgUri: null, fit: "colours", stage: releaseCopy.stage.outToday, line: "", date: "", edhrecOn: "Feb 19",
  hero: null, decks: [], precons: [], story: { url: "https://x", plane: "Nauctis", arc: null, lead: null, next: null }, yourSet: { owned: 0, of: 1 }, oracleIds: [], prices: [], newestAsOf: null,
  commanders: [{ scryfallId: "s9", oracleId: "o-9", collectorNumber: "9", name: "Nine", imageUriSmall: "9.jpg", colorIdentity: [], rarity: "rare", booster: true, isVariant: false, owned: false, byName: false, foilOnly: false, finishes: [] }],
};

describe("ReleasePage's card modal", () => {
  it("wraps itself in the card modal, so pressing a cell opens its card on its box's cards", () => {
    const { container } = render(<ReleasePage view={view} />);
    fireEvent.click(container.querySelector("[data-release-cell] button")!);
    expect(open).toHaveBeenCalledWith("o-9", [{ oracleId: "o-9", name: "Nine", imageUri: "9.jpg" }]);
  });
});
