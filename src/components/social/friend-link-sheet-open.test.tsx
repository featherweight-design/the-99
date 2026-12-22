import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { friendLinkCopy } from "../../lib/copy/friend-links";

vi.mock("../../app/friends/friend-link-actions", () => ({ loadFriendLinkAction: vi.fn(), resetFriendLinkAction: vi.fn(), sendCodeRequestAction: vi.fn() }));

import { FriendLinkSheet } from "./friend-link-sheet";

const c = friendLinkCopy.sheet;
const link = { url: "https://the-99.dev/friend/tok", code: "K7Q4XM" };
const draw = (left: number | null, open?: true) => render(<FriendLinkSheet left={left} onClose={() => {}} say={() => {}} cached={{ ...link, ...(open ? { open } : {}) }} />);

describe("who the owner's own link lets in", () => {
  it.each([0, 3, null])("anyone, whatever invites are left (%s), once anyone can make an account", (left) => {
    draw(left, true);
    expect(screen.getByText(c.openToAll)).toBeTruthy();
    expect(screen.queryByText(c.invitesNone)).toBeNull();
  });

  it("only while invites last, before that", () => {
    draw(0);
    expect(screen.getByText(c.invitesNone)).toBeTruthy();
    expect(screen.queryByText(c.openToAll)).toBeNull();
  });
});
