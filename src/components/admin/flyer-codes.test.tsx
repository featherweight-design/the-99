// The Flyer codes section (flyer trial PR 4a/4b; Admin-Desktop A1 to A3, Admin-Phone P1 to P3): rows, full and revoked
// states, Print, Revoke and its confirm, New flyer code and its form, and the launch-list card.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
const makeCode = vi.fn();
const revokeCode = vi.fn();
const setLaunchDate = vi.fn();
const exportLaunchList = vi.fn();
vi.mock("../../app/admin/invites/flyer-actions", () => ({
  makeCode: (...a: unknown[]) => makeCode(...a),
  revokeCode: (...a: unknown[]) => revokeCode(...a),
  setLaunchDate: (...a: unknown[]) => setLaunchDate(...a),
  exportLaunchList: (...a: unknown[]) => exportLaunchList(...a),
}));

import { flyersView, type FlyerCodeRead } from "../../lib/admin/flyers-rule";
import { FlyerCodes } from "./flyer-codes";
import { flyerAdminCopy } from "../../lib/copy/admin";
import { TESTER_NOTE_PREVIEW } from "../../lib/discovery/tester-note-preview";
import { adminCopy } from "../../lib/copy/admin";

const day = (d: number, m = 10) => new Date(Date.UTC(2026, m - 1, d, 9));
const code = (over: Partial<FlyerCodeRead>): FlyerCodeRead => ({
  id: "c", code: "MOX4QK", label: "Mox Boston", groupName: "mox-boston", capacity: 50, createdAt: day(30), revokedAt: null, taken: 12, listed: 0, ...over,
});
const view = flyersView(
  {
    codes: [code({}), code({ id: "k", code: "KNT3HZ", label: "Knight Moves Cafe", taken: 50, listed: 19 }), code({ id: "p", code: "PZA9TC", label: "Pizza Pod test", taken: 2, listed: 4, revokedAt: day(2, 11) })],
    listed: 23, held: 40, open: [], holds: [], launchDate: null,
  },
  new Date("2026-10-30T12:00:00Z"),
);

describe("FlyerCodes", () => {
  it("draws the header meta, a row per code and the launch-list card", () => {
    render(<FlyerCodes view={view} />);
    expect(screen.getByRole("heading", { name: flyerAdminCopy.section })).toBeTruthy();
    expect(screen.getByText("2 live · from your invites, 40 left · 23 on the launch list")).toBeTruthy();
    expect(document.querySelectorAll("[data-flyer]")).toHaveLength(3);
    expect(within(screen.getByTestId("launch-list-card")).getByText("Launch list · 23")).toBeTruthy();
  });

  it("marks a full row and dims a revoked one with no Print", () => {
    render(<FlyerCodes view={view} />);
    expect(document.querySelector("[data-flyer=KNT3HZ]")!.getAttribute("data-state")).toBe("full");
    expect(document.querySelector("[data-flyer=KNT3HZ]")!.textContent).toContain("of 50 · full");
    const off = document.querySelector("[data-flyer=PZA9TC]")!;
    expect(off.getAttribute("data-state")).toBe("revoked");
    expect(off.textContent).toContain("revoked Nov 2");
    expect(within(off as HTMLElement).queryByRole("link", { name: "Print" })).toBeNull();
  });

  it("links the tester note preview to Home with the preview parameter", () => {
    render(<FlyerCodes view={view} />);
    expect(screen.getByRole("link", { name: flyerAdminCopy.previewNote }).getAttribute("href")).toBe(`/?${TESTER_NOTE_PREVIEW.param}=${TESTER_NOTE_PREVIEW.value}`);
  });

  it("links Print to the code's print page", () => {
    render(<FlyerCodes view={view} />);
    expect(screen.getAllByRole("link", { name: "Print" }).map((a) => a.getAttribute("href"))).toEqual(["/admin/invites/flyers/MOX4QK", "/admin/invites/flyers/KNT3HZ"]);
  });

  it("draws Revoke on every live and full row and none on a revoked one", () => {
    render(<FlyerCodes view={view} />);
    expect(screen.getAllByTestId("flyer-revoke")).toHaveLength(2);
    expect(within(document.querySelector("[data-flyer=PZA9TC]") as HTMLElement).queryByText("Revoke")).toBeNull();
  });
});

