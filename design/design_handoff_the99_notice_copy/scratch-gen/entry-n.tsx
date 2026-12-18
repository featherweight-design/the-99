import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { NoticesBody } from "@/components/decks/notices-body";
import { BracketStep } from "@/components/decks/precons/upgrade/pick-steps";
import { GuidedSheet } from "@/components/decks/guided/guided-sheet";
import { RULES_CHANGES } from "@/lib/bracket/rules-version";

const FIX: any = (window as any).FIX;
const at = new Date("2026-12-17T15:00:00Z");
const R = RULES_CHANGES[2];
const rulesItem = (applied: boolean): any => ({ kind: "data", seq: 40, group: "rules", direction: "moved", cards: [], detail: { rule: R.rule, reads: R.reads, rulesVersion: 2 }, publishedAt: at, applied });
const gcItem: any = { kind: "data", seq: 41, group: "gameChangers", direction: "added", cards: [{ oracleId: "ent", name: "Entomb", imageUri: null }], detail: {}, publishedAt: new Date("2026-12-10T15:00:00Z") };
const base = (groups: any[], analyzed = "2026-10-10T15:00:00Z"): any => ({ analyzedAt: new Date(analyzed), readingStale: false, groups, dataCount: groups.length, dataUnread: groups.length, violationCount: 0, violationsUnread: false, readMarks: { seq: 41, violations: [] } });
const STATES: Record<string, any> = {
  applied: base([{ group: "rules", items: [rulesItem(true)] }]),
  pending: base([{ group: "rules", items: [rulesItem(false)] }]),
  mixed: base([{ group: "gameChangers", items: [gcItem] }, { group: "rules", items: [rulesItem(true)] }]),
  empty: base([], "2026-12-18T13:40:00Z"),
};
const strategies: any[] = [{ key: "ninjas", label: "Ninjas", blurb: "Unblocked attackers swap in bigger threats.", source: "edhrec", backingIds: [], backing: [{ oracleId: "a", name: "Ingenious Infiltrator" }, { oracleId: "b", name: "Silver-Fur Master" }] }];

function Body() {
  const v = FIX.view;
  if (v === "notices") return (
    <NoticesBody notices={STATES[FIX.state]} deckName="Yuriko" commanders={{ names: ["Yuriko, the Tiger's Shadow"], identity: ["U", "B"] }}
      foot={{ kind: "reanalyze", busy: false, failed: null, onPress: () => {} }} onClose={() => {}} />
  );
  if (v === "precon") return <div className="mx-auto max-w-[760px] p-[20px]"><BracketStep boxBracket={2} picked={3 as any} onPick={() => {}} /></div>;
  if (v === "guided") return (
    <GuidedSheet commanderName="Yuriko" deckName="Yuriko" strategies={strategies}
      carry={{ strategyKey: "ninjas", bracket: 3, poolMode: null, budgetCents: null, kept: [], direction: null } as any}
      extraKept={[]} keeps={[]} pending={false} onConfirm={() => {}} onClose={() => {}} />
  );
  return null;
}
createRoot(document.getElementById("root")!).render(<CardDetailProvider fetchCard={async () => null}><Body /></CardDetailProvider>);
