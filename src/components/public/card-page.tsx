import { Fragment } from "react";

import { factsFor } from "../../lib/bracket/facts";
import { shortName } from "../../lib/cards/short-name";
import { cardFactName } from "../../lib/copy/card-mark";
import { publicPagesCopy } from "../../lib/copy/public-pages";
import { preconDate } from "../../lib/copy/precons";
import { ARTIST_FACE_BREAK } from "../../lib/cards/artist-credit";
import type { PublicCard } from "../../lib/public/card";
import type { CardStory } from "../../lib/public/card-story";
import { CardFactMark } from "../cards/card-fact-mark";
import { ManaCost } from "../cards/mana-pips";
import { OracleText } from "../cards/oracle-text";
import { ExternalLink } from "../ui/external-link";
import { LinkOutLabel } from "../ui/link-out-icon";
import { PublicCardArt } from "./card-art";
import { commanderPagePath, scryfallArtistUrl, scryfallCardUrl } from "./links";
import { PublicPrintings } from "./printings";
import type { LaunchAction, OpenOffer } from "../landing/launch-panel";
import { costWraps, faceCostsOf, IdentityLine, PublicCardBand, PublicHead, PublicHeadLink, PublicSectionHead, PublicShell } from "./page-shell";
import { guildLabel } from "../../lib/copy/color-labels";

const c = publicPagesCopy.card;

/** The line the catalog joins two faces' rules text with (`modal_dfc` and `transform`; READINESS audit finding 1). */
const FACE_BREAK = "\n//\n";

const LABEL = "font-mono uppercase tracking-[0.14em] text-[color:var(--fg-faint)]";

const rarityLabel = (rarity: string) => c.rarity[rarity] ?? rarity.charAt(0).toUpperCase() + rarity.slice(1);

/**
 * Card of the week C1: the pictured printing's flavor text in italics, then its art credit (every face's artist), each name
 * opening that artist's work on Scryfall in a new tab (Hugh, 2026-12-18). Draws nothing when the printing has neither.
 */
function PrintingLore({ card }: { card: PublicCard }) {
  // A two-faced printing's flavor text is joined like its rules text: each face's words draw under that face's name,
  // a face with none draws nothing, and the back's carries the same `// <name>` mark the rules use.
  // A printing can have more faces than its oracle row (a reversible card): a part with no oracle face to name draws
  // with no mark, and words repeated on both faces draw once.
  const flavorParts = (card.flavorText ?? "").split(FACE_BREAK)
    .map((text, face) => ({ face, text, label: face > 0 && card.faces[face] ? `// ${card.faces[face].name}` : null }))
    .filter((part, i, all) => part.text.trim() !== "" && all.findIndex((p) => p.text === part.text) === i);
  // A two-faced printing credits "A // B" (the ingest's `ARTIST_FACE_BREAK`): each artist is their own link. A credit
  // holding " & " is one artist's ("Greg & Tim Hildebrandt") and stays whole.
  const artists = [...new Set((card.artist ?? "").split(ARTIST_FACE_BREAK).map((n) => n.trim()).filter((n) => n !== ""))];
  if (flavorParts.length === 0 && artists.length === 0) return null;
  return (
    <div data-testid="public-printing-lore" className="mt-[14px] flex flex-col gap-[10px]">
      {flavorParts.map((part) => (
        <p key={part.face} className="m-0 whitespace-pre-line text-[15px] md:text-[16px] leading-[1.6] italic text-[color:var(--fg-muted)]">
          {part.label ? <span className="mr-[8px] font-mono text-[11px] not-italic text-[color:var(--fg-faint)]">{part.label}</span> : null}
          {part.text}
        </p>
      ))}
      {artists.length > 0 ? (
        <p data-testid="public-art-by" className="m-0 font-mono text-[11.5px] text-[color:var(--fg-muted)]">
          {c.artBy}{" "}
          {artists.map((name, i) => (
            <Fragment key={name}>
              {i > 0 ? c.artByAnd : null}
              <ExternalLink href={scryfallArtistUrl(name)} label={name} className="font-mono text-[11.5px] font-normal" />
            </Fragment>
          ))}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The rules text, both faces of a two-faced card split by a `// <back name>` rule (A2). The catalog joins the faces with a
 * `//` line; a card whose text holds one face (a `transform` with no back text) draws that face alone, with no rule.
 */
function RulesText({ text, keywords, faces }: { text: string; keywords: string[]; faces: PublicCard["faces"] }) {
  const parts = text.split(FACE_BREAK);
  return (
    <div
      data-testid="public-rules"
      className="mt-0 rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[16px] py-[14px] md:px-[20px] md:py-[18px] text-[14px] md:text-[15px] leading-[1.6] md:leading-[1.65] text-[color:var(--fg-body)]"
    >
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <div data-testid="public-rules-face-rule" className="mt-[14px] mb-[12px] flex items-center gap-[10px]">
              <span aria-hidden="true" className="h-px flex-1 bg-[color:var(--border)]" />
              <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{`// ${faces[i]?.name ?? ""}`.trimEnd()}</span>
              <span aria-hidden="true" className="h-px flex-1 bg-[color:var(--border)]" />
            </div>
          ) : null}
          <OracleText text={part} keywords={keywords} symbols />
        </Fragment>
      ))}
    </div>
  );
}