describe("FlyerCodes with no codes", () => {
  const empty = flyersView({ codes: [], listed: 0, held: 37, open: [], holds: [], launchDate: null }, new Date("2026-10-30T12:00:00Z"));

  it("keeps New flyer code, writes the zero meta and holds the muted line in a card (No-Codes.dc.html)", () => {
    render(<FlyerCodes view={empty} />);
    expect(screen.getByText("none yet · from your invites, 37 left")).toBeTruthy();
    expect(screen.getByRole("button", { name: flyerAdminCopy.newCode })).toBeTruthy();
    expect(screen.getByTestId("flyer-codes-empty").textContent).toBe(flyerAdminCopy.empty);
    expect(document.querySelectorAll("[data-flyer]")).toHaveLength(0);
  });

  it("keeps the launch list card at zero with its new meta and no Download CSV", () => {
    render(<FlyerCodes view={empty} />);
    const card = screen.getByTestId("launch-list-card");
    expect(within(card).getByText("Launch list · 0")).toBeTruthy();
    expect(within(card).getByText(flyerAdminCopy.launchListNone)).toBeTruthy();
    expect(screen.queryByText(flyerAdminCopy.csv)).toBeNull();
  });

  it("draws no empty line when a code exists", () => {
    render(<FlyerCodes view={view} />);
    expect(screen.queryByTestId("flyer-codes-empty")).toBeNull();
  });
});

describe("minting a flyer code", () => {
  beforeEach(() => {
    makeCode.mockReset().mockResolvedValue({ ok: true, code: "ABC234" });
    refresh.mockClear();
  });
  const groups = [{ id: "g-pod", name: "pizza-pod" }];

  it("opens in place with Store, Group (a new group named from the store), the chips and the spend line, and Cancel closes it", () => {
    render(<FlyerCodes view={view} groups={groups} />);
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.newCode }));
    const form = screen.getByTestId("flyer-new-form");
    expect(screen.queryByRole("button", { name: flyerAdminCopy.newCode })).toBeNull();
    fireEvent.change(within(form).getByLabelText("Store"), { target: { value: "Mox Boston" } });
    expect(within(form).getByRole("option", { name: "New group: mox-boston" })).toBeTruthy();
    expect(within(form).getByRole("option", { name: "pizza-pod" })).toBeTruthy();
    expect(within(form).getAllByRole("listitem").map((l) => l.textContent)).toEqual([flyerAdminCopy.facts[0], flyerAdminCopy.facts[1], flyerAdminCopy.facts[2], flyerAdminCopy.facts[3], flyerAdminCopy.facts[4]]);
    expect(within(form).getByText(flyerAdminCopy.spends)).toBeTruthy();
    fireEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("flyer-new-form")).toBeNull();
    expect(makeCode).not.toHaveBeenCalled();
  });

  it("dims Make code until the store has text, then makes a code in a new group and closes", async () => {
    render(<FlyerCodes view={view} groups={groups} />);
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.newCode }));
    const make = screen.getByRole("button", { name: flyerAdminCopy.make }) as HTMLButtonElement;
    expect(make.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Store"), { target: { value: "Mox Boston" } });
    expect(make.disabled).toBe(false);
    fireEvent.click(make);
    await waitFor(() => expect(screen.queryByTestId("flyer-new-form")).toBeNull());
    expect(makeCode).toHaveBeenCalledWith("Mox Boston", null);
    expect(refresh).toHaveBeenCalled();
  });

  it("makes the code in an existing group when one is picked", async () => {
    render(<FlyerCodes view={view} groups={groups} />);
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.newCode }));
    fireEvent.change(screen.getByLabelText("Store"), { target: { value: "Pizza Pod 2" } });
    fireEvent.change(screen.getByLabelText("Group"), { target: { value: "g-pod" } });
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.make }));
    await waitFor(() => expect(makeCode).toHaveBeenCalledWith("Pizza Pod 2", "g-pod"));
  });

  it("keeps the form and says so when the make fails", async () => {
    makeCode.mockResolvedValue({ ok: false, error: "failed" });
    render(<FlyerCodes view={view} groups={groups} />);
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.newCode }));
    fireEvent.change(screen.getByLabelText("Store"), { target: { value: "Mox" } });
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.make }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect((screen.getByLabelText("Store") as HTMLInputElement).value).toBe("Mox");
  });
});

