import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { folderCopy } from "../../lib/copy/folders";
import { stubViewport } from "../../test-utils/stub-viewport";

const { moveDeckAction, createFolderAction, refresh } = vi.hoisted(() => ({
  moveDeckAction: vi.fn(),
  createFolderAction: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("../../app/decks/folder-actions", () => ({ moveDeckAction, createFolderAction }));
vi.mock("../../app/decks/actions", () => ({ deleteDeck: vi.fn(), renameDeck: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

const { useDeckShelfMove } = await import("./deck-shelf-move");
const { DeckCardOverflow } = await import("./deck-card-overflow");

const SHELF = { folders: [{ id: "f1", name: "Cube night" }], folderId: null, folderName: null };

// The deck page's header menu, fed the hook exactly as the spine feeds it.
function Header({ shelf = SHELF }: { shelf?: typeof SHELF }) {
  const { move, dialog, announced } = useDeckShelfMove("d1", shelf);
  return (
    <>
      <DeckCardOverflow deckId="d1" deckName="Atraxa" built={99} placement="header" move={move} />
      {dialog}
      <span role="status">{announced}</span>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: "Actions for Atraxa" });
const openMove = () => {
  fireEvent.click(trigger());
  fireEvent.click(screen.getByRole("button", { name: /^Move Atraxa/ }));
};
const moveRowName = () => {
  fireEvent.click(trigger());
  const name = screen.getByRole("button", { name: /^Move Atraxa/ }).textContent;
  fireEvent.click(trigger());
  return name;
};

// The refusal is taken back on the next task, outside the action.
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

// The header menu as the dropdown (768px and up): jsdom reports every min-width false, so without this it is
// the phone sheet, which `deck-card-overflow.test.tsx` covers.
beforeEach(() => {
  stubViewport(1300);
  moveDeckAction.mockReset();
  createFolderAction.mockReset();
  refresh.mockReset();
});

describe("the deck page's Move", () => {
  it("carries Move and Delete, files the deck on the press, and the row names the new shelf", async () => {
    moveDeckAction.mockResolvedValue(true);
    render(<Header />);
    fireEvent.click(trigger());
    const panel = trigger().parentElement!.querySelector("[id]")!;
    expect(Array.from(panel.querySelectorAll("button")).map((b) => b.textContent)).toEqual(["Move · Unfiled", "Delete"]);
    // Move is the first row here, so it draws no separator above itself.
    expect(screen.getByRole("button", { name: /^Move Atraxa/ }).className).toMatch(/first:border-t-0/);
    fireEvent.click(screen.getByRole("button", { name: /^Move Atraxa/ }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cube night" })));
    expect(moveDeckAction).toHaveBeenCalledWith("d1", "f1");
    expect(screen.getByRole("status").textContent).toBe("Filed under Cube night.");
    expect(moveRowName()).toBe("Move · Cube night");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("takes the shelf back on a refusal, and refreshes only when the write threw", async () => {
    moveDeckAction.mockResolvedValueOnce(false).mockRejectedValueOnce(new Error("x"));
    render(<Header />);
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cube night" })));
    await flush();
    expect(moveRowName()).toBe("Move · Unfiled");
    expect(refresh).not.toHaveBeenCalled();
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cube night" })));
    await flush();
    expect(moveRowName()).toBe("Move · Unfiled");
    expect(screen.getByRole("status").textContent).toBe(folderCopy.move.failed);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("makes a folder from move mode and files the deck into it, through the list's own dialog", async () => {
    moveDeckAction.mockResolvedValue(true);
    createFolderAction.mockResolvedValue({ ok: true, folder: { id: "f2", name: "Pauper" } });
    render(<Header />);
    openMove();
    fireEvent.click(screen.getByRole("button", { name: folderCopy.create.actionFromMove }));
    fireEvent.change(screen.getByRole("textbox", { name: folderCopy.create.placeholder }), { target: { value: "Pauper" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
    expect(createFolderAction).toHaveBeenCalledWith("Pauper");
    expect(moveDeckAction).toHaveBeenCalledWith("d1", "f2");
    await waitFor(() => expect(screen.queryByRole("textbox", { name: folderCopy.create.placeholder })).toBeNull());
    expect(moveRowName()).toBe("Move · Pauper");
  });

  it("never lets an older move's late refusal undo a newer move", async () => {
    let refuseFirst!: (v: boolean) => void;
    moveDeckAction
      .mockReturnValueOnce(new Promise<boolean>((r) => (refuseFirst = r)))
      .mockResolvedValueOnce(true);
    render(<Header shelf={{ folders: [{ id: "f1", name: "Cube night" }, { id: "f2", name: "Pauper" }], folderId: null, folderName: null }} />);
    openMove();
    fireEvent.click(screen.getByRole("button", { name: "Cube night" }));
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pauper" })));
    await act(async () => refuseFirst(false));
    await flush();
    expect(moveRowName()).toBe("Move · Pauper");
  });

  it("goes back to the last CONFIRMED shelf when two moves in flight are both refused", async () => {
    let refuseFirst!: (v: boolean) => void;
    let refuseSecond!: (v: boolean) => void;
    moveDeckAction
      .mockReturnValueOnce(new Promise<boolean>((r) => (refuseFirst = r)))
      .mockReturnValueOnce(new Promise<boolean>((r) => (refuseSecond = r)));
    render(<Header shelf={{ folders: [{ id: "f1", name: "Cube night" }, { id: "f2", name: "Pauper" }], folderId: null, folderName: null }} />);
    openMove();
    fireEvent.click(screen.getByRole("button", { name: "Cube night" }));
    openMove();
    fireEvent.click(screen.getByRole("button", { name: "Pauper" }));
    await act(async () => refuseFirst(false));
    await act(async () => refuseSecond(false));
    await flush();
    expect(moveRowName()).toBe("Move · Unfiled");
  });

  it("goes back to an older move that the server confirmed, when the newer one is refused", async () => {
    let answerFirst!: (v: boolean) => void;
    let refuseSecond!: (v: boolean) => void;
    moveDeckAction
      .mockReturnValueOnce(new Promise<boolean>((r) => (answerFirst = r)))
      .mockReturnValueOnce(new Promise<boolean>((r) => (refuseSecond = r)));
    render(<Header shelf={{ folders: [{ id: "f1", name: "Cube night" }, { id: "f2", name: "Pauper" }], folderId: null, folderName: null }} />);
    openMove();
    fireEvent.click(screen.getByRole("button", { name: "Cube night" }));
    openMove();
    fireEvent.click(screen.getByRole("button", { name: "Pauper" }));
    await act(async () => answerFirst(true));
    await act(async () => refuseSecond(false));
    await flush();
    expect(moveRowName()).toBe("Move · Cube night");
  });

  it("sends a second move only once the first has answered, so answers land in press order", async () => {
    let answerFirst!: (v: boolean) => void;
    moveDeckAction.mockReturnValueOnce(new Promise<boolean>((r) => (answerFirst = r))).mockResolvedValueOnce(true);
    render(<Header shelf={{ folders: [{ id: "f1", name: "Cube night" }, { id: "f2", name: "Pauper" }], folderId: null, folderName: null }} />);
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cube night" })));
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Pauper" })));
    expect(moveDeckAction).toHaveBeenCalledTimes(1);
    await act(async () => answerFirst(true));
    await flush();
    expect(moveDeckAction).toHaveBeenCalledTimes(2);
    expect(moveDeckAction.mock.calls.map((c) => c[1])).toEqual(["f1", "f2"]);
    expect(moveRowName()).toBe("Move · Pauper");
  });

  it("keeps every folder made in one visit until the server's list returns them", async () => {
    moveDeckAction.mockResolvedValue(true);
    createFolderAction
      .mockResolvedValueOnce({ ok: true, folder: { id: "f2", name: "Pauper" } })
      .mockResolvedValueOnce({ ok: true, folder: { id: "f3", name: "Cedh" } });
    render(<Header />);
    for (const name of ["Pauper", "Cedh"]) {
      openMove();
      fireEvent.click(screen.getByRole("button", { name: folderCopy.create.actionFromMove }));
      fireEvent.change(screen.getByRole("textbox", { name: folderCopy.create.placeholder }), { target: { value: name } });
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "Create" })));
      await waitFor(() => expect(screen.queryByRole("textbox", { name: folderCopy.create.placeholder })).toBeNull());
    }
    openMove();
    expect(screen.getByRole("button", { name: "Pauper" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Cedh/ })).toBeTruthy();
  });

  it("takes a fresh server shelf over its own prediction", async () => {
    moveDeckAction.mockResolvedValue(true);
    const { rerender } = render(<Header />);
    openMove();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cube night" })));
    rerender(<Header shelf={{ ...SHELF, folderId: null, folderName: null }} />);
    expect(moveRowName()).toBe("Move · Unfiled");
  });
});
