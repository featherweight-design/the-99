"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/admin/access";
import { isGroupId } from "../../../lib/admin/groups-rule";
import { writeGroup } from "../../../lib/admin/group-writes";
import { discardEmptyGroup, makeFlyerCode, revokeFlyerCode, type MakeFlyerCodeResult } from "../../../lib/flyer/admin";
import { FLYER_GROUP_ALLOWANCE, flyerGroupName, parseStore } from "../../../lib/flyer/admin-rule";
import { flyerTrialEnabled } from "../../../lib/flyer/flag";
import { exportLaunchListFile } from "../../../lib/flyer/launch-export";
import { setLaunchDate as writeLaunchDate } from "../../../lib/flyer/launch-date";
import { requestFlags } from "../../../lib/flags/request";
import { reportSurvived } from "../../../lib/sentry/survived";

// The admin's flyer-code writes (flyer trial PR 4b; handoff Admin-Desktop A2 and A3). Every export calls `requireAdmin()`
// on its first line (`src/app/admin/actions.test.ts` reads every action module under src/app/admin); the actor is the
// gate's own `userId`, never an argument. Both refuse while the trial's switch is off for the admin, as the section is
// hidden then.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A name another group holds is retried with `-2`, `-3`, ... before giving up. */
const NAME_TRIES = 6;

export type MakeResult =
  | { ok: true; code: string }
  | { ok: false; error: "store" | "group" | "off" | "failed" };

/**
 * Makes a code for `store`. `groupId` null is the form's default: a NEW group named from the store, with one daily credit;
 * otherwise the sign-ups join that existing group. The group write and the code write are two commits, so a code that
 * fails (or throws) after a new group removes that group again when it is still empty, and a retry names it afresh.
 */
export async function makeCode(store: string, groupId: string | null): Promise<MakeResult> {
  const { userId } = await requireAdmin();
  if (!flyerTrialEnabled(await requestFlags(userId))) return { ok: false, error: "off" };
  const label = parseStore(store);
  if (label === null) return { ok: false, error: "store" };
  if (groupId !== null && (typeof groupId !== "string" || !UUID.test(groupId))) return { ok: false, error: "group" };

  let target = groupId;
  let created = false;
  if (target === null) {
    for (let n = 1; target === null; n++) {
      const name = n <= NAME_TRIES ? flyerGroupName(label, n) : null;
      if (name === null) return { ok: false, error: n === 1 ? "store" : "failed" };
      const made = await writeGroup(userId, null, { name, dailyAllowance: FLYER_GROUP_ALLOWANCE, members: [] });
      if (made.ok) {
        target = made.id;
        created = true;
      }
      else if (made.error !== "name") return { ok: false, error: "failed" };
    }
  } else if (!isGroupId(target)) {
    return { ok: false, error: "group" };
  }

  let result: MakeFlyerCodeResult;
  try {
    result = await makeFlyerCode(userId, { store: label, groupId: target });
  } catch (error) {
    reportSurvived("admin.flyer-new", error);
    // A deadlock or a lost connection: the transaction rolled back, so no code exists.
    console.error("admin: a flyer code could not be made", error);
    result = { ok: false, reason: "failed" };
  }
  if (!result.ok) {
    if (created) {
      try {
        await discardEmptyGroup(target);
      } catch (error) {
        reportSurvived("admin.flyer-group-discard", error);
        console.error("admin: the group of a failed flyer code could not be removed", error);
      }
    }
    return { ok: false, error: result.reason === "invalid" ? "store" : result.reason };
  }
  revalidatePath("/admin", "layout");
  return { ok: true, code: result.code };
}

export type RevokeCodeResult = { ok: true; changed: boolean } | { ok: false; error: "off" };

/** Ends a code to new sign-ups; who joined keeps everything. A code already revoked reads as done. */
export async function revokeCode(codeId: string): Promise<RevokeCodeResult> {
  const { userId } = await requireAdmin();
  if (!flyerTrialEnabled(await requestFlags(userId))) return { ok: false, error: "off" };
  if (typeof codeId !== "string" || !UUID.test(codeId)) return { ok: true, changed: false };
  const result = await revokeFlyerCode(userId, codeId);
  if (result.changed) revalidatePath("/admin", "layout");
  return result;
}

export type SetLaunchDateActionResult =
  | { ok: true; state: "saved"; value: string }
  | { ok: true; state: "cleared"; value: null }
  | { ok: false; error: "off" | "invalid" | "past" | "failed" };

/**
 * Saves the launch date (`YYYY-MM-DD`), or clears it when `day` is blank. A day before today (UTC) is refused: the launch
 * list is purged 30 days after the date, so a past date would delete addresses before any launch email exists. The value
 * and its `launch_date_set` audit row commit together; a save that changes nothing writes nothing and reads as done.
 */
export async function setLaunchDate(day: string): Promise<SetLaunchDateActionResult> {
  const { userId } = await requireAdmin();
  if (!flyerTrialEnabled(await requestFlags(userId))) return { ok: false, error: "off" };
  let result;
  try {
    result = await writeLaunchDate(userId, day);
  } catch (error) {
    reportSurvived("admin.flyer-launch-date", error);
    console.error("admin: the launch date could not be saved", error);
    return { ok: false, error: "failed" };
  }
  if (!result.ok) return result;
  if (result.changed) revalidatePath("/admin", "layout");
  return result.state === "saved" ? { ok: true, state: "saved", value: result.value } : { ok: true, state: "cleared", value: null };
}

export type ExportLaunchListResult = { ok: true; filename: string; csv: string } | { ok: false; error: "off" | "failed" };

/**
 * The launch list as a CSV file's name and text, for the launch card's Download CSV. The read and its
 * `launch_list_exported` audit row commit together, so a refusal (switch off) or a failure writes no event and returns
 * no addresses. The content goes back to the caller only; it is never logged and no route serves it.
 */
export async function exportLaunchList(): Promise<ExportLaunchListResult> {
  const { userId } = await requireAdmin();
  if (!flyerTrialEnabled(await requestFlags(userId))) return { ok: false, error: "off" };
  try {
    const { filename, csv } = await exportLaunchListFile(userId);
    return { ok: true, filename, csv };
  } catch (error) {
    reportSurvived("admin.flyer-export", error);
    // The message only: an error object from the driver can carry the failing statement's parameters.
    console.error("admin: the launch list could not be exported", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: "failed" };
  }
}