describe("Revoke", () => {
  beforeEach(() => {
    revokeCode.mockReset().mockResolvedValue({ ok: true, changed: true });
    refresh.mockClear();
  });

  it("confirms in a dialog that names the store, the code and how many joined, and Keep it writes nothing", () => {
    render(<FlyerCodes view={view} />);
    fireEvent.click(within(document.querySelector("[data-flyer=MOX4QK]") as HTMLElement).getByTestId("flyer-revoke"));
    const dialog = screen.getByRole("dialog", { name: "Revoke Mox Boston’s code?" });
    expect(dialog.textContent).toContain("People can no longer join with MOX4QK. The 12 who joined keep their accounts, their group and their invites. Printed flyers will say it no longer works.");
    fireEvent.click(within(dialog).getByRole("button", { name: flyerAdminCopy.keep }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(revokeCode).not.toHaveBeenCalled();
  });

  it("revokes the pressed code and closes", async () => {
    render(<FlyerCodes view={view} />);
    fireEvent.click(within(document.querySelector("[data-flyer=KNT3HZ]") as HTMLElement).getByTestId("flyer-revoke"));
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.revokeConfirm }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(revokeCode).toHaveBeenCalledWith("k");
    expect(refresh).toHaveBeenCalled();
  });

  it("stays open with an error line when the revoke is refused", async () => {
    revokeCode.mockResolvedValue({ ok: false, error: "off" });
    render(<FlyerCodes view={view} />);
    fireEvent.click(within(document.querySelector("[data-flyer=MOX4QK]") as HTMLElement).getByTestId("flyer-revoke"));
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.revokeConfirm }));
    const alert = await within(screen.getByRole("dialog")).findByRole("alert");
    expect(alert.textContent).toBe(flyerAdminCopy.revokeRefused);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("says the code may be revoked, and refreshes the list, when the reply is lost", async () => {
    revokeCode.mockRejectedValue(new Error("network"));
    render(<FlyerCodes view={view} />);
    fireEvent.click(within(document.querySelector("[data-flyer=MOX4QK]") as HTMLElement).getByTestId("flyer-revoke"));
    fireEvent.click(screen.getByRole("button", { name: flyerAdminCopy.revokeConfirm }));
    const alert = await within(screen.getByRole("dialog")).findByRole("alert");
    expect(alert.textContent).toBe(flyerAdminCopy.revokeLost);
    expect(refresh).toHaveBeenCalled();
  });
});

