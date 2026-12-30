// Every number and name the legal pages state, pinned to the code that makes it true (launch epic B1, plan B1.4). A fact
// that drifts fails here instead of going quietly false. Where the text is built FROM the constant, the test also asserts
// the rendered words, so a template edit cannot detach them.
import { readFileSync } from "node:fs";
import { missingNamedFiles } from "../../../../scripts/lib/named-files.mjs";
import { describe, expect, it } from "vitest";
import { creditsPageCopy } from "../credits-page";
import { HISTORY_RETENTION_DAYS } from "../../collection/retention";
import { ANON_REPORT_RETENTION_DAYS } from "../../feedback/purge";
import { LAUNCH_LIST_RETENTION_DAYS } from "../../flyer/launch-purge";
import { FLYER_HOLD_MS, FLYER_PROVEN_HOLD_MS } from "../../flyer/rules";
import { HOLD_MS } from "../../invites/rules";
import { PAID_DAILY_LIMIT, WEEKLY_FREE_CREDITS } from "../../model/allowance-rule";
import { PACKS } from "../../payments/packs";
import { REWARD_WELCOME_UNITS, WELCOME_DAYS, WELCOME_UNITS } from "../../payments/welcome";
import { RETAIN_MS } from "../../rate/rules";
import { privacyDoc } from "./privacy";
import { type LegalBlock, type LegalDoc } from "./shared";
import { aiUseDoc } from "./ai-use";
import { OPEN_TERMS, REWARD_TERMS, openTerms, rewardTerms, termsDoc } from "./terms";

const flat = (doc: LegalDoc) =>
  [...doc.intro, ...doc.sections.flatMap((s) => [...s.blocks])]
    .flatMap((b: LegalBlock) => (b.kind === "p" ? [`${b.lead ?? ""} ${b.text}`] : [...(b.kind === "stand" ? [b.line] : []), ...b.items.map((i) => `${i.lead ?? ""} ${i.text}`)]))
    .join("\n");
const privacy = flat(privacyDoc);
const terms = flat(termsDoc);

const privacySources = [
  ["Clerk", "src/lib/invites/clerk.ts"],
  ["Stripe", "src/lib/payments/stripe.ts"],
  ["Resend", "src/lib/invites/mail.ts"],
  ["Anthropic", "src/lib/model/client.ts"],
  ["jsDelivr", "src/lib/scan/models.ts"],
  ["Hugging Face", "src/lib/scan/models.ts"],
] as const;

// Every code file a fact below is pinned to. A moved file fails here by name, not as a raw ENOENT inside one `it`.
const FACT_FILES = [
  "src/lib/cards/mana-sprite.ts",
  "src/lib/payments/reverse.ts",
  "src/lib/payments/refund-rule.ts",
  "src/lib/payments/checkout.ts",
  "src/lib/payments/blocked.ts",
  "src/lib/payments/clear-block.ts",
  "src/lib/rate/rules.ts",
  "src/lib/rate/anon.ts",
  ...new Set(privacySources.map(([, file]) => file)),
];

describe("the files the facts are pinned to", () => {
  it("all still exist", () => {
    expect(missingNamedFiles("legal-facts", "FACT_FILES", FACT_FILES)).toEqual([]);
  });
});

