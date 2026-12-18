import { describe, expect, it } from "vitest";
import { ABOUT_RULES, ABOUT_SCREEN_OFF, ABOUT_SECTIONS, diagramColumn, type AboutSection } from "../copy/about-pages";
import { ABOUT_VERSION, type AboutLineSwitch } from "../copy/about";
import { LEGACY_ENTRY_SWITCH } from "./legacy-entry-switch";
import { FLAGS, SWITCH_NAMES } from "../flags/registry";
import { TOOLS } from "../discovery/tools";
import { resolveEnv, type SwitchSnapshot } from "../flags/resolve";
import {
  afterVisit, answeredKeys, heldAnswer, labelKey, resolveDiagram, showMeLabel, ruleKey, seenKeysOf, sentenceKey, unitSeen, unseenUnits, visibleSections, type VisibleSection,
} from "./pages-visible";
import { readerAt as readerAtFloor } from "@/test/about-reader";
import { NEVER_SEEN, type SeenState } from "./visible";

const readerAt = (floor: number, e: NodeJS.ProcessEnv = ALL_ON): SeenState => readerAtFloor(floor, e);

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;
const ALL_ON = env(Object.fromEntries(SWITCH_NAMES.map((n) => [n, "true"])));
const OFF = env({});
// The proxy rule's retired tokens sentence, read from the rule that draws it.
const PROXY_TOKEN_SENTENCE = Object.keys(ABOUT_RULES.proxy.sentences ?? {})[0].trim();
// The credits rule's payments-gated pack sentence, read from the rule that draws it.
const PACK_SENTENCE = Object.entries(ABOUT_RULES.credits.sentences ?? {}).find(([, on]) => on === "PAYMENTS_ENABLED")![0].trim();
// The credits card's Proposed cuts row, read from the card that draws it.
const CUTS_ROW_NAME = (ABOUT_RULES.credits.diagram!.columns[0].parts[3] as { name: string }).name;
const units = (v: readonly VisibleSection[]) => v.flatMap((s) => [...s.labels, ...s.rules]);
const keys = (v: readonly VisibleSection[]) => units(v).map((u) => u.key);

describe("visibleSections", () => {
  // No label is behind a live switch any more: the Analysis tab's, the last, is retired (always on, 2026-11-01).
  it("keeps every section and its retired switches' labels with every switch off, never greyed", () => {
    const off = visibleSections(OFF);
    const analysis = off.find((s) => s.id === "analysis")!;
    expect(analysis.labels.map((l) => l.key)).toContain("decks/analysis/bracket");
    // SWAP_TOOLS_ENABLED is retired (always on): Shopping's limit and stand-ins labels draw whatever the env.
    expect(off.find((s) => s.id === "deck-shopping")!.labels.map((l) => l.key)).toEqual(
      expect.arrayContaining(["shopping/deck-shopping/limit", "shopping/deck-shopping/standins"]),
    );
    // ALL_DECKS_CART_ENABLED and SOCIAL_FRIENDS_ENABLED are retired (always on): the cart's labels, Ask included, draw
    // whatever the env.
    expect(off.find((s) => s.id === "all-decks")!.labels.map((l) => l.key)).toEqual([
      "shopping/all-decks/total", "shopping/all-decks/decks", "shopping/all-decks/views", "shopping/all-decks/ask", "shopping/all-decks/buy",
    ]);
    // NEVER_CUT_ENABLED, DECK_NOTES_ENABLED and DECK_STATS_ENABLED are retired (always on): their labels draw whatever the env.
    expect(off.find((s) => s.id === "your-deck")!.labels.map((l) => l.key)).toContain("decks/your-deck/lock");
    expect(off.find((s) => s.id === "notes")!.labels.map((l) => l.key)).toEqual(["decks/notes/note"]);
    expect(off.find((s) => s.id === "stats")!.labels.map((l) => l.key)).toEqual(["decks/stats/curve"]);
    expect(off.map((s) => s.id)).toEqual(ABOUT_SECTIONS.map((s) => s.id));
  });

  // COLLECTION_EDIT_ENABLED and COLLECTION_SYNC_ENABLED are retired (always on): their sentences always draw, and the
  // negated one never does.
  it("keeps a retired switch's sentences, and never its negated one, whatever the env", () => {
    const replace = (e: NodeJS.ProcessEnv) => visibleSections(e).flatMap((s) => s.rules).find((r) => r.key === "rule/replace")!;
    for (const e of [OFF, ALL_ON]) {
      const text = replace(e).text;
      expect(text).not.toContain("An upload replaces your whole Collection");
      expect(text.startsWith("With Replace")).toBe(true);
      expect(text).toContain("With Add");
      expect(text).toContain("With Sync");
    }
  });

  it("announces a kept positive sentence on its own key, and never a negated one", () => {
    const replace = visibleSections(ALL_ON).flatMap((s) => s.rules).find((r) => r.key === "rule/replace")!;
    expect(replace.sentenceSwitches).toContain("COLLECTION_SYNC_ENABLED");
    const off = visibleSections(OFF).flatMap((s) => s.rules).find((r) => r.key === "rule/replace")!;
    expect(off.sentenceSwitches).toEqual(replace.sentenceSwitches);
  });
});

