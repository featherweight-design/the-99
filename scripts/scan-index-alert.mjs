// The Scan index workflow's failure notice (`.github/workflows/scan-index.yml`): one Sentry error naming the target and the
// run, sent with a plain `fetch` of an envelope like the synthetic probe's (`lib/synthetic-probe-lib.mjs`). The job going red
// emails already; this puts the failure where the app's other errors are. Without `SENTRY_DSN` it only says so and exits 0:
// a notice that cannot be sent never hides the failure it reports.
//   TARGET=production RUN_URL=https://github.com/... SENTRY_DSN=... node scripts/scan-index-alert.mjs
import { randomBytes } from "node:crypto";
import { envelopeUrl, parseDsn } from "./lib/synthetic-probe-lib.mjs";

const target = process.env.TARGET === "production" ? "production" : "staging";
const runUrl = /^https:\/\/github\.com\/[\w./-]+$/.test(process.env.RUN_URL ?? "") ? process.env.RUN_URL : "";
const dsn = parseDsn(process.env.SENTRY_DSN);
if (!dsn) {
  console.log("::warning::no SENTRY_DSN on this environment, so no Sentry notice was sent; the red job is the only signal");
  process.exit(0);
}
const eventId = randomBytes(16).toString("hex");
const now = Date.now();
const event = {
  event_id: eventId,
  timestamp: Math.floor(now / 1000),
  platform: "javascript",
  level: "error",
  logger: "scan-index",
  message: `Scan index run failed on ${target}`,
  environment: target,
  tags: { site: "scan-index", target },
  extra: { run: runUrl },
};
const body = JSON.stringify(event);
const envelope = [
  JSON.stringify({ event_id: eventId, sent_at: new Date(now).toISOString() }),
  JSON.stringify({ type: "event", length: Buffer.byteLength(body) }),
  body,
].join("\n");
try {
  const res = await fetch(envelopeUrl(dsn), { method: "POST", body: envelope, headers: { "Content-Type": "application/x-sentry-envelope" } });
  console.log(`sentry: ${res.status}`);
} catch {
  console.log("sentry: could not report");
}
