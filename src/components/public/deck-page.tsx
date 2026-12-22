"use client";
// The public deck page (public deck link L6–L10): what `/d/[token]` draws for anyone, signed in or not. The public
// commander page's shell (`commander-page.tsx`): the top bar, from `lg` a 384px left column (the commander, the heading,
// the commander-page link and the signed-out block) beside the list, and below `lg` one column with the card on a band
// washed in its own art and the signed-out block last. The list is `PublicDeckList`: the friend deck page's read-only
// groups, minus everything that reads a visitor. Nothing of the owner's money, plans or name is drawn (Hugh Q1), and the
// deck's own name is kept out of analytics capture: `ph-no-capture` on the heading, and the pageview's title (the tab
// title carries the name) dropped by `redactCapture` (`lib/analytics/posthog.ts`).

import { printedNameOf } from "../../lib/cards/printed-name";
import { shortName } from "../../lib/cards/short-name";
import { guildLabel } from "../../lib/copy/color-labels";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import type { PublicDeck } from "../../lib/social/public-deck";
import { PublicCardArt } from "./card-art";
import { PublicDeckList } from "./deck-list";
import type { LaunchAction, OpenOffer } from "../landing/launch-panel";
import { IdentityLine, PublicCardBand, PublicHead, PublicHeadLink, PublicShell } from "./page-shell";
import { cardsCount } from "./deck-preview";
import { commanderPagePath } from "./links";

const c = publicDeckCopy.page;

export function PublicDeckPage({ deck, links, launchAction = null, open = null }: {
  deck: PublicDeck;
  /** Whether the public card and commander pages answer (`PUBLIC_PAGES_ENABLED`): off, nothing links to them. */
  links: boolean;
  /** The launch list's action (the signed-out block's form), or null while there is no list. */
  launchAction?: LaunchAction | null; open?: OpenOffer | null;
}) {
  const head = deck.commanders[0];
  const commanderLine = deck.commanders.map((x) => printedNameOf(x)).join(" + ");
  const faces = head ? printedNameOf(head).split(" // ").map((name) => ({ name })) : [];
  const count = deck.built + deck.commanders.length;

  return (
    <PublicShell
      testId="public-deck-page"
      launchAction={launchAction}
      open={open}
      left={
        <>
          <PublicCardBand imageUri={head?.imageUri ?? null} identity={deck.colorIdentity}>
            {head ? <PublicCardArt name={printedNameOf(head)} faces={faces} imageUri={head.imageUri ?? null} backImageUri={null} colorIdentity={deck.colorIdentity} printing={head.printing} foil={head.foil} /> : null}
          </PublicCardBand>
          <PublicHead kicker={c.kicker} title={deck.name} titleNoCapture line={commanderLine}
            identity={<IdentityLine identity={deck.colorIdentity} text={`${deck.colorIdentity.length === 0 ? c.colorless : guildLabel(deck.colorIdentity.map((x) => x.toUpperCase()))} · ${cardsCount(count)}`} testId="public-deck-identity" />} />
          {head && links && deck.commanderPage ? <PublicHeadLink href={commanderPagePath(head.slug)} label={c.asCommander(shortName(head.name))} /> : null}
        </>
      }
      right={<PublicDeckList commanders={deck.commanders} cards={deck.cards} links={links} />}
    />
  );
}