describe("each sentence follows its own switch", () => {
  const textOf = (e: Record<string, string>, key: string) =>
    units(visibleSections(env(e))).find((u) => u.key === key)?.text;
  it.each([
    ["Ready to build is gone with the feed always on", {}, "home/home/ready", undefined, undefined],
    ["the feed's lead names no kind a switch can hide", {}, "home/whats-new/lead", "You choose what can lead in Settings", "precon"],
    ["the + with scanning (collection edit is retired)", {}, "collection/cards/add", "scan them", undefined],
    // Help me choose's switch is retired (always on): its sentences draw with nothing on, and its kill value hides none.
    ["the place strip with Help me choose, its switch retired", {}, "commanders/for-you/places", "Help me choose asks a few questions", undefined],
    ["the place strip keeps Help me choose with its retired name off", { HELP_ME_CHOOSE_ENABLED: "off" }, "commanders/for-you/places", "Help me choose asks a few questions", undefined],
    // Suggested changes', Proposed cuts' and the Analysis tab's switches are retired (always on): their sentences draw
    // with nothing on, and their names set off hide none.
    ["a game log with Suggested changes, its switch retired", {}, "decks/games/log", "Suggested changes reads your games", undefined],
    ["credits with Suggested changes, its switches retired", { ANALYSIS_TAB_ENABLED: "off", TUNING_ENABLED: "off" }, "rule/credits", "Suggested changes run", undefined],
    ["credits with Proposed cuts, its switches retired", { ANALYSIS_TAB_ENABLED: "off", PROPOSED_CUTS_ENABLED: "off" }, "rule/credits", "So does each Proposed cuts run.", undefined],
    ["credits with the bracket and the Overview, the tab's switch retired", { ANALYSIS_TAB_ENABLED: "off" }, "rule/credits", "Reading a bracket is free. Anything written just for you", undefined],
    ["credits with payments", { PAYMENTS_ENABLED: "true" }, "rule/credits", "Pack and gift credits never expire", undefined],
    ["credits with nothing on", {}, "rule/credits", "An Overview uses one.", PACK_SENTENCE],
    ["a proxy keeps its retired tokens sentence with nothing on", {}, "rule/proxy", PROXY_TOKEN_SENTENCE, undefined],
    ["a fill with Help me choose, its switch retired", {}, "rule/autofill", "any cards will do", undefined],
    ["a fill keeps Help me choose with its retired name off", { HELP_ME_CHOOSE_ENABLED: "off" }, "rule/autofill", "any cards will do", undefined],
    ["friends see the wishlist (its switch and friends' are retired)", {}, "rule/friends-see", "Your wishlist is theirs to read too", undefined],
    ["friends open decks", {}, "rule/friends-see", "can open the decks", "names, status"],
    ["bracket marks are explained with the Analysis tab off, as they are drawn", {}, "decks/your-deck/bracket-marks", "Game Changers", undefined],
  ] as const)("%s", (_name, e, key, has, lacks) => {
    const text = textOf(e as Record<string, string>, key);
    if (has === undefined) {
      expect(text).toBeUndefined();
      return;
    }
    expect(text).toContain(has);
    if (lacks) expect(text).not.toContain(lacks);
  });
});

describe("every gated sentence of a rule is found, word for word, in the rule's text", () => {
  // A key that drifts from its text (a rename of one and not the other) gates nothing, and nothing else would say so.
  it.each(Object.entries(ABOUT_RULES))("%s", (_id, rule) => {
    for (const key of Object.keys(rule.sentences ?? {})) expect(rule.text, key).toContain(key);
  });
});

describe("Suggested changes v2 follows its own switch alone", () => {
  const V1 = "offers up to five cards to add and five to cut";
  const V2 = "asks how many cards to change and what you’re after";
  const OTHER_DECKS = "Include my other decks also offers cards your other decks hold";
  const REFUND = "A Suggested changes run that comes back short gives its credit back too";
  const TWO = "So does each Suggested changes run, or two for more than 10 changes.";
  const textOf = (e: Record<string, string>, key: string) =>
    units(visibleSections(env(e))).find((u) => u.key === key)?.text;
  // Suggested changes' own switch is retired, and so is the Analysis tab's, v2's parent until then: v2 needs nothing else.
  const PARENTS = {};

  it("draws v1's label and no refund sentence with v2 off", () => {
    const label = textOf(PARENTS, "decks/analysis/suggested")!;
    expect(label).toContain(V1);
    expect(label).not.toContain(V2);
    expect(label).not.toContain(OTHER_DECKS);
    expect(label).not.toMatch(/\btwo\b|\b2\b/);
    const credits = textOf(PARENTS, "rule/credits")!;
    expect(credits).toContain("So does each Suggested changes run.");
    expect(credits).not.toContain(TWO);
    expect(credits).not.toContain(REFUND);
  });

  it("draws v2's label and the refund sentence with v2 on", () => {
    const on = { ...PARENTS, SUGGESTED_CHANGES_V2_ENABLED: "true" };
    const label = textOf(on, "decks/analysis/suggested")!;
    expect(label).toContain(V2);
    expect(label).toContain(OTHER_DECKS);
    expect(label).not.toContain(V1);
    // A v2 run of more than 10 changes costs 2 credits (Hugh 2026-10-30).
    expect(label).toContain("Each run uses a credit, or two for more than 10 changes.");
    const credits = textOf(on, "rule/credits")!;
    expect(credits).toContain(REFUND);
    expect(credits).toContain(TWO);
    expect(credits).not.toContain("So does each Suggested changes run.");
  });

  it("draws v2's label and the refund sentence with the retired switches off", () => {
    const e = { ANALYSIS_TAB_ENABLED: "off", TUNING_ENABLED: "off", SUGGESTED_CHANGES_V2_ENABLED: "true" };
    expect(textOf(e, "decks/analysis/suggested")).toContain(V2);
    expect(textOf(e, "rule/credits")).toContain(REFUND);
  });
});

