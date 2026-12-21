import * as React from "react";
import { createRoot } from "react-dom/client";
import { CartView } from "@/components/decks/cart/cart-view";
import { ProxyListView } from "@/components/decks/proxy-list-view";
import { TuningHistory } from "@/components/decks/tuning-history";
import { HistoryView } from "@/components/decks/precons/upgrade/history-view";
import { ChooseHistory } from "@/components/intake/choose-history";
import { GameMatchups } from "@/components/decks/game-matchups";
import { RecencyBody } from "@/components/decks/lineup/recency-card";
import { ShelfEmpty, UnfiledEmpty } from "@/components/decks/shelf-empty";
import { DecksView } from "@/components/decks/decks-view";
import { CombosView } from "@/components/collection/combos-view";
import { HistoryList } from "@/components/collection/history-list";
import { SetIndexView } from "@/components/sets/set-index-view";
import { FriendsList } from "@/components/social/friends-list";
import { PodsPane } from "@/components/social/pods-pane";
import { FriendDecksTab } from "@/components/social/friend-decks-tab";
import { FriendWishlist } from "@/components/social/friend-wishlist";
import { LoreIndexView } from "@/components/lore/lore-index";
import { ZoneProvider } from "@/components/zone-context";
import { CardSearchRoot } from "@/components/card-search/card-search";
import { HelpRoot } from "@/components/help/help-root";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";

const FIX: any = (window as any).FIX;
const G = globalThis as any;
const W = (FIX.w as number) ?? 390;
G.__WIDE = W >= 768; G.__PATH = FIX.path ?? "/decks";
G.__act = { readTuningHistory: async () => ({ rows: [], nextCursor: null, chips: [] }) };
const noop = () => {};
const NAME: any = "Peter";

class EB extends React.Component<any, { e: any }> {
  state = { e: null as any };
  static getDerivedStateFromError(e: any) { return { e }; }
  render() { return this.state.e ? <pre data-err style={{ color: "red", whiteSpace: "pre-wrap" }}>{String(this.state.e?.stack ?? this.state.e)}</pre> : this.props.children; }
}

const MATCH: any = { games: 4, recorded: 0, commanders: [], identities: [], friends: [] };
const CASES: Record<string, () => React.ReactNode> = {
  cart: () => <CartView cart={{ totalDecks: 6, decks: [], lines: [], priced: true, newestAsOf: null, holders: [] } as any} provenance={null} />,
  proxies: () => <ProxyListView rows={[]} newestAsOf={null} hasDecks hasCollection />,
  proxiesNoDecks: () => <ProxyListView rows={[]} newestAsOf={null} hasDecks={false} hasCollection />,
  tuning: () => <TuningHistory deckId="d1" tools={["suggested", "cuts", "mana"] as any} past={null} onOpenPast={noop} />,
  upgrade: () => <HistoryView panel={{ runs: [] } as any} art={{} as any} onOpen={noop} />,
  hmcView: () => <ChooseHistory initial={{ rows: [], nextCursor: null } as any} layout="view" />,
  hmcColumn: () => <div style={{ width: 300 }}><ChooseHistory initial={{ rows: [], nextCursor: null } as any} layout="column" /></div>,
  matchups: () => <GameMatchups matchups={MATCH} />,
  recency: () => <div className="rounded-[12px] border border-[color:var(--border)] bg-[color:var(--surface)] p-[16px]"><RecencyBody r={{ axis: null, lanes: [], never: [] } as any} total={0} /></div>,
  shelf: () => <ShelfEmpty name="Commander night" onAllDecks={noop} />,
  unfiled: () => <UnfiledEmpty decks={8} folders={3} onAllDecks={noop} />,
  combos: () => <CombosView side="both" onSide={noop} load={{ kind: "ready" } as any} retry={noop} pairs={[]} counts={{ both: { count: 0, floor: false }, one: { count: 0, floor: false } } as any} filtered={false} newVariantId={null} wide={W >= 768} />,
  history: () => <HistoryList initial={[]} nextBefore={null} nowMs={Date.parse("2026-12-20T18:00:00Z")} reachesBack={new Date("2026-09-01")} ship={new Date("2026-09-01")} timeZone="America/Chicago" />,
  sets: () => <SetIndexView sets={[]} cardCount={0} onSearch={async () => []} />,
  friends: () => <FriendsList friends={[]} now={new Date("2026-12-20")} timeZone="America/Chicago" fresh={null as any} removing={null as any} onRemove={noop as any} />,
  pods: () => <PodsPane pods={[]} sharedIds={[]} friends={[{ publicId: "f1", displayName: NAME, commander: null, since: new Date("2026-11-01"), pods: [] } as any]} ruleZero={{ tables: [], now: new Date("2026-12-20") }} />,
  friendDecks: () => <FriendDecksTab name={NAME} decks={[]} />,
  friendWishlist: () => <FriendWishlist name={NAME} friendPublicId="f1" lines={[]} haves={[]} trade={null} />,
  lore: () => <LoreIndexView latest={null} arcs={[]} />,
};

function Page() {
  const c = CASES[FIX.case];
  return (
    <CardSearchRoot userId="u1"><HelpRoot><ZoneProvider zone="America/Chicago"><CardDetailProvider>
      <main className="flex min-h-dvh flex-col bg-[color:var(--bg)]">
        <div data-case="" className={FIX.pad === false ? "" : "px-[16px] py-[20px] md:px-[34px] md:py-[26px]"}><EB>{c ? c() : "no case"}</EB></div>
      </main>
    </CardDetailProvider></ZoneProvider></HelpRoot></CardSearchRoot>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
