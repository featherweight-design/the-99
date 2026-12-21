import { createHash } from "node:crypto";

import { eq } from "drizzle-orm";

import { db } from "../../../db";
import { commanderReads } from "../../../db/schema";
import type { Billed } from "../../model/allowance";
import type { ModelOutcome } from "../../model/client";
import { buildCommanderReadPrompt, cleanRead, COMMANDER_READ_SYSTEM, type CommanderRead, type CommanderReadReply, type OfferedStrategy } from "./commander-read";

/**
 * Guided v2's commander read, cached (wiring PR): the read is the commander's text alone, the same for every player, so it is made
 * once per key and kept (`commander_reads`). SERVER-ONLY. The key binds the commanders, the strategies offered (a theme names one
 * by key) and the read's own prompt, so a changed prompt reads afresh and an old row is simply never asked for again.
 */

export type ReadCaller = (req: { system: string; user: string }) => Promise<ModelOutcome<CommanderReadReply>>;
type Commander = { oracleId: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null };

/**
 * The cache key: the commanders and the offered strategy keys in a fixed order, and a digest of the system prompt. The offer is
 * in it because the prompt is: a theme can only name a key it was shown. The offer follows the cards a reader OWNS (never which
 * deck holds them: `guidedStrategies` over the commanders alone), so the sheet and the run ask with the same key.
 */
export function commanderReadKey(commanderIds: readonly string[], offered: readonly OfferedStrategy[]): string {
  const prompt = createHash("sha256").update(COMMANDER_READ_SYSTEM).digest("hex").slice(0, 12);
  return `${[...commanderIds].sort().join("+")}|${offered.map((o) => o.key).sort().join(",")}|${prompt}`;
}

export type CachedRead = { read: CommanderRead; billed: Billed | null; cached: boolean };

export type ReadCacheDeps = {
  load?: (key: string) => Promise<CommanderRead | null>;
  save?: (key: string, read: CommanderRead, model: string) => Promise<void>;
};

const liveLoad = async (key: string): Promise<CommanderRead | null> => {
  const [row] = await db.select({ read: commanderReads.read }).from(commanderReads).where(eq(commanderReads.key, key)).limit(1);
  return row?.read ?? null;
};
const liveSave = async (key: string, read: CommanderRead, model: string): Promise<void> => {
  await db.insert(commanderReads).values({ key, read, model }).onConflictDoNothing();
};

/**
 * The cached read, or null before any call when it is not cached and `mayCall` is false (the Strategy step past its daily count).
 * A fresh read is saved only when it names a theme: an empty one is a failed read, not an answer to keep. Throws when the call
 * fails; the caller decides what that means (the sheet: the single pick; the run: the draft goes on without a read).
 */
export async function cachedCommanderRead(
  commanders: readonly Commander[], offered: readonly OfferedStrategy[], call: ReadCaller, model: string,
  opts: { mayCall?: () => Promise<boolean> } & ReadCacheDeps = {},
): Promise<CachedRead | null> {
  const key = commanderReadKey(commanders.map((c) => c.oracleId), offered);
  const hit = await (opts.load ?? liveLoad)(key).catch(() => null);
  if (hit) return { read: hit, billed: null, cached: true };
  if (opts.mayCall && !(await opts.mayCall())) return null;
  const out = await call(buildCommanderReadPrompt(commanders, offered));
  const billed: Billed | null = out.usage ? { model, usage: out.usage, step: "read", effort: null } : null;
  if (!out.ok) throw Object.assign(new Error(`commander read failed: ${out.errorClass}`), { billed });
  const read = cleanRead(out.value, new Set(offered.map((o) => o.key)));
  if (read.themes.length > 0) await (opts.save ?? liveSave)(key, read, model).catch((err) => console.warn("commander read not cached", err));
  return { read, billed, cached: false };
}