describe("Suggested changes v2's About errata (Small items 6, item 3)", () => {
  // The Analysis tab's switch is retired (always on): nothing else need be set. The credit and pick rules sit on Tuning (B3).
  const PARENTS = {};
  const tuning = (e: Record<string, string>) => visibleSections(env(e)).find((s) => s.id === "tuning")!;
  const creditRows = (e: Record<string, string>) =>
    tuning(e).rules.find((r) => r.key === "rule/credits")!.diagram!.columns
      .flatMap((c) => c.parts)
      .flatMap((p) => (p.part === "row" ? [p.name] : []));

  it("draws the pick card first in Good to know only with v2 on", () => {
    expect(tuning(PARENTS).rules.map((r) => r.key)).not.toContain("rule/pick");
    const on = tuning({ ...PARENTS, SUGGESTED_CHANGES_V2_ENABLED: "true" });
    expect(on.rules[0].key).toBe("rule/pick");
  });

  it("swaps the credits card's empty-handed row for the two v2 rows with v2 on", () => {
    // Look deeper's switch and the Analysis tab's are retired (always on), so it sits in both lists.
    expect(creditRows(PARENTS)).toEqual(["Read the bracket", "Suggested changes run", CUTS_ROW_NAME, "Came back empty-handed"]);
    expect(creditRows({ ...PARENTS, SUGGESTED_CHANGES_V2_ENABLED: "true" }))
      .toEqual(["Read the bracket", "Suggested changes run", CUTS_ROW_NAME, "Came back short or empty", "Short by your price cap"]);
  });

  it("swaps the rows with v2 on whatever the retired switches say: v2 has no parent left", () => {
    const rows = creditRows({ ANALYSIS_TAB_ENABLED: "off", TUNING_ENABLED: "off", SUGGESTED_CHANGES_V2_ENABLED: "true" });
    expect(rows).not.toContain("Came back empty-handed");
    expect(rows).toContain("Came back short or empty");
    expect(rows).toContain("Short by your price cap");
  });

  it("announces the pick card as new when v2 turns on, to a reader who has seen everything else", () => {
    const pick = tuning({ ...PARENTS, SUGGESTED_CHANGES_V2_ENABLED: "true" }).rules[0];
    expect(unitSeen(pick, { version: 999, ids: [] })).toBe(false);
  });
});

describe("every tool's cross-link label", () => {
  /** A switch with every parent it needs, and nothing else on. */
  const withNeeds = (name: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (let n: string | undefined = name; n; n = (FLAGS.find((s) => s.name === n) as { needs?: string } | undefined)?.needs) out[n] = "true";
    return out;
  };

  it.each(TOOLS.map((t) => [t.id, t] as const))("%s has a label the reader is drawn whenever the tool is on", (_id, t) => {
    const envs = [ALL_ON, env(t.switch ? withNeeds(t.switch) : {})];
    for (const e of envs) expect(showMeLabel(t.labels, visibleSections(e)), t.id).not.toBeNull();
  });
});

