// Fails when a new migration could break the version that is live while it runs, and does not say why that is fine.
// See `scripts/lib/migration-live.mjs` for the rule. Static, no database. A `needs-live` note asks GitHub about the
// commit it names, with GITHUB_TOKEN and GITHUB_REPOSITORY (CI sets both).
//   node scripts/check-migration-live.mjs [--dir <drizzle dir>] [--baseline <number>]
import { auditMigrationLive, LIVE_WINDOW_DAYS } from "./lib/migration-live.mjs";

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i === -1 ? undefined : process.argv[i + 1];
};

async function commitAge(sha) {
  const repo = process.env.GITHUB_REPOSITORY;
  const token = process.env.GITHUB_TOKEN;
  if (!repo || !token) throw new Error(`needs-live ${sha}: set GITHUB_REPOSITORY and GITHUB_TOKEN to check it`);
  const ask = async (path) => {
    const res = await fetch(`https://api.github.com/repos/${repo}/${path}`, { headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" } });
    if (res.status === 404 || res.status === 422) return null;
    if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`);
    return res.json();
  };
  // `ahead` or `identical`: main holds the commit. Anything else is a commit main does not have.
  const compared = await ask(`compare/${sha}...main?per_page=1`);
  if (!compared || !["ahead", "identical"].includes(compared.status)) return null;
  // A squash merge is committed when it is merged, so this is when it reached main.
  return (Date.now() - Date.parse(compared.base_commit.commit.committer.date)) / 86_400_000;
}

const baseline = arg("--baseline");
const problems = await auditMigrationLive(arg("--dir") ?? "drizzle", { commitAge, ...(baseline ? { baseline: Number(baseline) } : {}) });
if (problems.length === 0) {
  console.log("Every new migration leaves the live version working, or says why.");
  process.exit(0);
}
for (const p of problems) console.error(p);
console.error(
  `\n${problems.length} problem(s). Migrations run before their code is live, and an open tab can stay on an old version for ` +
    `two days. Ship the code that stops using the old shape first, then name its commit in the migration ${LIVE_WINDOW_DAYS} days later:\n` +
    `    -- needs-live: <commit sha on main>\nor, when the live version keeps working anyway, say why:\n` +
    `    -- live-safe: <reason>\nHow to choose: docs/agents/ops.md, "A migration meets the live version first".`,
);
process.exit(1);
