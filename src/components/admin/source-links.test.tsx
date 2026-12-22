import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ make: vi.fn(), refresh: vi.fn(), write: vi.fn() }));
vi.mock("../../app/admin/invites/source-link-actions", () => ({ makeLink: m.make }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.refresh }) }));
vi.mock("../../lib/sentry/capture-client", () => ({ captureClientError: vi.fn() }));

import { adminCopy, sourceLinksCopy as copy } from "../../lib/copy/admin";
import { SourceLinks } from "./source-links";

const zero = { signups: 0, deck: 0, back: 0 };
const others = { friends: zero, stores: { signups: 61, deck: 5, back: 4 }, none: zero };
const link = { slug: "reddit", name: "Reddit post", visits: 1240, signups: 31, deck: 22, back: 13 };
const button = (name: string) => screen.getByRole("button", { name });
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  m.make.mockReset().mockResolvedValue({ ok: true });
  m.refresh.mockReset();
  m.write.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: m.write } }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("SourceLinks", () => {
  it("draws a row per link with its counts, then every other way in", () => {
    render(<SourceLinks links={[link]} others={others} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    for (const figure of ["1,240", "31", "22", "13"]) expect(within(rows[0]).getByText(figure)).toBeTruthy();
    expect(within(rows[2]).getByText(copy.others.stores)).toBeTruthy();
    expect(within(rows[2]).getByText("61")).toBeTruthy();
    expect(within(rows[2]).queryByText(copy.cols.visits)).toBeNull();
  });

  it("copies the whole address, and says when it could not", async () => {
    render(<SourceLinks links={[link]} others={others} />);
    await act(async () => { fireEvent.click(button(copy.copyAria(link.name))); });
    expect(m.write).toHaveBeenCalledWith("https://the-99.dev/from/reddit");
    m.write.mockRejectedValue(new Error("denied"));
    await act(async () => { fireEvent.click(button(copy.copied)); });
    expect(button(copy.copyFailed)).toBeTruthy();
  });

  it("with no link made, says so and draws no table", () => {
    render(<SourceLinks links={[]} others={others} />);
    expect(screen.getByText(copy.empty)).toBeTruthy();
    expect(screen.queryByRole("list")).toBeNull();
  });
});

describe("the New link form", () => {
  function open() {
    render(<SourceLinks links={[link]} others={others} />);
    fireEvent.click(button(copy.newLink));
  }

  it("holds Make link until both fields are good, waits on the press, then closes", async () => {
    let answer = (_: { ok: true }) => {};
    m.make.mockReturnValue(new Promise((done) => { answer = done; }));
    open();
    expect(button(copy.make)).toHaveProperty("disabled", true);
    type(copy.nameLabel, "YouTube video");
    type(copy.slugLabel, "You Tube!");
    expect(screen.getByLabelText(copy.slugLabel)).toHaveProperty("value", "you-tube");
    await act(async () => { fireEvent.click(button(copy.make)); });
    expect(button(copy.making).getAttribute("aria-busy")).toBe("true");
    expect(m.make).toHaveBeenCalledWith("YouTube video", "you-tube");
    await act(async () => answer({ ok: true }));
    expect(screen.queryByTestId("source-link-form")).toBeNull();
  });

  it("says an ending is taken under its field, keeps what was typed, and clears on the next letter", async () => {
    m.make.mockResolvedValue({ ok: false, reason: "taken" });
    open();
    type(copy.nameLabel, "Again");
    type(copy.slugLabel, "reddit");
    await act(async () => { fireEvent.click(button(copy.make)); });
    expect(screen.getByRole("alert").textContent).toBe(copy.taken);
    expect(screen.getByLabelText(copy.nameLabel)).toHaveProperty("value", "Again");
    type(copy.slugLabel, "reddit-2");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("a lost answer shows the form's own line and reads the list again", async () => {
    m.make.mockRejectedValue(new Error("lost"));
    open();
    type(copy.nameLabel, "Again");
    type(copy.slugLabel, "again");
    await act(async () => { fireEvent.click(button(copy.make)); });
    expect(screen.getByRole("alert").textContent).toBe(adminCopy.groups.errors.unknown);
    expect(m.refresh).toHaveBeenCalledTimes(1);
  });
});
