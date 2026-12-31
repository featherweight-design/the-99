/**
 * Every app switch the admin can override (admin plan, PR 4; brief, rulings 1 and 2). A switch is decided by
 * `flag_overrides` alone (flags-in-DB plan PR 2): its app-wide row is its default, and with no row it takes its compiled
 * fallback. A name here is the old variable's own, so a resolved env carries it under that key, which is what every flag
 * function reads.
 *
 * The list is CLOSED: `flag_overrides.switch` is checked against it by constraint, and
 * `registry.test.ts` fails when `src/` reads an `*_ENABLED` variable this list does not name, or
 * names one nothing reads.
 *
 * `kind`:
 * - `feature`: a surface a reader sees. Overridable app-wide, per group and per account.
 * - `model`: as `feature`, and turning it on changes what a reader can spend model calls on (Upgrade this precon
 *   opens its own credit; Suggested changes v2 was one until its switch retired, 2026-12-21).
 *   The Switches list marks it; the confirm fires on the capabilities a write raises, not on this tag.
 *   `flags.test.ts` holds the tag to exactly that.
 * - `plumbing`: infrastructure, or a surface no friend tries on its own. App-wide only: an account or group
 *   override of one is ignored by the resolver, so no reader runs on different plumbing.
 *
 * `defaultOn`: on with no row, and the one switch whose variable still counts: `false` or `off` stops it above every row
 * (`switchDefaultsOn`, `envStops` in `resolve.ts`). Only the model-call kill switch: a deployment that forgets the
 * variable, or a database that is down, must keep serving model calls, and Hugh can still stop them by redeploy.
 *
 * `fallback`: `"on"` where a switch with no row is on (`switchFallbackOn`); every other non-`defaultOn` switch is off.
 * No other switch reads its variable: the app-wide row is its default and `killed` its kill.
 *
 * `needs`: the parent a compound switch's flag function also checks (`welcomeCreditsEnabled` asks
 * `paymentsEnabled`). The flag functions decide; this records it for the admin, and
 * `flags.test.ts` fails when the two disagree.
 *
 * Client-safe: no imports.
 */
export type SwitchKind = "feature" | "model" | "plumbing";

export const FLAGS = [
  { name: "ANNOUNCEMENTS_ENABLED", kind: "feature" },
  // Import a deck from its Archidekt link (`lib/archidekt/flag.ts`). Killing it is how the app stops asking Archidekt for anything.
  { name: "ARCHIDEKT_LINKS_ENABLED", kind: "feature" },
  // Collection's tiles and rows show the same facts on every sort, and card details the date added (`lib/collection/same-info-flag.ts`).
  { name: "COLLECTION_SAME_INFO_ENABLED", kind: "feature" },
  // Feature posts (`/new`): the pages about The 99's own big features, Home's card about the newest and About's row. A feature, so Hugh
  // reads and rewrites them on his account first.
  { name: "FEATURE_POSTS_ENABLED", kind: "feature" },
  { name: "FEEDBACK_ENABLED", kind: "feature" },
  { name: "FLYER_TRIAL_ENABLED", kind: "feature" },
  // Guided build v2 (plan phase P4): the Guided build drafts the deck instead of sharpening the free fill. A feature, so Hugh
  // has it on his account first; it raises
  // no capability of its own, since the Guided build it switches rides its parent.
  { name: "GUIDED_V2_ENABLED", kind: "feature", needs: "PRECON_UPGRADE_ENABLED" },
  // How this deck wins: the question before Analyze. The full Overview's section and its note join it; until they do it stays off, since nothing else edits an answer once the deck is analyzed. A feature, so Hugh has it on his
  // account first.
  { name: "HOW_DECK_WINS_ENABLED", kind: "feature" },
  { name: "LIST_CACHE_ENABLED", kind: "plumbing", fallback: "on" },
  // Card of the week (Lore handoff Y0): the public `/lore` pages and the `lore` What's new kind. Plumbing, so app-wide
  // only: the pages are public and decided with no account, and the feed kind must agree with them.
  { name: "LORE_ENABLED", kind: "plumbing" },
  // The model-call kill switch, ON with no row, unlike every other switch (`defaultOn`). The ONE switch still read from
  // the environment (orchestrator ruling, 2026-11-02): it is Hugh's spend emergency stop and must work with the database
  // down, so the variable at `off` or `false` stops it above every row (`envStops`). Without a deploy: the app-wide
  // `killed` row, or an Off row.
  { name: "MODEL_CALLS_ENABLED", kind: "plumbing", defaultOn: true },
  // Decks for your new cards: the page at /collection/new-cards and its two ways in (`lib/new-cards/flag.ts`).
  { name: "NEW_CARDS_ENABLED", kind: "feature" },
  // Open sign-up: anyone makes an account at /sign-up with no invitation. Plumbing, so app-wide only: the visitor has no
  // account to decide it by. Clerk's own restricted mode has to be off as well (`src/lib/sign-up/flag.ts`).
  { name: "OPEN_SIGN_UP_ENABLED", kind: "plumbing" },
  { name: "PAYMENTS_ENABLED", kind: "feature" },
  { name: "PRECON_UPGRADE_ENABLED", kind: "model" },
  { name: "PUSH_ENABLED", kind: "feature" },
  { name: "PUBLIC_DECK_LINKS_ENABLED", kind: "feature" },
  { name: "PUBLIC_LANDING_ENABLED", kind: "plumbing" },
  { name: "PUBLIC_PAGES_ENABLED", kind: "plumbing" },
  // Set release (handoff G4, readiness C6): the release page, the `release` What's new kind, the takeover and the precon
  // buy links. A feature, so a staging tester can have it per account; the admin preview route works either way (R17).
  { name: "RELEASE_ENABLED", kind: "feature" },
  // Reward credits: 3 free credits a week in place of 1 a day, and credits earned by trying features. A feature, so it can be
  // tried per account before launch.
  { name: "REWARD_CREDITS_ENABLED", kind: "feature" },
  { name: "SCAN_LAB_ENABLED", kind: "plumbing" },
  // Precon prices: what a sealed precon costs at the reader's store, and a price alert on it (`lib/precons/price-flag.ts`).
  { name: "PRECON_PRICES_ENABLED", kind: "feature" },
  // The scanner release: a steady screen, prices as cards scan, and Review over the camera (`lib/scan/release-flag.ts`).
  { name: "SCANNER_RELEASE_ENABLED", kind: "feature" },
  // The stack guide: Rules in the life tracker's Menu, The stack on the Rules page, and its page at /new. A feature, so a tester group
  // can have it before everyone.
  { name: "STACK_GUIDE_ENABLED", kind: "feature" },
  // Strategies for this commander: the commander page's section, the strategies in New deck and Guided build, Refine strategy and
  // Suggested changes aimed at one. A feature, so Hugh has it on his account first.
  { name: "STRATEGY_IDEAS_ENABLED", kind: "feature" },
  { name: "WELCOME_CREDITS_ENABLED", kind: "feature", needs: "PAYMENTS_ENABLED" },
] as const satisfies readonly { name: `${string}_ENABLED`; kind: SwitchKind; needs?: `${string}_ENABLED`; defaultOn?: true; fallback?: "on" }[];

