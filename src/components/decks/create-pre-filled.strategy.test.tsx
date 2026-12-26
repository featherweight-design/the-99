// Guided build v2's hand-off of a strategy New deck carried: whose cards `createDeck` is asked to place is the sheet's answer.
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { renameCopy } from "../../lib/copy/decks-builder";

const h = vi.hoisted(() => ({ createDeck: vi.fn(async (..._a: unknown[]) => {}), answer: {} as Record<string, unknown> }));
vi.mock("../../app/decks/actions", () => ({ createDeck: h.createDeck }));
vi.mock("next/navigation", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/navigation")>()), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./guided/use-commander-read", () => ({ useCommanderRead: () => [undefined, () => {}] }));
vi.mock("./guided/guided-sheet", () => ({ GuidedSheet: ({ onConfirm }: { onConfirm: (p: unknown) => void }) => <button type="button" onClick={() => onConfirm(h.answer)}>Confirm sheet</button> }));

const { CreatePreFilled } = await import("./create-pre-filled");
type Props = Parameters<typeof CreatePreFilled>[0];

const COMMANDER = "0000aaaa-0000-4000-8000-00000000000c";
const ids = ["0000aaaa-0000-4000-8000-0000000000a1", "0000aaaa-0000-4000-8000-0000000000a2"];
const props = {
  oracleId: COMMANDER, name: "Gishath, Sun's Avatar", typeLine: "Legendary Creature", colorIdentity: ["R", "G", "W"], imageUri: null,
  selectedOracleIds: ids, picks: ids.map((oracleId) => ({ oracleId, name: oracleId, imageUri: null, owned: true, availability: null })),
  strategy: { id: "walkers", name: "Walkers", cardIds: ids }, guided: { v2: true, strategies: [], allowance: { used: 0, limit: 5, payments: false } },
} as unknown as Props;

async function placed(answer: Record<string, unknown>) {
  h.createDeck.mockClear();
  h.answer = answer;
  const { unmount } = render(<CreatePreFilled {...props} />);
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(guidedBuildCopy.choice.guided.name) }));
  const name = screen.getByLabelText(renameCopy.fieldAria);
  fireEvent.change(name, { target: { value: "Walkers" } });
  await act(async () => fireEvent.submit(name.closest("form")!));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Confirm sheet" })));
  unmount();
  expect(h.createDeck).toHaveBeenCalledOnce();
  return h.createDeck.mock.calls[0]![2];
}

describe("a carried strategy in Guided build", () => {
  it("leaves its cards to the strategy the sheet sends, so one removed there places none", async () => {
    expect(await placed({ kept: [], strategies: ["walkers"], direction: null })).toBeUndefined();
    expect(await placed({ kept: [], strategies: [], direction: null })).toBeUndefined();
  });

  it("places them as ordinary picks when the sheet couldn't offer it", async () => {
    expect(await placed({ kept: ids, direction: null })).toEqual(ids);
  });
});
