import * as React from "react";
import { createRoot } from "react-dom/client";
import { NavRail, MobileHeader, TabBar } from "@/components/shell/nav";
import { NavigationPendingProvider, ShellMain } from "@/components/shell/navigation-pending";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { Dashboard } from "@/components/home/dashboard";
import { AboutIndex, type IndexTile } from "@/components/about/pages/about-index";
import { NoticesBody } from "@/components/decks/notices-body";
import { ABOUT_AREAS, ABOUT_PAGE_STRINGS } from "@/lib/copy/about-pages";
import { visibleSections } from "@/lib/about/pages-visible";
import { pageShotFor } from "@/lib/about/page-shots";
// @ts-ignore proposal-only module (absent on base)
import * as RP from "@/components/about/rules/rules-page";
// @ts-ignore
import * as RE from "@/lib/rules-history/entries";

import { creatorNoteCopy } from "@/lib/copy/discovery";
(creatorNoteCopy as any).face.artCrop = "/art/dogmeat-face.webp";
const FIX: any = (window as any).FIX;
const NOW = new Date("2026-12-18T15:00:00Z");
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const deck = (id: string, name: string, cmd: string, art: string, ci: string[], o: any = {}): any => ({ id, name, createdAt: ago(400), commanderName: cmd, commanderColorIdentity: ci, commanderImageUri: `/art/c-${art}.jpg`, commanderArtCropUri: `/art/a-${art}.jpg`, partnerName: null, partnerColorIdentity: null, folderId: null, folderName: null, built: 99, ownedCount: 93, toBuyCount: 6, unresolvedCount: 0, pendingChanges: 0, versionNumber: 3, lastPlayedAt: null, lastEditedAt: ago(5), inUseElsewhere: 0, proxiedCount: 0, statusPill: "To buy", bracket: { permits: [3], answered: null }, ...o, lastCommittedAt: o.lastEditedAt ?? ago(5) });
const DECKS = [
  deck("d1", "Ashen Banner Parade", "Ashling, the Limitless", "ashling", ["W", "U", "B", "R", "G"]),
  deck("d2", "Giada's Choir", "Giada, Font of Hope", "giada", ["W"], { lastEditedAt: ago(30), statusPill: "Draft", bracket: { permits: [1, 2], answered: null } }),
  deck("d3", "Counting Lands", "Zimone, Mystery Unraveler", "zimone", ["U", "G"], { lastEditedAt: ago(70), toBuyCount: 0, statusPill: "Complete", bracket: { permits: [4, 5], answered: null } }),
  deck("d4", "Crystal Tower", "Y'shtola, Night's Blessed", "yshtola", ["W", "U", "B"], { lastEditedAt: ago(140) }),
  deck("d5", "Tam's Lost Things", "Tam, Mindful First-Year", "tam", ["G", "U"], { lastEditedAt: ago(300) }),
];
const LAUNCH = { kind: "launches", ids: ["rules:2"], launches: [{ key: "rules:2", ack: ["rules:2"], lead: RE.rulesPageCopy?.banner.lead ?? "", text: RE.rulesPageCopy?.banner.text ?? "", href: "/about/rules", leavesAbout: false, icon: null }] } as any;

function tiles(): IndexTile[] {
  const visible = visibleSections({} as any);
  return ABOUT_AREAS.map((a) => {
    const sections = visible.filter((s) => s.area === a.id);
    const first = (width: "phone" | "desktop") => { const c = sections[0]?.captures[width][0]; const s = c ? pageShotFor("amonkhet", width, c) : null; return s ? { src: s.src, w: s.w, h: s.h } : null; };
    return { area: a.id, name: a.name, line: a.line, count: ABOUT_PAGE_STRINGS.indexCount(sections.length, sections.reduce((n, s) => n + s.rules.length, 0)), phone: first("phone"), desktop: first("desktop") };
  });
}

