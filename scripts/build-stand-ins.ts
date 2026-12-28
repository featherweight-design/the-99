// Reads each expensive card once and stores its cheaper stand-ins. See scripts/lib/stand-ins-read.ts and docs/agents/stand-ins-read.md.
//
//   pnpm db:build:stand-ins --branch=<br-id> --run=standins-full              dry run: reads, prices, writes nothing
//   pnpm db:build:stand-ins --branch=<br-id> --run=standins-full --spend      sends the next wave, or collects the last one
//   --run=standins-weekly-<ISO week>                                          the weekly check, under its own small cap
//
// NOTHING IS SENT WITHOUT `--spend`. First, and on its own line: src/db reads DATABASE_URL at module scope.
import { requireAnthropic } from "./lib/anthropic-auth.mjs";
import { requireEnv } from "./lib/env.mjs";
requireEnv(["DATABASE_URL"]);
const spend = process.argv.includes("--spend");
if (spend) requireAnthropic("build-stand-ins");
import Anthropic from "@anthropic-ai/sdk";

import { readModelCalls } from "./lib/model-calls-gate.mjs";
import { requireBranch } from "./lib/require-branch.mjs";
import { runStandInsRead, storedCount } from "./lib/stand-ins-read";

// The REAL endpoint: `.env` may point ANTHROPIC_BASE_URL at the local proxy, which has no batches route.
const client = new Anthropic({ baseURL: "https://api.anthropic.com", ...(spend ? {} : { apiKey: "dry-run" }) });

requireBranch(process.env.DATABASE_URL, "build-stand-ins").then(async () => {
  const code = await runStandInsRead({
    client: client.messages.batches,
    runId: process.argv.find((a) => a.startsWith("--run="))?.slice(6) ?? "",
    spend,
    modelCalls: () => readModelCalls(),
  });
  console.log(`${await storedCount()} cards have a stored list`);
  return code;
}).then(
  (code) => { process.exitCode = code; },
  (err) => { console.error(err); process.exit(1); },
);