describe("seen translation", () => {
  it("tells a reader who saw everything at version 16 nothing but version 17's labels, Suggested changes v2's rewrite and the cart's four new labels", () => {
    // The Reference never wrote a v2 id (its entry has no variant), so v2 turning on is told to every reader, this one
    // too (Small items 7 addendum 4). The cart's decks, views, ask and buy have no source, so their switches announce
    // them (Small items 7, item 6); its total is the old `all-decks-cart` entry, met.
    const told = (e: NodeJS.ProcessEnv) => unseenUnits(visibleSections(e), readerAt(16, e)).map((u) => u.key);
    expect(told(ALL_ON)).toEqual([
      // Version 17's new labels (About refresh: the life tracker, tokens, value, the Maybeboard, tags, a friend's page,
      // the Play page and its rule), and the game log's new sentence.
      "home/home/tracker", "collection/cards/file", "collection/cards/tokens", "collection/cards/token-tag", "collection/cards/value",
      "decks/your-deck/by-tag", "decks/your-deck/maybe",
      sentenceKey("decks/analysis/suggested", "SUGGESTED_CHANGES_V2_ENABLED"),
      "decks/games/log",
      // The store choice's sentence on the Shopping total (no reader met a `shopping@STORE_PREFERENCE_ENABLED` id).
      sentenceKey("shopping/deck-shopping/total", "STORE_PREFERENCE_ENABLED"),
      "shopping/all-decks/decks", "shopping/all-decks/views", "shopping/all-decks/ask", "shopping/all-decks/buy",
      "friends/friend/spares", "friends/friend/trade",
      "play/table/life", "play/table/strip", "play/table/sheet", "play/table/undo", "play/table/menu", "play/table/end-turn",
      "rule/this-device", "play/who/friend", "play/who/pod", "play/who/guest", "play/after/undo", "play/after/log", "play/after/rematch",
    ]);
    // Every one rides ALL_DECKS_CART_ENABLED, which is retired (always on): set to off, it hides none of them. Ask also
    // rides SPARE_REQUESTS_ENABLED and SOCIAL_FRIENDS_ENABLED, both retired (always on, `visible.ts`); buy's
    // SHOPPING_MARK_BOUGHT_ENABLED is retired, always on. A label switched off is neither drawn nor told.
    const without = (sw: string) =>
      told(env({ ...(ALL_ON as Record<string, string>), [sw]: "off" })).filter((k) => k.startsWith("shopping/all-decks/"));
    expect(without("SOCIAL_FRIENDS_ENABLED")).toEqual([
      "shopping/all-decks/decks", "shopping/all-decks/views", "shopping/all-decks/ask", "shopping/all-decks/buy",
    ]);
    expect(without("ALL_DECKS_CART_ENABLED")).toEqual([
      "shopping/all-decks/decks", "shopping/all-decks/views", "shopping/all-decks/ask", "shopping/all-decks/buy",
    ]);
  });

  it("tells Suggested changes v2's rewrite as New when its switch turns on, and only then (Small items 7 addendum 4)", () => {
    const v2 = sentenceKey("decks/analysis/suggested", "SUGGESTED_CHANGES_V2_ENABLED");
    const v1On = env({ ...(ALL_ON as Record<string, string>), SUGGESTED_CHANGES_V2_ENABLED: "off" });
    // A reader who met the v1 entry, and has visited Decks since, so its v1 label is seen.
    const met: SeenState = { version: 16, ids: ["suggested-changes", ...seenKeysOf(visibleSections(v1On), "decks")] };
    const told = (e: NodeJS.ProcessEnv) => unseenUnits(visibleSections(e), met).map((u) => u.key);
    expect(told(v1On)).not.toContain(v2);
    expect(told(v1On)).not.toContain("decks/analysis/suggested");
    expect(told(ALL_ON)).toContain(v2);
    // Only the label: the pick rule and the credit sentence it rides with are not told.
    expect(told(ALL_ON).filter((k) => k.includes("SUGGESTED_CHANGES_V2_ENABLED") || k === "rule/pick")).toEqual([v2]);
    // Reading it once settles it.
    const read: SeenState = { ...met, ids: [...met.ids, ...seenKeysOf(visibleSections(ALL_ON), "decks")] };
    expect(unseenUnits(visibleSections(ALL_ON), read).map((u) => u.key)).not.toContain(v2);
  });

  it("tells a reader who only visited /about/decks the v2 label alone, never the pick card it rides", () => {
    const v2 = sentenceKey("decks/analysis/suggested", "SUGGESTED_CHANGES_V2_ENABLED");
    const v1On = env({ ...(ALL_ON as Record<string, string>), SUGGESTED_CHANGES_V2_ENABLED: "off" });
    // Unit keys only: no Reference visit, so no "suggested-changes" id.
    const visited: SeenState = { version: 16, ids: seenKeysOf(visibleSections(v1On), "decks") };
    expect(visited.ids).not.toContain("suggested-changes");
    const told = unseenUnits(visibleSections(ALL_ON), visited).map((u) => u.key);
    expect(told.filter((k) => k.startsWith("decks/") || k === "rule/pick" || k.includes("SUGGESTED_CHANGES_V2_ENABLED"))).toEqual([v2]);
  });

  it("rides only a label that exists", () => {
    const labelKeys = new Set(ABOUT_SECTIONS.flatMap((s) => s.labels.map((l) => labelKey(l))));
    for (const [id, r] of Object.entries(ABOUT_RULES)) if (r.announcedWith) expect(labelKeys, id).toContain(r.announcedWith);
  });

  it("treats a switch on only through an app-wide override as heard, as production resolves it", () => {
    const snapshot: SwitchSnapshot = {
      overrides: [{ switchName: "SUGGESTED_CHANGES_V2_ENABLED", scope: "app", groupId: null, userId: null, value: "on" }],
      groupOf: new Map(),
    };
    // Suggested changes v2's pick card (the Analysis tab's bracket label was the example until its switch retired).
    expect(units(visibleSections(OFF)).find((u) => u.key === "rule/pick")).toBeUndefined();
    const reader = resolveEnv(OFF, snapshot, "u1");
    const visible = visibleSections(reader);
    const limit = units(visible).find((u) => u.key === "rule/pick");
    expect(limit).toBeDefined();
    expect(unitSeen(limit!, readerAt(16, reader))).toBe(true);
    expect(unitSeen(limit!, { version: limit!.since - 1, ids: ["anything"] })).toBe(false);
  });

  it("carries a legacy variant to the sentence it became", () => {
    const visible = visibleSections(ALL_ON);
    const withSync: SeenState = { version: 16, ids: ["upload-choice", "upload-choice@COLLECTION_SYNC_ENABLED"] };
    const withoutSync: SeenState = { version: 16, ids: ["upload-choice"] };
    const sync = sentenceKey("rule/replace", "COLLECTION_SYNC_ENABLED");
    expect(unseenUnits(visible, withSync).map((u) => u.key)).not.toContain(sync);
    expect(unseenUnits(visible, withoutSync).map((u) => u.key)).toContain(sync);
  });

  it("tells a first-run reader nothing, and a written key is seen", () => {
    const visible = visibleSections(ALL_ON);
    expect(unseenUnits(visible, NEVER_SEEN)).toEqual([]);
    const lock = units(visible).find((u) => u.key === "decks/your-deck/lock")!;
    expect(unitSeen(lock, { version: 16, ids: [] })).toBe(false);
    expect(unitSeen(lock, { version: 16, ids: [lock.key] })).toBe(true);
  });

  it("a visit to one page writes that page's keys alone", () => {
    const all = visibleSections(ALL_ON);
    const decks = all.filter((s) => s.area === "decks");
    const written = seenKeysOf(all, "decks");
    expect(written.every((k) => k.startsWith("decks/") || k.startsWith("rule/"))).toBe(true);
    const friendsRules = ABOUT_SECTIONS.filter((s) => s.area === "friends").flatMap((s) => s.rules.map(ruleKey));
    expect(written.some((k) => friendsRules.some((r) => k.startsWith(r)))).toBe(false);
    expect(written).toEqual(expect.arrayContaining(keys(decks)));
  });

  it("tells each new thing once: a new unit carries its sentences, and no key repeats", () => {
    const visible = visibleSections(ALL_ON);
    const fresh: SeenState = { version: 5, ids: ["placeholder"] };
    const told = unseenUnits(visible, fresh).map((u) => u.key);
    expect(new Set(told).size).toBe(told.length);
    expect(told).toContain("rule/friends-see");
    expect(told.filter((k) => k.startsWith("rule/friends-see@"))).toEqual([]);
    const spare: SeenState = { version: 16, ids: ["friend-spares"] };
    expect(unseenUnits(visible, spare).map((u) => u.key)).toContain(sentenceKey("shopping/deck-shopping/spare", "SPARE_REQUESTS_ENABLED"));
    const writes = seenKeysOf(visible, "collection");
    expect(new Set(writes).size).toBe(writes.length);
  });

  it("keeps a label's opening space and drops the one a cut first sentence leaves", () => {
    const noSwitches = visibleSections(OFF);
    const replace = noSwitches.flatMap((s) => s.rules).find((r) => r.key === "rule/replace")!;
    expect(replace.text.startsWith("With Replace")).toBe(true);
    const help = noSwitches.flatMap((s) => s.labels).find((l) => l.key === "collection/cards/tabs")!;
    expect(help.text).toBe(" are your Collection’s tabs. History lists your changes from the last 90 days. Wishlist holds the cards you’re after.");
  });

  it("never lets the floor answer for a unit whose every source was switched", () => {
    const face = units(visibleSections(ALL_ON)).find((u) => u.key === "friends/friends/face")!;
    expect(unitSeen(face, { version: 16, ids: [] })).toBe(false);
    expect(unitSeen(face, { version: 16, ids: ["friends"] })).toBe(true);
  });

  it("announces a new unit's switched sentence when its switch turns on after a visit", () => {
    const base = ABOUT_SECTIONS.find((s) => s.id === "home")!;
    const section = { ...base, labels: [{ ...base.labels[0], id: "fresh", region: "home/home/fresh", rest: " a. b.", flag: null, sentences: { " b.": "PUSH_ENABLED" as const }, since: 16, legacy: [] }] };
    const off = visibleSections(OFF, [section]);
    const seen = { version: 16, ids: seenKeysOf(off, "home") };
    const on = visibleSections(env({ PUSH_ENABLED: "true" }), [section]);
    expect(unseenUnits(on, seen).map((u) => u.key)).toEqual([sentenceKey("home/home/fresh", "PUSH_ENABLED")]);
  });

  // Help me choose's switch is retired (always on): the fill rule's sentence draws with nothing set, under its old key.
  it("keeps a Help me choose acknowledgement for the fill rule's sentence", () => {
    const told = (ids: string[]) => unseenUnits(visibleSections(env({})), { version: 16, ids }).map((u) => u.key);
    expect(told(["x"])).toContain(sentenceKey("rule/autofill", "HELP_ME_CHOOSE_ENABLED"));
    expect(told(["help-me-choose"])).not.toContain(sentenceKey("rule/autofill", "HELP_ME_CHOOSE_ENABLED"));
  });

  it("lets the floor answer for a switched sentence only where it was a switched line of an unswitched entry", () => {
    // Each was a \`captionLineSwitches\` line of the unswitched entry named, shown with it and seen by the floor.
    const floorSeen = new Set([
      "decks/games/log@TUNING_ENABLED", // log-a-game: "reads your games the next time it runs"
      "rule/credits@ANALYSIS_TAB_ENABLED", "rule/credits@TUNING_ENABLED", "rule/credits@PROPOSED_CUTS_ENABLED", // credits
      // Suggested changes v2's new credit sentence: no legacy entry carries its switch, so the floor answers and it is not
      // told as New. The `suggested` label's rewrite is (Small items 7 addendum 4): its legacy carries the switch.
      "rule/credits@SUGGESTED_CHANGES_V2_ENABLED",
    ]);
    const switchOf = LEGACY_ENTRY_SWITCH;
    const units2 = [
      ...ABOUT_SECTIONS.flatMap((s) => s.labels.map((l) => [l.region, l] as const)),
      ...Object.entries(ABOUT_RULES).map(([k, r]) => [`rule/${k}`, r] as const),
    ];
    for (const [key, u] of units2) for (const sw of Object.values(u.sentences ?? {})) {
      // A unit with no source is new, and its sentences are told with it, never seen by the floor (`sentenceSeen`): the
      // cart's views and its By friend clause (Small items 7, item 6).
      if (u.legacy.length === 0) continue;
      for (const one of (Array.isArray(sw) ? sw : [sw]) as string[]) {
        if (one.startsWith("!")) continue;
        const carried = u.legacy.some((id) => id.endsWith(`@${one}`) || switchOf.get(id) === one);
        if (!carried) expect(floorSeen, `${key}@${one}`).toContain(`${key}@${one}`);
      }
    }
  });

  it("announces a new switched label when its switch turns on, whatever the floor", () => {
    const fresh = { key: "x/y/z", since: 16, legacy: [] as string[], switch: "PUSH_ENABLED" as const };
    expect(unitSeen(fresh, { version: 16, ids: ["a"] })).toBe(false);
    expect(unitSeen({ ...fresh, switch: null }, { version: 16, ids: ["a"] })).toBe(true);
  });

  it("introduces a first-run reader on their first visit, then announces only what arrives later", () => {
    const visible = visibleSections(ALL_ON);
    const after = afterVisit(visible, "home", NEVER_SEEN);
    expect(after.version).toBe(ABOUT_VERSION);
    expect(unseenUnits(visible, after)).toEqual([]);
    const later = visibleSections(ALL_ON, ABOUT_SECTIONS.map((s) => s.id !== "home" ? s : {
      ...s, labels: [...s.labels, { ...s.labels[0], id: "later", region: "home/home/later", since: ABOUT_VERSION + 1, legacy: [] }],
    }));
    expect(unseenUnits(later, after).map((u) => u.key)).toEqual(["home/home/later"]);
    const returning: SeenState = { version: 9, ids: ["x"] };
    expect(afterVisit(visible, "home", returning).version).toBe(9);
  });

  it("tells the store sentence only to a reader whose store choice is on, and once (store choice)", () => {
    const total = "shopping/deck-shopping/total";
    const sentence = " Pick another store in Settings and the prices follow.";
    const text = (e: NodeJS.ProcessEnv) => units(visibleSections(e)).find((u) => u.key === total)!.text;
    // Off: the label is drawn without the sentence, and nothing announces it.
    expect(text(OFF)).not.toContain(sentence.trim());
    const offReader = readerAt(16, OFF);
    expect(unseenUnits(visibleSections(OFF), offReader).map((u) => u.key)).not.toContain(sentenceKey(total, "STORE_PREFERENCE_ENABLED"));
    // On: the sentence is drawn and announced to a reader who has already seen the label, on its own key.
    expect(text(ALL_ON)).toContain(sentence.trim());
    const on = visibleSections(ALL_ON);
    const seen: SeenState = { version: 16, ids: [...readerAt(16, OFF).ids, "placeholder"] };
    const told = unseenUnits(on, seen).filter((u) => u.key === sentenceKey(total, "STORE_PREFERENCE_ENABLED"));
    expect(told).toHaveLength(1);
    // Told once: its acknowledgement leaves nothing to announce.
    const after: SeenState = { version: 16, ids: [...seen.ids, ...told[0].ack] };
    expect(unseenUnits(on, after).map((u) => u.key)).not.toContain(sentenceKey(total, "STORE_PREFERENCE_ENABLED"));
  });

  it("acknowledging an announcement leaves nothing of it to announce next", () => {
    const visible = visibleSections(ALL_ON);
    let seen: SeenState = { version: 16, ids: ["placeholder"] };
    const first = unseenUnits(visible, seen);
    const spare = first.find((u) => u.key === "shopping/deck-shopping/spare")!;
    expect(spare.ack).toEqual(["shopping/deck-shopping/spare", sentenceKey("shopping/deck-shopping/spare", "SPARE_REQUESTS_ENABLED")]);
    seen = { version: 16, ids: [...seen.ids, ...first.flatMap((u) => u.ack)] };
    expect(unseenUnits(visible, seen)).toEqual([]);
  });

  it("names every switched legacy entry in some unit, so no announced entry is lost", () => {
    const named = new Set([
      ...ABOUT_SECTIONS.flatMap((s) => s.labels.flatMap((l) => l.legacy)),
      ...Object.values(ABOUT_RULES).flatMap((r) => r.legacy),
    ]);
    const kept = ["upload-choice", "availability", "deck-analysis", "auto-fill", "decklist-marks", "locked-cards", "roles", "versions", "shopping", "friends", "credits", "buying-credits", "statuses", "getting-help"];
    for (const id of kept) expect(named, id).toContain(id);
    expect(labelKey({ region: "home/home/help" })).toBe("home/home/help");
  });
});