describe("the numbers", () => {
  it("states the invite hold as the code holds it", () => {
    expect(HOLD_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(privacy).toContain("An invite is valid for up to 7 days");
  });

  it("states the flyer hold as the claim holds it", () => {
    expect([FLYER_HOLD_MS, FLYER_PROVEN_HOLD_MS]).toEqual([10 * 60 * 1000, 60 * 60 * 1000]);
    expect(privacy).toContain("hold the email you type for 10 minutes while you finish, or up to an hour once you have entered the emailed code");
    expect(LAUNCH_LIST_RETENTION_DAYS).toBe(30);
    expect(privacy).toContain(`delete all three ${LAUNCH_LIST_RETENTION_DAYS} days after the launch date`);
    expect(privacy).toContain("the hourly cleanup erases it after the hold ends");
    expect(privacy).toContain("Clerk holds the address as an invitation until that cleanup cancels it");
  });

  it("states how long a report sent without an account is kept, and who reads reports", () => {
    expect(ANON_REPORT_RETENTION_DAYS).toBe(90);
    expect(privacy).toContain(`A report sent without an account has no account ID, and we delete it after ${ANON_REPORT_RETENTION_DAYS} days`);
    expect(privacy).toContain("(its path only, never a link token)");
    expect(privacy).toContain("Only the person running The 99 reads reports and\u00a0check-ins");
  });

  it("states the welcome grant and the pack as the ledger grants them", () => {
    expect(terms).toContain(`New accounts get ${WELCOME_UNITS} welcome credits, which expire ${WELCOME_DAYS} days`);
    expect([WELCOME_UNITS, WELCOME_DAYS]).toEqual([15, 30]);
    expect(terms).toContain(`A pack is ${PACKS.pack40.units} credits for $${PACKS.pack40.priceCents / 100}`);
    expect([PACKS.pack40.units, PACKS.pack40.priceCents]).toEqual([40, 500]);
  });

  it("states the daily paid limit as the allowance rule holds it", () => {
    expect(terms).toContain(`share one daily limit on how many you can spend, ${PAID_DAILY_LIMIT} a day unless your account has a different one`);
    expect(PAID_DAILY_LIMIT).toBe(20);
  });
});

describe("the words", () => {
  it("states the undo window as the history retention holds it", () => {
    expect(HISTORY_RETENTION_DAYS).toBe(90);
    expect(privacy).toContain(`kept as history for ${HISTORY_RETENTION_DAYS} days`);
  });

  it("names card images, not mana symbols, as what Scryfall serves to the browser", () => {
    expect(privacy).toContain("card images load straight from Scryfall");
    expect(privacy).not.toMatch(/mana symbols load/);
    expect(readFileSync("src/lib/cards/mana-sprite.ts", "utf8")).toContain("`/mana/${manaSpriteFile(");
  });

  it("names one support address, the one /credits uses", () => {
    expect(creditsPageCopy.supportEmail).toBe("support@the-99.dev");
    const all = `${privacy}\n${terms}`;
    expect(all).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  it("composes the refund paragraph from the Credits page's own parts", () => {
    expect(terms).toContain(`${creditsPageCopy.refunds.before}{email}${creditsPageCopy.refunds.after}`);
  });

  it("states refunds and disputes as K2 does them (reverse.ts, createPackCheckout)", () => {
    expect(terms).toContain("we take back the credits from that payment that you haven’t spent");
    expect(terms).toContain("A dispute also pauses buying on the account until we lift the pause.");
    // The rules the sentences describe: a refund or lost dispute revokes the unspent part, a won dispute gives back what it took,
    // and an opened or lost dispute blocks buying until an admin lifts it (`purchaseBlocked`, enforced where a Session is made;
    // lifted by Let them buy, `clearPurchaseBlock`).
    const reverse = readFileSync("src/lib/payments/reverse.ts", "utf8");
    expect(reverse).toContain("purchase block");
    const rule = readFileSync("src/lib/payments/refund-rule.ts", "utf8");
    expect(rule).toMatch(/kind: "restore"/);
    expect(readFileSync("src/lib/payments/checkout.ts", "utf8")).toContain("purchaseBlocked(");
    expect(readFileSync("src/lib/payments/blocked.ts", "utf8")).toContain("Cleared by an admin's");
    expect(readFileSync("src/lib/payments/clear-block.ts", "utf8")).toContain("purchase_block_cleared");
  });

  it("says US cards the way Checkout does", () => {
    expect(JSON.stringify(creditsPageCopy)).toContain("US cards");
    expect(terms).toContain("takes US cards only");
  });

  it("states the 18-or-older line and invite-only on both pages (rulings L11 and L2: no code source)", () => {
    expect(privacy).toContain("You need to be 18 or older");
    expect(terms).toContain("You need to be 18 or older");
    expect(terms).toContain("invite-only");
  });

  it("describes the anonymous counter as held briefly and cleared as later visits are counted, never as an hour's keep", () => {
    // Hourly buckets keep their rows an hour (RETAIN_MS) and a daily bucket a day (`retainMs`), so the page promises neither figure.
    expect(RETAIN_MS).toBe(60 * 60 * 1000);
    expect(privacy).toContain("Scrambled is not anonymous");
    expect(privacy).toContain("The count is cleared out as later visits are counted");
    expect(`${privacy}\n${terms}`).not.toMatch(/kept for up to an hour|deleted after an hour|swept hourly|rate_hits/i);
    expect(privacy).toContain("Its form is counted the same way as the sign-up form");
    expect(privacy).toContain("the report form counts reports per visitor the same way as the sign-up form");
    const rules = readFileSync("src/lib/rate/rules.ts", "utf8");
    expect(rules).toContain('"launch-list"');
    expect(rules).toContain('"report-anon"');
    expect(readFileSync("src/lib/rate/anon.ts", "utf8")).toContain("observeAnonymousHit");
  });

  it("does not repeat the Fan Content passages inside the Terms (the notice carries them)", () => {
    expect(terms).not.toMatch(/Fan Content|Wizards of the Coast/);
    expect(termsDoc.sections.map((s) => s.title)).not.toContain("Card content");
  });
});

describe("the processors", () => {
  it("names each processor the code calls, and the code still calls it", () => {
    for (const [name, file] of privacySources) {
      expect(privacy, name).toContain(name);
      const src = readFileSync(file, "utf8").toLowerCase();
      const probe = name === "Hugging Face" ? "huggingface" : name === "Anthropic" ? "anthropic" : name.toLowerCase();
      expect(src, `${name} in ${file}`).toContain(probe);
    }
    for (const name of ["Neon", "Vercel", "Scryfall", "Mana Pool", "Commander Spellbook", "EDHREC", "MTGJSON"]) expect(privacy, name).toContain(name);
  });
});

describe("the style", () => {
  it("has no em dash and no British spelling", () => {
    for (const text of [privacy, terms, flat(aiUseDoc)]) {
      expect(text).not.toContain("—");
      expect(text).not.toMatch(/\b(colour|organis(e|ed|ation)|behaviour|licence|cancelled|catalogue)\b/i);
    }
  });
});

describe("the Terms once anyone can make an account", () => {
  it("changes its two sections and its day, and nothing else", () => {
    const open = openTerms();
    const changed = open.sections.filter((s, i) => JSON.stringify(s) !== JSON.stringify(termsDoc.sections[i])).map((s) => s.id);
    expect(changed.sort()).toEqual(Object.keys(OPEN_TERMS).sort());
    expect(open.updated).not.toBe(termsDoc.updated);
    expect(JSON.stringify(open)).not.toContain("invite");
  });
});

describe("the Terms with reward credits", () => {
  it("replaces its three credits lines, on either Terms, and nothing else", () => {
    for (const base of [termsDoc, openTerms()]) {
      const doc = rewardTerms(base);
      const changed = doc.sections.filter((x, i) => JSON.stringify(x) !== JSON.stringify(base.sections[i]));
      expect(changed).toHaveLength(1);
      const text = JSON.stringify(doc);
      for (const [opening, lines] of REWARD_TERMS) {
        expect(JSON.stringify(base)).toContain(opening);
        for (const line of lines) expect(text).toContain(line);
      }
      expect(text).toContain(`New accounts get ${REWARD_WELCOME_UNITS} welcome credits, which expire ${WELCOME_DAYS} days`);
            expect(text).toContain(`${WEEKLY_FREE_CREDITS} free credits a week`);
      expect(text).not.toContain(`${WELCOME_UNITS} welcome credits`);
    }
  });
});
