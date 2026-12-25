/** THROWAWAY (never merged): builds a few less obvious strategies through the guided build on staging's eval account. Logs carry counts; decks leave sealed. */
import { createCipheriv, createDecipheriv, createPublicKey, publicEncrypt, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

import type { GuidedCase } from "./cases.mjs";
import { openGuidedApp, type CallUsage } from "./app.mjs";

/** This test's own cap; PRIOR_USD is what earlier dispatches of this script spent, WORST_USD one run's ceiling. */
const CAP_USD = 4.7;
const PRIOR_USD = 1.57;
const WORST_USD = 2.54;

const openKey = Buffer.from(JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH!, "utf8")).inputs.open, "base64");
const blob = readFileSync("docs/superpowers/eval/idea-builds.enc");
const dec = createDecipheriv("aes-256-gcm", openKey, blob.subarray(0, 12));
dec.setAuthTag(blob.subarray(-16));
const cases = JSON.parse(Buffer.concat([dec.update(blob.subarray(12, -16)), dec.final()]).toString("utf8")) as (GuidedCase & { keep: string[] })[];
const sealKey = createPublicKey(Buffer.from(process.env.SEAL!, "base64").toString("utf8"));

function seal(row: unknown) {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(row))), c.final()]);
  console.log(`sealed: ${[publicEncrypt({ key: sealKey, oaepHash: "sha256" }, key), iv, c.getAuthTag(), body].map((p) => p.toString("base64")).join(".")}`);
}

async function main() {
  const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
  const app = await openGuidedApp({ url: process.env.EVAL_DATABASE_URL!, userId: process.env.EVAL_GUIDED_USER_ID!, parkUserId: process.env.EVAL_GUIDED_PARK_USER_ID! });
  let spent = PRIOR_USD;
  for (const [i, c] of cases.entries()) {
    if (only.length > 0 && !only.includes(c.id)) continue;
    if (spent + WORST_USD > CAP_USD) {
      console.log(`stopped before ${i + 1}: $${spent.toFixed(2)} spent of $${CAP_USD}`);
      break;
    }
    const calls: CallUsage[] = [];
    try {
      const out = await app.runOne(c, "cap", true, 0, calls, process.env.ARM !== "lead", { draft: "claude-opus-5-5", critic: "claude-sonnet-5-5", trim: { draftEffort: "low", reasonWords: 12, keySentences: true } });
      seal({ case: c, out });
      console.log(`${i + 1}: ${out.begin} ${out.facts?.status} cards ${out.facts?.cards.length} pool ${out.v2?.poolSize} failed ${out.v2?.failed ?? "no"} bracket ${out.facts?.bracketAfter} raised ${out.bracketRaisedFrom ?? "no"}`);
    } catch (err) {
      console.log(`${i + 1}: threw ${(err as Error).name}`);
    }
    const usd = calls.reduce((n, x) => n + x.usd, 0);
    spent += usd;
    console.log(`${i + 1}: $${usd.toFixed(3)}, total $${spent.toFixed(2)}`);
  }
  await app.close();
}

await main();