describe("a section's sub-line", () => {
  const sub = (e: NodeJS.ProcessEnv, id: string) => visibleSections(e).find((s) => s.id === id)!.sub;
  const off = (...names: string[]) => env({ ...(ALL_ON as Record<string, string>), ...Object.fromEntries(names.map((n) => [n, "off"])) });
  const named = (sw: AboutLineSwitch | null | undefined): string[] =>
    sw == null ? [] : (Array.isArray(sw) ? sw : [sw]).map((one: string) => one.replace(/^!/, ""));
  const positive = (sw: AboutLineSwitch): string[] => (Array.isArray(sw) ? sw : [sw]).filter((one: string) => !one.startsWith("!"));
  /** Every switch a section's words or units hang on: its sub's sentences, its labels and their sentences, its rules. */
  const switchesOfSection = (sec: AboutSection): string[] => [...new Set([
    ...Object.values(sec.subSentences ?? {}).flatMap(named),
    ...sec.labels.flatMap((l) => [...named(l.flag), ...Object.values(l.sentences ?? {}).flatMap(named)]),
    ...sec.rules.flatMap((id) => [...named(ABOUT_RULES[id].flag), ...Object.values(ABOUT_RULES[id].sentences ?? {}).flatMap(named)]),
  ])];
  const sentencesOf = (text: string) => text.split(/(?<=[.?])\s+/).filter(Boolean);

  it("draws one or two sentences under every combination of the switches its sentences name (Small items 3, item 4)", () => {
    // A section whose screen is reached from another names that way in as one more sentence (Small items 7, item 6:
    // Shopping for all decks ends "Open it from the top of Decks.").
    const WAY_IN: Record<string, string> = { "all-decks": " Open it from the top of Decks." };
    for (const sec of ABOUT_SECTIONS) {
      const names = [...new Set(Object.values(sec.subSentences ?? {}).flatMap(named))];
      for (let mask = 0; mask < 2 ** names.length; mask++) {
        const e = off(...names.filter((_, i) => mask & (1 << i)));
        const way = WAY_IN[sec.id];
        const n = sentencesOf(way ? sub(e, sec.id).replace(way.trim(), "") : sub(e, sec.id)).length;
        expect(n, `${sec.id} ${mask}`).toBeGreaterThanOrEqual(1);
        expect(n, `${sec.id} ${mask}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it("names no feature whose switch is off: a section emptied of labels by a switch says only that its screen is off", () => {
    for (const sec of ABOUT_SECTIONS) {
      // With every switch on, every screen is on, and no sub says otherwise.
      expect(sub(ALL_ON, sec.id), sec.id).not.toContain(ABOUT_SCREEN_OFF.trim());
      // A retired switch has no off state of its own to assert: it is gone from the registry.
      for (const sw of switchesOfSection(sec).filter((n) => (SWITCH_NAMES as readonly string[]).includes(n))) {
        const e = off(sw);
        const drawn = visibleSections(e).find((s) => s.id === sec.id)!;
        const text = sub(e, sec.id);
        // No sentence gated on the switch survives it.
        for (const [sentence, gate] of Object.entries(sec.subSentences ?? {})) {
          if (gate && positive(gate).includes(sw)) expect(text, `${sec.id} ${sw}`).not.toContain(sentence.trim());
        }
        // A screen with nothing left to label is off: its sub describes none of it.
        if (drawn.labels.length === 0) expect(text, `${sec.id} ${sw}`).toBe(ABOUT_SCREEN_OFF.trim());
      }
    }
  });

  it("describes each screen whatever its retired switch says, and never says it is off", () => {
    // The Analysis tab's switch is retired (always on, 2026-11-01): its screen is described with the name set off.
    for (const e of [ALL_ON, off("ANALYSIS_TAB_ENABLED"), OFF]) {
      expect(sub(e, "analysis")).toContain("bracket");
      expect(sub(e, "analysis")).not.toContain(ABOUT_SCREEN_OFF.trim());
    }
    // Shopping for all decks is retired (always on): its screen is described whatever the env, never said to be off.
    expect(sub(off("ALL_DECKS_CART_ENABLED"), "all-decks")).toContain("one cart");
    expect(sub(off("ALL_DECKS_CART_ENABLED"), "all-decks")).not.toContain(ABOUT_SCREEN_OFF.trim());
    // So are the swap tools: Shopping's stand-ins sentence draws with their name set off.
    expect(sub(off("SWAP_TOOLS_ENABLED"), "deck-shopping")).toContain("Cheaper stand-ins are a press away.");
    // So is friends.
    expect(sub(off("SOCIAL_FRIENDS_ENABLED"), "friends")).toContain("pods");
    expect(sub(off("SOCIAL_FRIENDS_ENABLED"), "friends")).not.toContain(ABOUT_SCREEN_OFF.trim());
  });

  it("names the tuning tools on Tuning, not Analysis, whatever their retired switches say (tool discovery B3)", () => {
    const named = ABOUT_SECTIONS[9].sub;
    expect(sub(ALL_ON, "tuning")).toBe(named);
    expect(sub(ALL_ON, "analysis")).toBe("Which bracket your deck sits in, and why.");
    expect(sub(off("ANALYSIS_TAB_ENABLED"), "analysis")).toBe("Which bracket your deck sits in, and why.");
    // Suggested changes', Mana Balance's and Proposed cuts' switches are retired, as is the tab's: set to off, they cut nothing.
    for (const sw of ["ANALYSIS_TAB_ENABLED", "TUNING_ENABLED", "MANA_BALANCE_ENABLED", "PROPOSED_CUTS_ENABLED"]) {
      expect(sub(off(sw), "tuning"), sw).toBe(named);
    }
  });

  it("cuts a sentence naming a switched feature while that switch is off, and keeps the rest (Small items 3, item 4)", () => {
    expect(sub(ALL_ON, "all-decks")).toContain("one cart");
    // The way in (Small items 7, item 6) draws with the cart. The cart's switch is retired (always on): set to off,
    // it cuts nothing.
    expect(sub(ALL_ON, "all-decks")).toContain("Open it from the top of Decks.");
    const noCart = env({ ...(ALL_ON as Record<string, string>), ALL_DECKS_CART_ENABLED: "off" });
    expect(sub(noCart, "all-decks")).toBe(sub(ALL_ON, "all-decks"));
    // Stats is retired (always on): its sentences always draw.
    expect(sub(OFF, "stats")).toContain("curve by card type");
    // Collection editing is retired: its sentence always draws.
    expect(sub(OFF, "cards")).toBe(ABOUT_SECTIONS[2].sub);
    // Ready to build is gone (the feed is always on).
    expect(sub(ALL_ON, "home")).not.toContain("best-fit commanders");
    // Only a spare request ever waits on you, so the sentence saying what comes first hangs on spare requests too, which
    // are always on now their switch and friends' are retired.
    expect(sub(ALL_ON, "whats-new")).toContain("Within Today and Earlier, anything waiting on you comes first.");
    expect(sub(OFF, "whats-new")).toContain("Within Today and Earlier, anything waiting on you comes first.");
  });
});

describe("resolveDiagram", () => {
  const parts = (d: ReturnType<typeof resolveDiagram>) =>
    [...(d.head ? diagramColumn(d.head).parts : []), ...d.columns.flatMap((c) => c.parts), ...(d.foot ? diagramColumn(d.foot).parts : [])];
  const rule = (e: NodeJS.ProcessEnv, id: string) => visibleSections(e).flatMap((s) => s.rules).find((r) => r.key === ruleKey(id as never))!;

  it("drops a part, a chip and an emptied column whose switch is off, as a sentence is cut", () => {
    const off = env({ ...(ALL_ON as Record<string, string>), PAYMENTS_ENABLED: "off" });
    const names = (d: ReturnType<typeof resolveDiagram>) =>
      parts(d).flatMap((p) => (p.part === "row" ? [p.name] : p.part === "caption" ? [p.text] : p.part === "chips" ? p.chips.map((c) => c.text) : []));
    // A retired switch's parts draw whatever the env says (the tokens switch is gone).
    expect(names(rule(off, "proxy").diagram!)).toContain("Treasure token");
    expect(rule(off, "proxy").diagram!.foot).not.toEqual([]);
    // A full-column foot keeps its column, its switched parts cut from it.
    const hidden = rule(ALL_ON, "hidden-deck").diagram!.foot;
    expect(hidden && "parts" in hidden ? hidden.w : null).toBe(250);
    expect(names(rule(ALL_ON, "credits").diagram!)).toContain("Suggested changes run");
    // Suggested changes, Proposed cuts and the bracket followed the Analysis tab, whose switch is retired (always on) as
    // their own are: their rows stay with any of those names set off.
    for (const sw of ["TUNING_ENABLED", "PROPOSED_CUTS_ENABLED", "ANALYSIS_TAB_ENABLED"]) {
      const drawn = names(rule(env({ ...(ALL_ON as Record<string, string>), [sw]: "off" }), "credits").diagram!);
      expect(drawn, sw).toContain("Suggested changes run");
      expect(drawn, sw).toContain(CUTS_ROW_NAME);
      expect(drawn, sw).toContain("Read the bracket");
    }
    // The wishlist's switch is retired: its chip draws whatever the env says.
    expect(names(rule(env({ ...(ALL_ON as Record<string, string>), SOCIAL_WISHLIST_ENABLED: "off" }), "friends-see").diagram!)).toContain("Wishlist");
    const emptied = resolveDiagram(
      { kind: "card-row", columns: [{ parts: [{ part: "row", name: "a", flag: "PAYMENTS_ENABLED" }] }, { parts: [{ part: "row", name: "b" }] }] },
      off,
    );
    expect(emptied.columns).toHaveLength(1);
  });

  it("keeps a negated part only while its live switch is off", () => {
    const off = env({ ...(ALL_ON as Record<string, string>), PAYMENTS_ENABLED: "off" });
    const negated = (e: NodeJS.ProcessEnv) => resolveDiagram(
      { kind: "card-row", columns: [{ parts: [{ part: "row", name: "a", flag: "!PAYMENTS_ENABLED" }, { part: "row", name: "b", flag: "PAYMENTS_ENABLED" }] }] },
      e,
    ).columns.flatMap((c) => c.parts).flatMap((p) => (p.part === "row" ? [p.name] : []));
    expect(negated(off)).toEqual(["a"]);
    expect(negated(ALL_ON)).toEqual(["b"]);
  });

  it("never draws a negated part of a retired switch", () => {
    const captions = (e: NodeJS.ProcessEnv) => parts(rule(e, "replace").diagram!).flatMap((p) => (p.part === "caption" ? [p.text] : []));
    for (const e of [OFF, ALL_ON]) {
      expect(captions(e)).toContain((ABOUT_RULES.replace.diagram.columns[0].parts[0] as { text: string }).text);
      expect(captions(e)).not.toContain((ABOUT_RULES.replace.diagram.columns[0].parts[1] as { text: string }).text);
    }
  });
});

// Review rounds 6 and 7: every About write answers from the state it leaves the reader at.
describe("heldAnswer", () => {
  const visible = visibleSections(ALL_ON);
  const [shopping] = seenKeysOf(visible, "shopping");
  const [decks] = seenKeysOf(visible, "decks");

  it("answers a no-write visit with every key the stored state covers, another page's included", () => {
    const seen: SeenState = { version: 1, ids: [shopping] };
    const answer = heldAnswer(visible, seen, null);
    expect(answer).toContain(shopping);
    expect(answer).toEqual(expect.arrayContaining(answeredKeys(visible, seen)));
  });

  it("answers a write with the merged state: held ids, written ids, and the keys the raised floor covers", () => {
    const seen: SeenState = { version: 1, ids: [shopping] };
    const write: SeenState = { version: 9, ids: [decks] };
    const after: SeenState = { version: 9, ids: [shopping, decks] };
    const answer = heldAnswer(visible, seen, write);
    expect(answer).toEqual(expect.arrayContaining([shopping, decks, ...answeredKeys(visible, after)]));
  });

  it("answers nothing for a first-run reader nothing was written for", () => {
    expect(heldAnswer(visible, NEVER_SEEN, null)).toEqual([]);
  });
});

describe("LEGACY_ENTRY_SWITCH", () => {
  const named = new Set([
    ...ABOUT_SECTIONS.flatMap((sec) => sec.labels.flatMap((l) => l.legacy)),
    ...Object.values(ABOUT_RULES).flatMap((r) => r.legacy),
  ]);

  it("holds only ids some unit names", () => {
    for (const id of LEGACY_ENTRY_SWITCH.keys()) expect(named.has(id), `${id} is named by no unit`).toBe(true);
  });

  // A missing row reads as "no switch" with no error, so a unit naming a new legacy id without one would mis-gate.
  it("holds a row for every non-variant id a unit names", () => {
    for (const id of named) if (!id.includes("@")) expect(LEGACY_ENTRY_SWITCH.has(id), `${id} has no row`).toBe(true);
  });
});