// The launch card's second row (flyer admin PR B; Launch-Date.dc.html D1 to D5, P1 to P4).
describe("the launch date row", () => {
  const withDate = (launchDate: string | null) =>
    flyersView({ codes: [], listed: 23, held: 40, open: [], holds: [], launchDate }, new Date("2026-10-30T12:00:00Z"));
  const dateInput = () => screen.getByLabelText(flyerAdminCopy.launchDate) as HTMLInputElement;

  beforeEach(() => setLaunchDate.mockReset());

  it("starts empty with the label, a date field, the help line and no button (D1/P1)", () => {
    render(<FlyerCodes view={withDate(null)} />);
    const row = screen.getByTestId("launch-date-row");
    expect(within(row).getByText(flyerAdminCopy.launchDateHelp)).toBeTruthy();
    expect(dateInput().type).toBe("date");
    expect(dateInput().value).toBe("");
    expect(screen.queryByTestId("launch-date-save")).toBeNull();
    expect(screen.queryByTestId("launch-date-clear")).toBeNull();
    expect(within(row).queryByRole("alert")).toBeNull();
  });

  it("shows Save only while the field differs from what is saved (D2/P2)", () => {
    render(<FlyerCodes view={withDate(null)} />);
    fireEvent.change(dateInput(), { target: { value: "2026-11-20" } });
    expect(screen.getByTestId("launch-date-save").textContent).toBe("Save");
    fireEvent.change(dateInput(), { target: { value: "" } });
    expect(screen.queryByTestId("launch-date-save")).toBeNull();
  });

  it("saves, then says Saved and offers Clear (D3/P3)", async () => {
    setLaunchDate.mockResolvedValue({ ok: true, state: "saved", value: "2026-11-20" });
    render(<FlyerCodes view={withDate(null)} />);
    fireEvent.change(dateInput(), { target: { value: "2026-11-20" } });
    fireEvent.click(screen.getByTestId("launch-date-save"));
    await waitFor(() => expect(screen.getByTestId("launch-date-status").textContent).toBe("Saved"));
    expect(setLaunchDate).toHaveBeenCalledWith("2026-11-20");
    expect(screen.getByTestId("launch-date-clear").textContent).toBe("Clear");
    expect(screen.queryByTestId("launch-date-save")).toBeNull();
    expect(dateInput().value).toBe("2026-11-20");
  });

  it("clears by saving a blank, then says Cleared with an empty field (D4/P4)", async () => {
    setLaunchDate.mockResolvedValue({ ok: true, state: "cleared", value: null });
    render(<FlyerCodes view={withDate("2026-11-20")} />);
    expect(dateInput().value).toBe("2026-11-20");
    fireEvent.click(screen.getByTestId("launch-date-clear"));
    await waitFor(() => expect(screen.getByTestId("launch-date-status").textContent).toBe("Cleared"));
    expect(setLaunchDate).toHaveBeenCalledWith("");
    expect(dateInput().value).toBe("");
    expect(screen.queryByTestId("launch-date-clear")).toBeNull();
  });

  it("offers Clear, never Save, for an emptied field (a date input also reads blank mid-edit)", async () => {
    setLaunchDate.mockResolvedValue({ ok: true, state: "cleared", value: null });
    render(<FlyerCodes view={withDate("2026-11-20")} />);
    fireEvent.change(dateInput(), { target: { value: "" } });
    expect(screen.queryByTestId("launch-date-save")).toBeNull();
    fireEvent.click(screen.getByTestId("launch-date-clear"));
    await waitFor(() => expect(setLaunchDate).toHaveBeenCalledWith(""));
  });

  it("keeps what was typed and alerts with the setting dialog's line when a save is refused (D5)", async () => {
    setLaunchDate.mockResolvedValue({ ok: false, error: "past" });
    render(<FlyerCodes view={withDate(null)} />);
    fireEvent.change(dateInput(), { target: { value: "2020-01-01" } });
    fireEvent.click(screen.getByTestId("launch-date-save"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(adminCopy.setting.saveFailed);
    expect(dateInput().value).toBe("2020-01-01");
    expect(screen.getByTestId("launch-date-save")).toBeTruthy();
    fireEvent.change(dateInput(), { target: { value: "2026-12-01" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("alerts the same way when the save fails on the server (the action answers failed for a thrown write)", async () => {
    setLaunchDate.mockResolvedValue({ ok: false, error: "failed" });
    render(<FlyerCodes view={withDate(null)} />);
    fireEvent.change(dateInput(), { target: { value: "2026-11-20" } });
    fireEvent.click(screen.getByTestId("launch-date-save"));
    expect((await screen.findByRole("alert")).textContent).toBe(adminCopy.setting.saveFailed);
    expect(dateInput().value).toBe("2026-11-20");
  });
});

// The launch card's top row (flyer admin PR C; CSV.dc.html C3/C4): Download CSV only when the list holds an address.
describe("the CSV export", () => {
  const withListed = (listed: number) => flyersView({ codes: [], listed, held: 40, open: [], holds: [], launchDate: null }, new Date("2026-10-30T12:00:00Z"));
  let saved: { filename: string; type: string; text: string }[];

  beforeEach(() => {
    exportLaunchList.mockReset();
    saved = [];
    const blobs = new Map<string, Blob>();
    let n = 0;
    URL.createObjectURL = vi.fn((b: Blob) => {
      const u = `blob:x${n++}`;
      blobs.set(u, b);
      return u;
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      const blob = blobs.get(this.href)!;
      void blob.text().then((text) => saved.push({ filename: this.download, type: blob.type, text }));
    });
  });

  it("is hidden at zero addresses and shown with some", () => {
    const { unmount } = render(<FlyerCodes view={withListed(0)} />);
    expect(screen.queryByText(flyerAdminCopy.csv)).toBeNull();
    unmount();
    render(<FlyerCodes view={withListed(23)} />);
    expect(within(screen.getByTestId("launch-list-card")).getByRole("button", { name: flyerAdminCopy.csv })).toBeTruthy();
  });

  it("saves what the server returns under its filename as text/csv", async () => {
    exportLaunchList.mockResolvedValue({ ok: true, filename: "the-99-launch-list-2026-11-02.csv", csv: "email,store,code,added_at\r\n" });
    render(<FlyerCodes view={withListed(2)} />);
    fireEvent.click(screen.getByTestId("launch-csv"));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toEqual({ filename: "the-99-launch-list-2026-11-02.csv", type: "text/csv;charset=utf-8", text: "email,store,code,added_at\r\n" });
  });

  it("waits on Download CSV while the export is out (aria-busy, no native disabled) and ignores a second press", async () => {
    let answer: (r: { ok: true; filename: string; csv: string }) => void = () => {};
    exportLaunchList.mockReturnValueOnce(new Promise((r) => { answer = r; }));
    render(<FlyerCodes view={withListed(2)} />);
    const button = screen.getByTestId("launch-csv") as HTMLButtonElement;
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect(exportLaunchList).toHaveBeenCalledTimes(1);
    await act(async () => answer({ ok: true, filename: "f.csv", csv: "email\r\n" }));
  });

  it("saves nothing for a refusal and lets the button be pressed again", async () => {
    exportLaunchList.mockResolvedValue({ ok: false, error: "off" });
    render(<FlyerCodes view={withListed(2)} />);
    fireEvent.click(screen.getByTestId("launch-csv"));
    await waitFor(() => expect((screen.getByTestId("launch-csv") as HTMLButtonElement).disabled).toBe(false));
    expect(saved).toHaveLength(0);
    expect(exportLaunchList).toHaveBeenCalledTimes(1);
  });

  it("saves nothing when the reply is lost", async () => {
    exportLaunchList.mockRejectedValue(new Error("offline"));
    render(<FlyerCodes view={withListed(2)} />);
    fireEvent.click(screen.getByTestId("launch-csv"));
    await waitFor(() => expect((screen.getByTestId("launch-csv") as HTMLButtonElement).disabled).toBe(false));
    expect(saved).toHaveLength(0);
  });
});

// Download CSV's failure line (small items 9, CSV-Failed.dc.html F1 to F7): one alert under the card's top row per
// failure, Try again only on a lost reply, and a new press clears whatever line was there.
describe("Download CSV failure line", () => {
  const withListed = (listed: number) => flyersView({ codes: [], listed, held: 40, open: [], holds: [], launchDate: null }, new Date("2026-10-30T12:00:00Z"));
  const press = () => fireEvent.click(screen.getByTestId("launch-csv"));
  const alert = () => within(screen.getByTestId("launch-list-card")).queryByRole("alert");

  beforeEach(() => {
    exportLaunchList.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:x") as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  it.each([
    ["failed", { ok: false, error: "failed" }, flyerAdminCopy.csvFailed],
    ["off", { ok: false, error: "off" }, flyerAdminCopy.csvOff],
  ])("draws the %s line with no Try again", async (_kind, reply, line) => {
    exportLaunchList.mockResolvedValue(reply);
    render(<FlyerCodes view={withListed(2)} />);
    press();
    await waitFor(() => expect(alert()?.textContent).toBe(line));
    expect(screen.queryByRole("button", { name: flyerAdminCopy.csvRetry })).toBeNull();
  });

  it("draws the lost line and Try again, which asks again", async () => {
    exportLaunchList.mockRejectedValueOnce(new Error("offline"));
    render(<FlyerCodes view={withListed(2)} />);
    press();
    await waitFor(() => expect(alert()?.textContent).toBe("Lost touch with the server, so nothing downloaded.Try again"));
    exportLaunchList.mockResolvedValueOnce({ ok: true, filename: "f.csv", csv: "email\r\n" });
    fireEvent.click(within(alert()!).getByRole("button", { name: flyerAdminCopy.csvRetry }));
    await waitFor(() => expect(exportLaunchList).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(alert()).toBeNull());
    // The retry unmounted with the line: the focus lands on Download CSV, not the page body.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("launch-csv")));
  });

  it("does not call a failed save 'nothing downloaded': only the call itself is lost", async () => {
    exportLaunchList.mockResolvedValueOnce({ ok: true, filename: "f.csv", csv: "email\r\n" });
    const create = vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(<FlyerCodes view={withListed(2)} />);
    press();
    await waitFor(() => expect(screen.getByTestId("launch-csv")).not.toBeDisabled());
    expect(alert()).toBeNull();
    create.mockRestore();
  });

  it("draws no line when the file saves", async () => {
    exportLaunchList.mockResolvedValue({ ok: true, filename: "f.csv", csv: "email\r\n" });
    render(<FlyerCodes view={withListed(2)} />);
    press();
    await waitFor(() => expect(exportLaunchList).toHaveBeenCalledTimes(1));
    await waitFor(() => expect((screen.getByTestId("launch-csv") as HTMLButtonElement).disabled).toBe(false));
    expect(alert()).toBeNull();
  });

  it("clears the previous line as soon as a new press starts", async () => {
    exportLaunchList.mockResolvedValueOnce({ ok: false, error: "failed" });
    render(<FlyerCodes view={withListed(2)} />);
    press();
    await waitFor(() => expect(alert()).not.toBeNull());
    let finish: (v: unknown) => void = () => {};
    exportLaunchList.mockReturnValueOnce(new Promise((r) => (finish = r)));
    press();
    await waitFor(() => expect((screen.getByTestId("launch-csv") as HTMLButtonElement).disabled).toBe(true));
    expect(alert()).toBeNull();
    finish({ ok: false, error: "off" });
    await waitFor(() => expect(alert()?.textContent).toContain("The flyer trial is off now"));
  });
});
