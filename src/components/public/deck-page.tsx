"use client";
// The public deck page (public deck link R1, design round 2026-12-17): what `/d/[token]` draws for anyone, signed in or
// not. The public commander page's shell (`commander-page.tsx`): the top bar, from `lg` a 384px left column (the
// commander, the heading, the commander-page link and the signed-out block) beside the list, and below `lg` one column
// with the card on a band washed in its own art and the signed-out block last. The list is the friend deck page's
// (`friend-deck-view.tsx`): the read-only groups by type, List and Cards, minus everything that reads a visitor (no
// ownership dot, own band, key or shares). Like the friend page, nothing of the owner's money, plans or name is drawn.

import { identityGradient } from "../../lib/cards/gradients";
import { shortName } from "../../lib/cards/short-name";
import { guildLabel } from "../../lib/copy/color-labels";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { preconsCopy } from "../../lib/copy/precons";
import { groupByCardType, type DeckDetailCard } from "../../lib/decks/grouping";
import { isBasicType } from "../../lib/decks/basic-type";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { DecklistGroup } from "../decks/decklist-group";
import { DECK_VIEWS, isDeckView } from "../decks/group-toggle";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { BasicsLine } from "../decks/read-only-list";
import { ReadOnlyCardTile } from "../decks/read-only-card-tile";
import { useStoredView } from "../ui/use-stored-view";
import { ViewToggle } from "../ui/view-toggle";
import { ARROW_CLASS } from "../ui/chevron";
import { PublicCardArt } from "./card-art";
import { commanderPagePath } from "./links";
import { SignedOutBlock } from "./signed-out-block";
import { PublicTopBar } from "./top-bar";

const c = publicDeckCopy.page;
const VIEW_KEY = "the99:public:deckView";

export type PublicDeckCard = Omit<DeckDetailCard, "auto"> & { slug: string };
export type PublicDeck = {
  name: string;
  commanders: (PublicDeckCard & { commanderSlug: string | null })[];
  cards: PublicDeckCard[];
  colorIdentity: string[];
  built: number;
};

const toDetail = (card: PublicDeckCard): DeckDetailCard => ({ ...card, owned: false, auto: false });

function IdentityLine({ identity, count }: { identity: string[]; count: number }) {
  return (
    <div data-testid="public-deck-identity" className="mt-[10px] flex flex-wrap items-center gap-[5px] md:mt-0">
      {identity.map((color) => (
        <span key={color} aria-hidden className="inline-block h-[14px] w-[14px] flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.4)] md:h-[16px] md:w-[16px]" style={{ background: `var(--${color.toLowerCase()})` }} />
      ))}
      <span className={`font-mono text-[12px] text-[color:var(--fg-faint)] ${identity.length > 0 ? "ml-[4px]" : ""}`}>
        {identity.length === 0 ? "Colorless" : guildLabel(identity.map((x) => x.toUpperCase()))} · {c.cards(count)}
      </span>
    </div>
  );
}

