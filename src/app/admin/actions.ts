"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { adminEvents, adminSettings } from "../../db/schema";
import { requireAdmin } from "../../lib/admin/access";
import { parseDollars, type SettingKey } from "../../lib/admin/costs-rule";
import { reportSurvived } from "../../lib/sentry/survived";

// The settings the Costs page writes (admin STATES C7, locked rule 11): the caps that live outside
// the code. Every export here calls `requireAdmin()` on its first line, so a stranger's press is
// the app's 404 (STATES D4); `actions.test.ts` reads this file and fails on an export that does
// not. Each write is ONE transaction: the setting, then its `setting_set` row in `admin_events`.

export type SettingResult = { ok: true } | { ok: false; error: "amount" | "note" | "failed" };

const NOTE_MAX = 500;

/** The trimmed note, null when empty, or `false` past the cap: refused, never cut short. */
function noteOf(value: unknown): string | null | false {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > NOTE_MAX) return false;
  return text || null;
}

const todayUtc = (now: Date) => now.toISOString().slice(0, 10);

const dollars = (micro: number) => (micro / 1_000_000).toFixed(2);

/** A setting as its event records it: the dollars and the day they hold from, so a change to either is visible. */
const audited = (micro: number, asOf: string) => `${dollars(micro)} as of ${asOf}`;

/**
 * Writes the setting for the month its `asOf` falls in, so a change never rewrites another month's
 * value (a cap holds from its month on; `settingsForMonth` reads it back).
 */
async function writeSetting(actorId: string, key: SettingKey, micro: number, asOf: string, note: string | null): Promise<SettingResult> {
  const month = asOf.slice(0, 7);
  try {
    await db.transaction(async (tx) => {
      // A row lock finds nothing to lock on a first write, so two first saves of one (key, month)
      // would both read no prior value and one event would record a wrong `oldValue`. A
      // transaction-scoped lock on the pair serialises them before the read.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`admin_setting:${key}:${month}`}, 0))`);
      const [before] = await tx
        .select()
        .from(adminSettings)
        .where(and(eq(adminSettings.key, key), eq(adminSettings.month, month)))
        .for("update");
      const row = { valueMicroUsd: micro, asOf, note, updatedBy: actorId, updatedAt: new Date() };
      await tx
        .insert(adminSettings)
        .values({ key, month, ...row })
        .onConflictDoUpdate({ target: [adminSettings.key, adminSettings.month], set: row });
      await tx.insert(adminEvents).values({
        actorId,
        kind: "setting_set",
        settingKey: key,
        settingMonth: month,
        oldValue: before ? audited(before.valueMicroUsd, before.asOf) : null,
        newValue: audited(micro, asOf),
        note,
      });
    });
  } catch (err) {
    reportSurvived("admin.setting", err);
    console.error("admin setting write failed", key, err);
    return { ok: false, error: "failed" };
  }
  // Money draws the caps; Today reads them for its spend tile and the "near a cap" line.
  revalidatePath("/admin/money");
  revalidatePath("/admin");
  return { ok: true };
}

/** A cap typed in from Anthropic's console, as of today: an amount and a note. */
async function writeCap(userId: string, key: "account_cap_usd" | "org_cap_usd", input: { amount: unknown; note?: unknown }): Promise<SettingResult> {
  const micro = typeof input?.amount === "string" ? parseDollars(input.amount) : null;
  if (micro === null) return { ok: false, error: "amount" };
  const note = noteOf(input.note);
  if (note === false) return { ok: false, error: "note" };
  return writeSetting(userId, key, micro, todayUtc(new Date()), note);
}

/** The 99 workspace's monthly cap, as set in Anthropic's console (the key keeps its old name). */
export async function setAccountCap(input: { amount: unknown; note?: unknown }): Promise<SettingResult> {
  const { userId } = await requireAdmin();
  return writeCap(userId, "account_cap_usd", input);
}

/** The Anthropic org's monthly cap, as set in Anthropic's console: every workspace counts toward it. */
export async function setOrgCap(input: { amount: unknown; note?: unknown }): Promise<SettingResult> {
  const { userId } = await requireAdmin();
  return writeCap(userId, "org_cap_usd", input);
}
