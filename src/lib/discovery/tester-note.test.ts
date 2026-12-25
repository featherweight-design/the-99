import { describe, expect, it, vi } from "vitest";
import { db } from "../../db";

const admin = vi.hoisted(() => ({ is: false }));
vi.mock("../admin/access", () => ({ isAdmin: () => admin.is }));

import { LAUNCH_AT } from "../rewards/launch";
import { spendTesterNoteWrite, testerNoteDue, testerNoteDueQuery, testerNotePreviewRequested } from "./tester-note";
import { TESTER_NOTE_PREVIEW } from "./tester-note-preview";

describe("testerNotePreviewRequested", () => {
  it("is true for an admin who sends the preview value", () => {
    admin.is = true;
    expect(testerNotePreviewRequested("user_1", TESTER_NOTE_PREVIEW.value)).toBe(true);
  });

  it("is false for a non-admin, whatever they send", () => {
    admin.is = false;
    expect(testerNotePreviewRequested("user_1", TESTER_NOTE_PREVIEW.value)).toBe(false);
  });

  it("is false for an admin who sends another value, an array or nothing", () => {
    admin.is = true;
    expect(testerNotePreviewRequested("user_1", "other")).toBe(false);
    expect(testerNotePreviewRequested("user_1", [TESTER_NOTE_PREVIEW.value])).toBe(false);
    expect(testerNotePreviewRequested("user_1", undefined)).toBe(false);
  });
});

describe("testerNoteDueQuery", () => {
  const { sql, params } = testerNoteDueQuery("user_1", db).toSQL();

  it("joins the flag group to a flyer code on the group, as an EXISTS on the reader", () => {
    expect(sql).toContain('from "flag_group_members" fgm');
    expect(sql).toContain('join "flyer_codes" fc on fc.group_id = fgm.group_id');
    expect(sql).toContain("where fgm.user_id = $1");
    expect(params).toContain("user_1");
  });

  it("qualifies the spent check on the aliased user_prefs row, not a bare column", () => {
    expect(sql).toContain('from "user_prefs" up');
    expect(sql).toContain("up.user_id = $2 and up.tester_note_seen_at is not null");
  });

  it("reads no spent stamp as due, so an account with no user_prefs row still qualifies", () => {
    expect(sql).toMatch(/and not exists \(/);
  });
});

describe("spendTesterNoteWrite", () => {
  const { sql } = spendTesterNoteWrite("user_1", db).toSQL();

  it("stamps the reader's row with the time of the spend", () => {
    expect(sql).toContain(`on conflict ("user_id") do update set "tester_note_seen_at" = now()`);
  });

  it("updates only while the stamp is null, so a second open moves no stamp", () => {
    expect(sql).toMatch(/ where "user_prefs"\."tester_note_seen_at" is null returning /);
  });

  it("returns a row only from the write that took the note", () => {
    expect(sql).toMatch(/ returning "tester_note_seen_at"$/);
  });
});

describe("testerNoteDue", () => {
  it("is over at launch, whoever asks, with no read", async () => {
    const read = vi.spyOn(db, "select");
    expect(await testerNoteDue("user_1", LAUNCH_AT)).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });
});