export function PublicDeckPage({ deck }: { deck: PublicDeck }) {
  const [storedView, storeView] = useStoredView(VIEW_KEY, isDeckView);
  const view = storedView ?? "list";
  const card = view === "card";
  const head = deck.commanders[0];
  const basics = deck.cards.filter((x) => isBasicType(x.typeLine));
  const listed = deck.cards.filter((x) => !isBasicType(x.typeLine));
  const basicCopies = basics.reduce((n, x) => n + x.quantity, 0);
  const groups = groupByCardType(listed.map(toDetail));
  const siblings = [...deck.commanders.map((x) => x.oracleId), ...groups.flatMap(([, g]) => g.map((x) => x.oracleId))];
  const commanderLine = deck.commanders.map((x) => x.name).join(" + ");
  const faces = head ? head.name.split(" // ").map((name) => ({ name })) : [];

  return (
    <CardDetailProvider>
      <div className="flex min-h-dvh flex-col bg-[color:var(--bg)] text-[color:var(--fg)]">
        <PublicTopBar />
        <main data-testid="public-deck-page" className="flex-1 md:px-[40px] md:pt-[44px] md:pb-[80px]">
          <div className="mx-auto grid max-w-[1320px] grid-cols-1 lg:grid-cols-[384px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-[56px]">
            <div className="flex flex-col md:gap-[14px] lg:col-start-1 lg:row-start-1">
              <div className="relative flex justify-center gap-[12px] overflow-hidden bg-[color:var(--surface-sunken)] pt-[26px] pb-[24px] md:overflow-visible md:bg-transparent md:p-0">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 md:hidden"
                  style={head?.imageUri
                    ? { backgroundImage: `url("${encodeURI(head.imageUri)}")`, backgroundSize: "cover", backgroundPosition: "center", filter: "blur(28px)", transform: "scale(1.25)", opacity: 0.55 }
                    : { background: identityGradient(deck.colorIdentity), opacity: 0.18 }}
                />
                {head?.imageUri ? (
                  <span aria-hidden className="pointer-events-none absolute inset-0 md:hidden" style={{ background: "linear-gradient(180deg, color-mix(in srgb, var(--bg) 0%, transparent) 40%, color-mix(in srgb, var(--bg) 92%, transparent) 100%)" }} />
                ) : null}
                {head ? (
                  <div className="relative flex flex-col items-center">
                    <PublicCardArt name={head.name} faces={faces} imageUri={head.imageUri ?? null} backImageUri={null} colorIdentity={deck.colorIdentity} printing={null} size="commander" />
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col px-[16px] pt-[20px] md:mt-[10px] md:gap-[4px] md:p-0">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{c.kicker}</span>
                <h1 className="m-0 mt-[6px] font-display font-bold text-[24px] leading-[1.15] text-[color:var(--fg)] md:mt-[2px]">{deck.name}</h1>
                <p className="m-0 mt-[6px] text-[13.5px] text-[color:var(--fg-body)] md:mt-0">{commanderLine}</p>
              </div>
              <div className="px-[16px] md:p-0">
                <IdentityLine identity={deck.colorIdentity} count={deck.built + deck.commanders.length} />
              </div>
              {head?.commanderSlug ? (
                <div className="mx-[16px] mt-[10px] border-y border-[color:var(--border)] md:mx-0 md:mt-0 md:border-b-0 md:pt-[4px]">
                  <a href={commanderPagePath(head.commanderSlug)} className="inline-flex min-h-[44px] items-center gap-[8px] text-[14px] font-semibold text-[color:var(--accent-text)] no-underline">
                    {c.asCommander(shortName(head.name))}
                    <span aria-hidden className={ARROW_CLASS}>→</span>
                  </a>
                </div>
              ) : null}
            </div>

            <div data-testid="public-deck-list" className="mt-[22px] flex min-w-0 flex-col px-[16px] md:px-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
              <div className="flex items-center justify-between gap-[12px] pb-[6px]">
                <p className="m-0 min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:hidden">{c.listNotePhone}</p>
                <p className="m-0 hidden min-w-0 font-mono text-[10.5px] text-[color:var(--fg-faint)] md:block">{c.listNote}</p>
                <ViewToggle options={DECK_VIEWS} value={view} onChange={storeView} />
              </div>
              <HoverPreviewProvider className="flex flex-col pt-[8px]">
                <DecklistGroup
                  readOnly
                  stranger
                  deckId=""
                  view={view}
                  label={deck.commanders.length === 1 ? preconsCopy.group.commander : preconsCopy.group.commanders}
                  cards={deck.commanders.map(toDetail)}
                  siblings={siblings}
                  newestAsOf={null}
                />
                {groups.map(([label, group]) => {
                  const lands = label === "Lands";
                  return (
                    <DecklistGroup
                      key={label}
                      readOnly
                      stranger
                      deckId=""
                      view={view}
                      label={label}
                      cards={group}
                      siblings={siblings}
                      note={lands && basicCopies > 0 ? preconsCopy.group.basics(basicCopies) : undefined}
                      noteColor="var(--fg-muted)"
                      newestAsOf={null}
                      footer={lands && basics.length > 0 && !card ? <BasicsLine basics={basics} tag={null} /> : null}
                      footerCount={lands ? basicCopies : 0}
                      cardTail={lands && card ? basics.map((b) => <ReadOnlyCardTile key={b.oracleId} card={toDetail(b)} siblings={siblings} basic={{ arts: 1 }} stranger />) : null}
                    />
                  );
                })}
              </HoverPreviewProvider>
            </div>

            <div className="mt-[30px] px-[16px] pb-[36px] md:p-0 lg:col-start-1 lg:row-start-2 lg:mt-[26px]">
              <SignedOutBlock />
            </div>
          </div>
        </main>
      </div>
    </CardDetailProvider>
  );
}
