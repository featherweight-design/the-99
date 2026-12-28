// The form's page gives way to the results' loading shapes at the press, and comes back whole when the press is refused.
// Its own file: a submit left pending would hold up another suite's transitions.
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { helpMeChooseCopy as copy } from "../../lib/copy/help-me-choose";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ usePathname: () => "/commanders/choose", useSearchParams: () => new URLSearchParams() }));
vi.mock("../../app/decks/new/choose/actions", () => ({ submitChoose: push, hideChooseIntro: vi.fn(async () => ({ ok: true })) }));
vi.mock("../../app/cards/tag-actions", () => ({ searchTagCards: vi.fn(async () => []) }));
vi.mock("../../app/decks/new/choose/form-reach-actions", () => ({ formReachData: vi.fn(async () => ({ cards: [] })) }));

const { ChooseFormPage } = await import("./choose-form-page");
const { IntakeForm } = await import("./intake-form");
const { emptyParams } = await import("../../lib/intake/params");

describe("ChooseFormPage", () => {
  it("draws the results' shapes from the press, and the form with its answers after a refusal", async () => {
    let release!: () => void;
    push.mockImplementationOnce(() => new Promise((r) => { release = () => r({ kind: "refused" }); }));
    window.scrollTo = vi.fn() as never;
    render(<ChooseFormPage><IntakeForm themes={[]} sets={[]} initial={{ ...emptyParams(), words: "scary" }} /></ChooseFormPage>);
    const form = screen.getByTestId("choose-dock").closest("form")!;
    expect(screen.queryByTestId("choose-pressed")).toBeNull();

    await act(async () => { fireEvent.submit(form); });
    const shapes = screen.getByTestId("choose-pressed");
    expect(screen.getByText(copy.results.loadingHead)).toBeTruthy();
    expect(document.activeElement).toBe(shapes);
    expect(form.closest(".hidden")).not.toBeNull();

    await act(async () => { release(); });
    await waitFor(() => expect(screen.queryByTestId("choose-pressed")).toBeNull());
    expect(form.isConnected).toBe(true);
    expect(form.closest(".hidden")).toBeNull();
    expect((screen.getByLabelText(/Describe the deck/) as HTMLTextAreaElement).value).toBe("scary");
    expect(document.activeElement?.getAttribute("type")).toBe("submit");
  });
});
