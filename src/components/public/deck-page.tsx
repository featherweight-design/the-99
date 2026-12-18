"use client";
// The public deck page (public deck link L6–L10): what `/d/[token]` draws for anyone, signed in or not. The public
// commander page's shell (`commander-page.tsx`): the top bar, from `lg` a 384px left column (the commander, the heading,
// the commander-page link and the signed-out block) beside the list, and below `lg` one column with the card on a band
// washed in its own art and the signed-out block last. The list is `PublicDeckList`: the friend deck page's read-only
// groups, minus everything that reads a visitor. Nothing of the owner's money, plans or name is drawn (Hugh Q1), and the
// deck's own name is kept out of analytics capture: `ph-no-capture` on the heading, and the pageview's title (the tab
// title carries the name) dropped by `redactCapture` (`lib/analytics/posthog.ts`).

import { identityGradient } from "../../lib/cards/gradients";
import { printedNameOf } from "../../lib/cards/printed-name";
import { shortName } from "../../lib/cards/short-name";
import { guildLabel } from "../../lib/copy/color-labels";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import type { PublicDeck } from "../../lib/social/public-deck";
import { ARROW_CLASS } from "../ui/chevron";
import { PublicCardArt } from "./card-art";
import { PublicDeckList } from "./deck-list";
import { cardsCount } from "./deck-preview";
import { commanderPagePath } from "./links";
import { SignedOutBlock } from "./signed-out-block";
import { PublicTopBar } from "./top-bar";

const c = publicDeckCopy.page;
function IdentityLine({ identity, count }: { identity: string[]; count: number }) {
  return (
    <div data-testid="public-deck-identity" className="mt-[10px] flex flex-wrap items-center gap-[5px] md:mt-0">
      {identity.map((color) => (
        <span key={color} aria-hidden className="inline-block h-[14px] w-[14px] flex-none rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.4)] md:h-[16px] md:w-[16px]" style={{ background: `var(--${color.toLowerCase()})` }} />
      ))}
      <span className={`font-mono text-[12px] text-[color:var(--fg-faint)] ${identity.length > 0 ? "ml-[4px]" : ""}`}>
        {identity.length === 0 ? c.colorless : guildLabel(identity.map((x) => x.toUpperCase()))} · {cardsCount(count)}
      </span>
    </div>
  );
}

export function PublicDeckPage({ deck, links }: {
  deck: PublicDeck;
  /** Whether the public card and commander pages answer (`PUBLIC_PAGES_ENABLED`): off, nothing links to them. */
  links: boolean;
}) {
  const head = deck.commanders[0];
  const commanderLine = deck.commanders.map((x) => printedNameOf(x)).join(" + ");
  const faces = head ? printedNameOf(head).split(" // ").map((name) => ({ name })) : [];
  const count = deck.built + deck.commanders.length;

  return (
    <>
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
                    <PublicCardArt name={printedNameOf(head)} faces={faces} imageUri={head.imageUri ?? null} backImageUri={null} colorIdentity={deck.colorIdentity} printing={head.printing} foil={head.foil} size="commander" />
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col px-[16px] pt-[20px] md:mt-[10px] md:gap-[4px] md:p-0">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{c.kicker}</span>
                <h1 className="ph-no-capture m-0 mt-[6px] font-display font-bold text-[24px] leading-[1.15] text-[color:var(--fg)] md:mt-[2px]">{deck.name}</h1>
                <p className="m-0 mt-[6px] text-[13.5px] text-[color:var(--fg-body)] md:mt-0">{commanderLine}</p>
              </div>
              <div className="px-[16px] md:p-0">
                <IdentityLine identity={deck.colorIdentity} count={count} />
              </div>
              {head && links && deck.commanderPage ? (
                <div className="mx-[16px] mt-[10px] border-y border-[color:var(--border)] md:mx-0 md:mt-0 md:border-b-0 md:pt-[4px]">
                  <a href={commanderPagePath(head.slug)} className="inline-flex min-h-[44px] items-center gap-[8px] text-[14px] font-semibold text-[color:var(--accent-text)] no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]">
                    {c.asCommander(shortName(head.name))}
                    <span aria-hidden className={ARROW_CLASS}>→</span>
                  </a>
                </div>
              ) : null}
            </div>

            <div className="mt-[22px] min-w-0 px-[16px] md:px-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0">
              <PublicDeckList commanders={deck.commanders} cards={deck.cards} links={links} />
            </div>

            <div className="mt-[30px] px-[16px] pb-[36px] md:p-0 lg:col-start-1 lg:row-start-2 lg:mt-[26px]">
              <SignedOutBlock />
            </div>
          </div>
        </main>
      </div>
    </>
  );
}