const pub = (h: number) => new Date(NOW.getTime() - h * 3_600_000);
const card = (id: string, name: string, art: string | null = null) => ({ oracleId: id, name, imageUri: art });
const NOTICES: any = {
  analyzedAt: new Date("2026-12-02T15:00:00Z"), readingStale: false, dataCount: 6, dataUnread: 6,
  groups: [
    { group: "gameChangers", items: [
      { kind: "data", seq: 11, group: "gameChangers", direction: "added", cards: [card("ent", "Entomb")], detail: {}, publishedAt: pub(60) },
      { kind: "data", seq: 12, group: "gameChangers", direction: "added", cards: [card("mox", "Mox Amber")], detail: {}, publishedAt: pub(60) },
      { kind: "data", seq: 13, group: "gameChangers", direction: "removed", cards: [card("cs", "Consecrated Sphinx")], detail: {}, publishedAt: pub(60) },
    ] },
    { group: "rules", items: [
      { kind: "data", seq: 20, group: "rules", direction: "moved", cards: [], detail: { rule: "Bracket names", reads: "Exhibition, Battlecruiser, Clash, High-Power and Unlimited." }, publishedAt: pub(2) },
      { kind: "data", seq: 21, group: "rules", direction: "moved", cards: [], detail: { rule: "High-Power", reads: "Up to 6 Game Changers, up to 3 of them fast mana, and no mass land denial." }, publishedAt: pub(2) },
      { kind: "data", seq: 22, group: "rules", direction: "moved", cards: [], detail: { rule: "Two-card combos", reads: "None at Clash and below. A combo puts a deck at High-Power." }, publishedAt: pub(2) },
    ] },
  ],
};

function Body() {
  const v = FIX.view;
  if (v === "home") return (
    <Dashboard stats={{ totalCards: 4492, uniqueCards: 2926 } as any} lastUpdated={new Date("2026-12-17T12:00:00Z")} timeZone="UTC" ready={null as any}
      inUse={new Map()} decks={DECKS} commitments={{ inUse: 488, overCommitted: 0 } as any}
      shopping={{ byDeck: new Map(), total: { copies: 0, cents: 0, pricedCopies: 0 } } as any}
      about={FIX.banner ? LAUNCH : null} arrivals={null} now={NOW.toISOString()} commandersPlace zone="UTC" friends={null} tables={[]} logGames={[]} />
  );
  if (v === "about") return <AboutIndex tiles={tiles()} />;
  if (v === "rules") return <RP.RulesPage moves={FIX.r2 ? [
    { id: "d3", name: "Counting Lands", art: "/art/a-zimone.jpg", from: [4, 5], to: [5] },
    { id: "d4", name: "Crystal Tower", art: "/art/a-yshtola.jpg", from: [3], to: [4, 5] },
    { id: "d2", name: "Giada's Choir", art: "/art/a-giada.jpg", from: [2], to: [1, 2] },
  ] : undefined} />;
  if (v === "notices") return (
    <div className="p-[24px]">
      <NoticesBody notices={NOTICES} deckName="Counting Lands" commanders={{ names: ["Zimone, Mystery Unraveler"], identity: ["U", "G"] }}
        foot={{ kind: "reanalyze", busy: false, failed: null, onPress: () => {} }} onClose={() => {}} />
    </div>
  );
  return null;
}

function App() {
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  if (FIX.bare) return <CardDetailProvider fetchCard={async () => null}><Body /></CardDetailProvider>;
  return (
    <NavigationPendingProvider stall={null}>
      <CardDetailProvider fetchCard={async () => null}>
        <div className="flex min-h-dvh flex-1">
          <NavRail locked={false} openLock={null as any} theme={"amonkhet" as any} credits={null} face={null as any} friendsMoment={false} badges={badges} />
          <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
            <MobileHeader theme={"amonkhet" as any} installed={false} credits={null} face={null as any} />
            <ShellMain className="flex min-w-0 flex-1 flex-col"><Body /></ShellMain>
          </div>
          <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
        </div>
      </CardDetailProvider>
    </NavigationPendingProvider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
