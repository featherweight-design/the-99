// The friend head's origin (spare sheet decks R1): a named label keeps the head steady across a server refresh, whose
// label is a fresh array each time, and leaving the tab hands the plain way back again.
import { cleanup, render, screen } from "@testing-library/react";
import { memo, useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { tradeCopy } from "../../lib/copy/trades";
import { PersonText } from "../../lib/person-name";
import { named } from "../../lib/person-name/mint";
import { plain } from "../../lib/person-name/testing";
import type { FriendBack } from "../../lib/social/trade-back";
import { FriendBackFrom, FriendBackProvider, useFriendBack } from "./friend-back";

const HREF = "/friends/6b6b8d7c-2f4e-4b1a-9a3e-1c2d3e4f5a6b/spares";
const back = (): FriendBack => ({ href: HREF, label: tradeCopy.from.backTo(named("Colin")) });

function Head() {
  const origin = useFriendBack();
  return <p data-testid="head">{origin ? (typeof origin.label === "string" ? origin.label : <PersonText text={origin.label} />) : "none"}</p>;
}

// Memoized, so it renders only when the context value changes: a refresh that resets the origin shows as an extra render.
const renders = { head: 0 };
const CountedHead = memo(function CountedHead() {
  useEffect(() => {
    renders.head += 1;
  });
  return <Head />;
});

afterEach(cleanup);

describe("FriendBackFrom", () => {
  it("hands the head a named label, drawn through PersonText", () => {
    render(<FriendBackProvider><FriendBackFrom back={back()} /><Head /></FriendBackProvider>);
    expect(screen.getByTestId("head").textContent).toBe(plain(tradeCopy.from.backTo(named("Colin"))));
  });

  it("keeps the origin across a refresh that brings a fresh label for the same address", () => {
    renders.head = 0;
    const tree = (b: FriendBack) => <FriendBackProvider><FriendBackFrom back={b} /><CountedHead /></FriendBackProvider>;
    const { rerender } = render(tree(back()));
    const settled = renders.head;
    rerender(tree(back()));
    expect(renders.head).toBe(settled);
    expect(screen.getByTestId("head").textContent).toBe(plain(tradeCopy.from.backTo(named("Colin"))));
  });

  it("hands the plain way back once the tab leaves", () => {
    const { rerender } = render(<FriendBackProvider><FriendBackFrom back={back()} /><Head /></FriendBackProvider>);
    rerender(<FriendBackProvider><Head /></FriendBackProvider>);
    expect(screen.getByTestId("head").textContent).toBe("none");
  });
});
