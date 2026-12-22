// node scripts/list-code-keys.mjs (part of `pnpm build`); `pnpm check:list-code-keys` in CI
// Writes .generated/list-code-keys.json, the fingerprint of the code behind each cached page, which next.config.ts hands
// to the build (`scripts/lib/list-code-keys.mjs`). Runs before `next build`, after the migrations.
//
// A fingerprint that cannot be computed never stops a release: the file is removed, and every list goes back to being
// filed under its deployment. `--check` is CI's form, which writes nothing and fails instead.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const out = join(process.cwd(), ".generated", "list-code-keys.json");
const check = process.argv.includes("--check");
try {
  // Imported here, so a missing bundler is caught too.
  const { listCodeKeys } = await import("./lib/list-code-keys.mjs");
  const keys = await listCodeKeys({ env: process.env });
  if (!check) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(keys));
  }
  console.log(`list code keys: ${Object.entries(keys).map(([page, key]) => `${page} ${key}`).join(", ")}`);
} catch (error) {
  console.error("list code keys: could not be computed", error);
  if (check) process.exit(1);
  rmSync(out, { force: true });
  console.error("list code keys: every saved list is filed under this deployment instead");
}
