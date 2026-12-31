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
  // reads and rewrites them on his account first (All features leaves it out, `ALL_FEATURES_EXCLUDED`).
  { name: "FEATURE_POSTS_ENABLED", kind: "feature" },
  { name: "FEEDBACK_ENABLED", kind: "feature" },
  { name: "FLYER_TRIAL_ENABLED", kind: "feature" },
  // Guided build v2 (plan phase P4): the Guided build drafts the deck instead of sharpening the free fill. A feature, so Hugh
  // can have it on his account first by an account override (All features leaves it out, `ALL_FEATURES_EXCLUDED`); it raises
  // no capability of its own, since the Guided build it switches rides its parent.
  { name: "GUIDED_V2_ENABLED", kind: "feature", needs: "PRECON_UPGRADE_ENABLED" },
  // How this deck wins: the question before Analyze. The full Overview's section and its note join it; until they do it stays off, since nothing else edits an answer once the deck is analyzed. A feature, so Hugh has it on his
  // account first by an account override (All features leaves it out, `ALL_FEATURES_EXCLUDED`).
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
  // tried per account before launch (All features leaves it out, `ALL_FEATURES_EXCLUDED`).
  { name: "REWARD_CREDITS_ENABLED", kind: "feature" },
  { name: "SCAN_LAB_ENABLED", kind: "plumbing" },
  // Precon prices: what a sealed precon costs at the reader's store, and a price alert on it (`lib/precons/price-flag.ts`).
  { name: "PRECON_PRICES_ENABLED", kind: "feature" },
  // The scanner release: a steady screen, prices as cards scan, and Review over the camera (`lib/scan/release-flag.ts`).
  { name: "SCANNER_RELEASE_ENABLED", kind: "feature" },
  // The stack guide: Rules in the life tracker's Menu, The stack on the Rules page, and its page at /new. A feature, so a tester group
  // can have it before everyone (All features leaves it out, `ALL_FEATURES_EXCLUDED`).
  { name: "STACK_GUIDE_ENABLED", kind: "feature" },
  // Strategies for this commander: the commander page's section, the strategies in New deck and Guided build, Refine strategy and
  // Suggested changes aimed at one. A feature, so Hugh has it on his account first (All features leaves it out, `ALL_FEATURES_EXCLUDED`).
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
 * Switches All features leaves to their other rungs, each with the reason: a switch whose surface
 * breaks on a deployment lacking config it needs. A plumbing switch is never raised (it is not a
 * feature a reader tries), so it needs no entry here.
 *
 * Empty as of 2026-10-15, by an audit of every feature and model switch: none breaks without config. It held
 * `SPARE_REQUESTS_ENABLED` from 2026-10-22 until spare requests'
 * close-out (the asks and answers drawn, its About lines shipped; retired since). `NEAR_COMBOS_ENABLED` held it from 2026-10-22 and left it with its
 * About entry (`combos-one-away`) once the deck page and card details drew it.
 * `STRATEGY_FOCUS_ENABLED` left it on 2026-10-22 with Suggested changes aiming at the focus and its About entry (`deck-focus`).
 * `PUSH_ENABLED` held it from 2026-10-22 and left it on 2026-10-23 with its About entry (`push`), once Settings drew the push
 * column and the cron sent. Without the VAPID keys Settings draws no push column and nothing is sent (`pushAvailable`),
 * but the About `push` entry and the `whats-new` key follow the switch alone (`pushEnabled`: `visible.ts` sits on the proxy's
 * path, where the key parsing may not), so they would describe a column that is not there. Both Vercel projects carry the
 * keys (Production scope) and previews are not built, so that only happens on a local server run without them.
 * `SIGNATURE_CARD_ENABLED` held it from 2026-10-27 and left it with the `friends` entry's signature-card caption line (retired since).
 * `FEEDBACK_ENABLED` held it from 2026-10-30 and left it with Report a problem (flyer trial PR 5); the check-in and the
 * Feedback tab follow on the same switch. `FLYER_TRIAL_ENABLED` held it from 2026-10-30 and left it with the `/join`
 * page for a flyer code (PR 3); its admin section follows (PR 4).
 * A switch that joins it carries its reason beside it.
 * The model switches need `ANTHROPIC_API_KEY`, and without it a run ends refused rather than throwing
 * (`src/lib/model/client.ts`, `realMessages`); payment, webhook and cron secrets sit behind no switch;
 * every table a switch reads ships in a migration production applies on deploy.
 */
