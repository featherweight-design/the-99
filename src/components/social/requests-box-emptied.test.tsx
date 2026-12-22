// @vitest-environment jsdom
// The Requests box around the real Waiting on you list: the list drops a row at the press, the server's count follows
// later, and the empty state goes with the rows, so the box never stands with neither.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { feedCopy } from "../../lib/copy/feed";
import { historyCopy } from "../../lib/copy/request-history";
import { named } from "../../lib/person-name/mint";
import type { WaitingRow } from "../../lib/social/waiting";
import { RequestsBox } from "./requests-box";
import { WaitingOnYou } from "./waiting-on-you";

const m = vi.hoisted(() => ({ dismiss: vi.fn() }));
vi.mock("../../app/feed-dismiss-actions", () => ({ dismissFeedItemAction: m.dismiss }));
vi.mock("../../app/friends/spare-actions", () => ({ answerSpareAction: vi.fn() }));

const b = historyCopy.box;
const NOW = new Date("2026-12-22T12:00:00Z");
const row = (key: string): WaitingRow => ({
  key, kind: "trade-match", createdAt: NOW, unseen: false,
  card: { oracleId: "ghalta", name: "Fixture Card", imageUri: null },
  friend: { publicId: "pub-colin", displayName: named("Colin"), commander: null },
  pods: [], askable: false,
});
const box = (rows: WaitingRow[]) => (
  <RequestsBox waiting={<WaitingOnYou rows={rows} now={NOW} bare />} mine={null} waitingCount={rows.length} mineCount={0}
    unseenAnswer={false} history={false} trades={{ rows: [], rest: 0, restWaiting: 0, now: NOW }} notices={[]} />
);
const tab = () => screen.getByRole("tab", { name: new RegExp(b.waiting) });
const hideFirst = () => fireEvent.click(document.querySelector<HTMLElement>("[data-feed-dismiss]")!);

afterEach(cleanup);
// A block body: a returned mock is run as the hook's teardown, and here it would wait on a write that never lands.
beforeEach(() => { m.dismiss.mockReset(); });

describe("RequestsBox, emptied by the ✕", () => {
  it("draws the empty state at the press that hides the last row, while the write is still out", () => {
    m.dismiss.mockReturnValue(new Promise(() => {}));
    render(box([row("item:1"), row("item:2")]));
    hideFirst();
    expect(screen.queryByText(b.waitingEmpty.title)).toBeNull();
    expect(tab().textContent).toContain("1");
    hideFirst();
    expect(screen.queryAllByTestId("waiting-row")).toHaveLength(0);
    expect(screen.getByText(b.waitingEmpty.title)).toBeTruthy();
    expect(tab().textContent).toContain("0");
  });

  it("gives the place back to the row when the write fails", async () => {
    let refuse: () => void = () => {};
    m.dismiss.mockReturnValue(new Promise((r) => { refuse = () => r({ ok: false, reason: "off" }); }));
    render(box([row("item:1")]));
    hideFirst();
    expect(screen.getByText(b.waitingEmpty.title)).toBeTruthy();
    await act(async () => refuse());
    expect(screen.getAllByTestId("waiting-row")).toHaveLength(1);
    expect(screen.queryByText(b.waitingEmpty.title)).toBeNull();
    expect(tab().textContent).toContain("1");
    expect(screen.getByText(feedCopy.home.dismiss.failed)).toBeTruthy();
  });

  it("follows rows the server adds after the box was emptied", () => {
    m.dismiss.mockReturnValue(new Promise(() => {}));
    const { rerender } = render(box([row("item:1")]));
    hideFirst();
    expect(screen.getByText(b.waitingEmpty.title)).toBeTruthy();
    rerender(box([row("item:3")]));
    expect(screen.getAllByTestId("waiting-row")).toHaveLength(1);
    expect(screen.queryByText(b.waitingEmpty.title)).toBeNull();
  });
});