function BracketFacts({ card }: { card: PublicCard }) {
  const facts = factsFor(card.gameChanger, card.bracket);
  if (!facts) return null;
  return (
    <section data-testid="public-bracket-facts" aria-labelledby="public-bracket-facts-head" className="mt-[18px] md:mt-[22px]">
      <PublicSectionHead id="public-bracket-facts-head" title={c.bracketFacts} count={facts.length} />
      <div className="rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[16px] py-[14px] md:px-[20px] md:py-[16px]">
      <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
        {facts.map((fact) => (
          <li key={fact} className="flex items-center gap-[10px] text-[14px] md:text-[15px] text-[color:var(--fg-body)]">
            <CardFactMark fact={fact} silent />
            {cardFactName(fact)}
          </li>
        ))}
      </ul>
      </div>
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-[5px] md:gap-[6px] bg-[color:var(--surface-rail)] px-[12px] py-[11px] md:bg-transparent md:p-0">
      <dt className={`text-[9.5px] md:text-[10px] ${LABEL}`}>{label}</dt>
      <dd className="m-0 text-[13px] md:text-[14px]">{children}</dd>
    </div>
  );
}

function FactsRow({ card }: { card: PublicCard }) {
  return (
    <section aria-labelledby="public-facts-head" className="mt-[18px] md:mt-[22px]">
      <PublicSectionHead id="public-facts-head" title={c.factsHead} />
      <dl
        data-testid="public-facts"
        className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border border-[color:var(--border)] bg-[color:var(--border)] md:flex md:gap-[44px] md:bg-[color:var(--surface-rail)] md:px-[20px] md:py-[14px]"
      >
        <Fact label={c.facts.rarity}>
          <span className="font-mono text-[color:var(--accent-text)]">{rarityLabel(card.rarity)}</span>
        </Fact>
        <Fact label={c.facts.commander}>
          <span className="text-[color:var(--fg)]">{card.commanderLegal ? c.legal : card.outOn ? c.out(preconDate(card.outOn)) : c.notLegal}</span>
        </Fact>
      </dl>
    </section>
  );
}

/** The one link out, last in the column. The commander page link moved to the head's slot (S3). */
function LinksOut({ card }: { card: PublicCard }) {
  return (
    <div className="mt-[24px] md:mt-[30px] flex min-h-[52px] items-center border-y border-[color:var(--border)]">
      <ExternalLink href={scryfallCardUrl(card.name, card.printings[0]?.scryfallId === card.scryfallId ? card.printings[0] : undefined)} label={c.scryfall} />
    </div>
  );
}

/**
 * Card of the week C1: *The story*. On the card page it follows the printing's lore; on the commander page it follows the
 * prose, or the absent or degraded note (public pages alignment Q1). The card's Card of the week piece (when one is out)
 * opens its page; the set's story opens on Wizards in a new tab. Drawn only when there is a row.
 */