export const ALL_FEATURES_EXCLUDED: Readonly<Partial<Record<SwitchName, string>>> = {
  // The steady Collection cards joined 2026-12-31 (Hugh: features are built hidden, tried on his account, and released on a Wednesday).
  COLLECTION_SAME_INFO_ENABLED: "is on Hugh's account alone until it is released to everyone on 2027-01-20",
  // Feature posts joined 2026-12-26: their notes are drafts in Hugh's name until he rewrites them.
  FEATURE_POSTS_ENABLED: "carries drafts in Hugh's name, and he is rewriting them before anyone else reads them",
  // Guided build v2 joined 2026-12-21: it charges 3 credits while the shipped Guided copy still says 2, and its wait is not built
  // yet. It is turned on by an account override until both ship.
  GUIDED_V2_ENABLED: "charges 3 credits before the copy and the wait that go with it ship",
  // How this deck wins joined 2026-12-24 (Hugh: hidden for a while, on for his account only).
  HOW_DECK_WINS_ENABLED: "Hugh is testing it on his own account before anyone else sees it",
  // Decks for your new cards joined 2026-12-31 (Hugh: features are built hidden, tried on his account, and released on a Wednesday).
  NEW_CARDS_ENABLED: "is on Hugh's account alone until it is released to everyone on 2027-02-10",
  // Reward credits joined 2026-12-25: a launch-day change (about January 28), turned on app-wide that day.
  REWARD_CREDITS_ENABLED: "changes the account's free credits from daily to weekly, which starts for everyone on launch day",
  // Archidekt links joined 2026-12-31, built hidden like the scanner below.
  ARCHIDEKT_LINKS_ENABLED: "is on Hugh's account alone until it is released to everyone on 2027-02-10",
  // The new scanner joined 2026-12-31 (Hugh: features are built hidden, tried on his account, and released on a Wednesday).
  SCANNER_RELEASE_ENABLED: "is on Hugh's account alone until it is released to everyone on 2027-01-20",
  // Precon prices joined 2026-12-31, released with the scanner.
  PRECON_PRICES_ENABLED: "is on Hugh's account alone until it is released to everyone on 2027-01-20",
  // The stack guide joined 2026-12-30 (Hugh: "significant testing before it releases", a tester group after launch).
  STACK_GUIDE_ENABLED: "is being tested on chosen accounts before anyone else sees it",
  // Strategies for this commander joined 2026-12-26: it lands in pieces, each merged with the switch off, and Hugh tries the whole first.
  STRATEGY_IDEAS_ENABLED: "is still being built, and Hugh is testing it on his own account before anyone else sees it",
  // SUGGESTED_CHANGES_V2_ENABLED left on 2026-10-29 (Hugh: switches are on by default for his account), once
  // its intake, wait, results and apply had shipped; the switch itself retired 2026-12-21.
};

/**
 * What All features raises: every `feature` and `model` switch not excluded, and every parent those
 * need, so a raised child is never held off by a parent the account would otherwise lack.
 */
export const ALL_FEATURES_RAISES: ReadonlySet<SwitchName> = (() => {
  const out = new Set<SwitchName>();
  for (const s of FLAGS) {
    if (s.kind === "plumbing" || s.name in ALL_FEATURES_EXCLUDED) continue;
    for (let n: SwitchName | null = s.name; n && !out.has(n); n = switchParent(n)) out.add(n);
  }
  return out;
})();
