// A backfill that drives the app's own modules on its named target: `src/db` reads DATABASE_URL once, at import, so this
// must be imported after `./env.mjs` (which may load another DATABASE_URL from `.env`) and before anything under `src/`.
// The script still checks the target's `neon.branch_id` before its first read; with no target named, it changes nothing
// and the script refuses.
if (process.env.BACKFILL_TARGET_URL) process.env.DATABASE_URL = process.env.BACKFILL_TARGET_URL;
