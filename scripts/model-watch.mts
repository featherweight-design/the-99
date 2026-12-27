// The weekly AI model check (`.github/workflows/model-watch.yml`). Reads Anthropic's model list and nothing else: no
// message is ever sent, so it spends no tokens. Rules: `scripts/lib/model-watch.mts`. --findings <file> writes them as JSON.
import { appendFileSync, writeFileSync } from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import { requireAnthropic } from "./lib/anthropic-auth.mjs";
import { findings, MODELS_IN_USE, report, type Listed } from "./lib/model-watch.mts";

requireAnthropic("model-watch");
const list: Listed[] = [];
for await (const m of new Anthropic().models.list({ limit: 100 })) list.push(m as unknown as Listed);

const now = new Date();
const found = findings(list, MODELS_IN_USE, now);
const md = report(found, MODELS_IN_USE, now);
console.log(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
const at = process.argv.indexOf("--findings");
if (at > 0) writeFileSync(process.argv[at + 1], JSON.stringify(found));