export function StoryBox({ story }: { story: CardStory }) {
  return (
    <section data-testid="public-card-story" aria-labelledby="public-card-story" className="mt-[18px] md:mt-[22px]">
      <PublicSectionHead id="public-card-story" title={c.storyHead} />
      <div className="overflow-hidden rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)]">
      {story.lore ? (
        <a
          href={story.lore.href}
          className="flex min-h-[52px] items-center justify-between gap-[12px] px-[16px] py-[10px] no-underline hover:bg-[color:var(--surface-raised)] focus-visible:rounded-[6px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)] md:px-[20px] md:focus-visible:rounded-[8px]"
        >
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[.14em] text-[color:var(--accent-text)]">{c.storyLore(story.lore.when)}</span>
            <span className="text-[15px] font-semibold text-[color:var(--fg)] [overflow-wrap:anywhere]">{story.lore.title}</span>
          </span>
          <span aria-hidden className="flex-none text-[18px] text-[color:var(--fg-muted)]">›</span>
        </a>
      ) : null}
      {story.wizards ? (
        <a
          href={story.wizards.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex min-h-[48px] items-center justify-between gap-[12px] px-[16px] py-[10px] text-[14px] text-[color:var(--fg-body)] no-underline hover:bg-[color:var(--surface-raised)] focus-visible:rounded-[6px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)] md:px-[20px] md:focus-visible:rounded-[8px] ${story.lore ? "border-t border-[color:var(--border)]" : ""}`}
        >
          <span className="min-w-0 [overflow-wrap:anywhere]">{story.wizards.title}</span>
          <span className="flex-none text-[13px] font-medium text-[color:var(--fg)]"><LinkOutLabel>{c.storyRead}</LinkOutLabel></span>
        </a>
      ) : null}
      </div>
    </section>
  );
}

/**
 * The public card page (launch epic F3; alignment R1 2026-12-19). The public deck link's shell (`page-shell.tsx`): the card,
 * its head (kicker, name, cost, type, identity) and the commander page link in the left column; the catalog on the right,
 * each section under the deck list's group head. Catalog only, plus *The story* box's rows. No price, nothing about a visitor.
 */
export function PublicCardPage({
  card,
  commanderLinks,
  story = null,
  launchAction = null, open = null,
}: {
  card: PublicCard;
  story?: CardStory | null;
  /** The launch list's action (the signed-out block's form), or null while there is no list. */
  launchAction?: LaunchAction | null; open?: OpenOffer | null;
  commanderLinks: boolean;
}) {
  const pictured = card.imageUri !== null;
  const shown = pictured && card.printings[0]?.scryfallId === card.scryfallId ? card.printings[0] : null;
  const printing = shown ? `${shown.setCode.toUpperCase()} · ${shown.collectorNumber}` : null;
  const twoFaces = card.faces.length > 1;
  return (
    <PublicShell
      testId="public-card-page"
      launchAction={launchAction}
      open={open}
      left={
        <>
          <PublicCardBand imageUri={card.imageUri} identity={card.colorIdentity} testId="public-card-wash">
            <PublicCardArt name={card.name} faces={card.faces} imageUri={card.imageUri} backImageUri={card.backImageUri} colorIdentity={card.colorIdentity} printing={printing} />
          </PublicCardBand>
          <PublicHead
            kicker={c.kicker}
            title={card.faces[0]?.name ?? card.name}
            back={twoFaces ? card.faces[1].name : null}
            backTestId="public-card-back-name"
            cost={card.manaCost ? <ManaCost cost={card.manaCost} /> : null}
            costBelow={costWraps(card.manaCost)}
            faceCosts={faceCostsOf(card.faces, card.manaCost, card.layout, (cost) => <ManaCost cost={cost} />)}
            line={card.faces.map((f) => f.typeLine).join(" // ")}
            identity={<IdentityLine identity={card.colorIdentity} text={card.colorIdentity.length === 0 ? c.colorless : guildLabel(card.colorIdentity.map((x) => x.toUpperCase()))} testId="public-card-identity" />}
          />
          {commanderLinks && card.commanderSlug ? (
            <PublicHeadLink href={commanderPagePath(card.commanderSlug)} label={c.asCommander(shortName(card.name))} testId="public-commander-link" />
          ) : null}
        </>
      }
      right={
        <div className="md:max-w-[760px]">
          {card.oracleText ? <RulesText text={card.oracleText} keywords={card.keywords} faces={card.faces} /> : null}
          <PrintingLore card={card} />
          {story ? <StoryBox story={story} /> : null}
          <BracketFacts card={card} />
          <FactsRow card={card} />
          <PublicPrintings name={card.name} printings={card.printings} capped={card.printingsCapped} marked={card.printings[0]?.scryfallId === card.scryfallId} pictured={shown !== null} />
          <LinksOut card={card} />
        </div>
      }
    />
  );
}