export type SwitchName = (typeof FLAGS)[number]["name"];

export const SWITCH_NAMES: readonly SwitchName[] = FLAGS.map((s) => s.name);

const KINDS = new Map<string, SwitchKind>(FLAGS.map((s) => [s.name, s.kind]));

export const switchKind = (name: SwitchName): SwitchKind => KINDS.get(name) as SwitchKind;

const PARENTS = new Map<string, SwitchName>(
  FLAGS.flatMap((s) => ("needs" in s ? [[s.name, s.needs as SwitchName] as const] : [])),
);

/** The parent a compound switch needs, or null. */
export const switchParent = (name: SwitchName): SwitchName | null => PARENTS.get(name) ?? null;

const DEFAULT_ON = new Set<string>(FLAGS.flatMap((s) => ("defaultOn" in s && s.defaultOn ? [s.name] : [])));

/**
 * A switch that is ON while its variable is unset (`MODEL_CALLS_ENABLED`): only `false` or the kill
 * value `off` turns it off. Every other switch is on for the exact string `true` alone. Its flag
 * function decides that way, and `switchBits` reads it the same way, so a page handed the proxy's bits
 * sees the switch on exactly when the flag function would.
 */
export const switchDefaultsOn = (name: SwitchName): boolean => DEFAULT_ON.has(name);

/**
 * The switch whose variable the resolver still reads (`envStops`) and the admin still shows (`switchEnvValues`): the
 * `defaultOn` one, the model-call stop. One predicate, so the two cannot drift.
 */
export const switchReadsEnv = (name: SwitchName): boolean => DEFAULT_ON.has(name);

const FALLBACK_ON = new Set<string>(FLAGS.flatMap((s) => (("defaultOn" in s && s.defaultOn) || ("fallback" in s && s.fallback === "on") ? [s.name] : [])));

/**
 * A switch's compiled answer when no row decides it: no app-wide row, or the override read failed (flags-in-DB plan,
 * "Failure mode"). Off for every switch, so nothing spends, charges or shows on a guess, except the model-call switch
 * (`defaultOn`) and the plumbing whose off state is worse than a stale read: the list cache (`fallback: "on"`, on in
 * production when the env layer went, orchestrator 2026-11-02).
 */
export const switchFallbackOn = (name: SwitchName): boolean => FALLBACK_ON.has(name);

export const isSwitchName = (name: string): name is SwitchName => KINDS.has(name);

/**
 * All features (Hugh, 2026-10-15): one account-scoped row in `flag_overrides` under this reserved name
 * raises every switch in `ALL_FEATURES_RAISES` for that account, so a switch added later is covered by
 * the row already there. Not a registry switch: no variable carries it and no flag function reads it.
 * The resolver applies it below the account's own overrides (an account's explicit Off still wins)
 * and above the group and app-wide rungs; the env kill switch still beats it.
 */
export const ALL_FEATURES = "ALL_FEATURES";
export type OverrideName = SwitchName | typeof ALL_FEATURES;
export const isOverrideName = (name: string): name is OverrideName => name === ALL_FEATURES || isSwitchName(name);

/**
 * What All features raises: every `feature` and `model` switch, and every parent those need, so a raised child is
 * never held off by a parent the account would otherwise lack. Plumbing is never raised (it is app-wide only).
 *
 * There is no list of exceptions (Hugh, 2026-12-31: production flags are on for his account by default). A feature
 * built hidden is on for him the moment it deploys, while its app-wide row keeps it off for everyone else. To turn one
 * off for an account that holds All features, set that account's own Off.
 */
export const ALL_FEATURES_RAISES: ReadonlySet<SwitchName> = (() => {
  const out = new Set<SwitchName>();
  for (const s of FLAGS) {
    if (s.kind === "plumbing") continue;
    for (let n: SwitchName | null = s.name; n && !out.has(n); n = switchParent(n)) out.add(n);
  }
  return out;
})();
