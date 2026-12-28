import type { Bracket } from "../../lib/bracket/types";
import { shortName } from "../../lib/cards/short-name";
import { guildLabel } from "../../lib/copy/color-labels";
import { BRACKET_NAMES } from "../../lib/copy/deck-analysis";
import { publicPagesCopy } from "../../lib/copy/public-pages";
import type { PublicCommander } from "../../lib/public/commander";
import { AiLabel } from "../ui/ai-label";
import { BracketMark } from "../decks/bracket-mark";
import { PublicCardArt } from "./card-art";
import { cardPagePath, commanderPagePath } from "./links";
import type { LaunchAction, OpenOffer } from "../landing/launch-panel";
import { costWraps, faceCostsOf, IdentityLine, PublicCardBand, PublicHead, PublicHeadLink, PublicSectionHead, PublicShell } from "./page-shell";
import { PublicLinkRows, PublicLinkTiles } from "./deck-list";
import { StoryBox } from "./card-page";
import type { CardStory } from "../../lib/public/card-story";
import { ManaCost } from "../cards/mana-pips";
import { preconDate } from "../../lib/copy/precons";
import { WarningMark } from "../ui/warning-mark";

const c = publicPagesCopy.commander;

/**
 * How many of each list the page draws. The loader reads up to 12 signature and 12 similar commanders, and EDHREC tags a
 * commander with a median of 37 themes (staging, 2026-10-18; at most 244). The boards draw at most 8 themes and 6 of each
 * list (B1, B2), so those are the caps.
 */
export const THEMES_SHOWN = 8;
export const MOST_PLAYED_SHOWN = 6;
export const SIMILAR_SHOWN = 6;

const BRACKETS: readonly Bracket[] = [1, 2, 3, 4, 5];

const number = (n: number) => n.toLocaleString("en-US");

function identityName(identity: string[]): string {
  return identity.length === 0 ? c.colorless : guildLabel(identity.map((x) => x.toUpperCase()));
}

/** `Why this commander`: the stored sentence, the column's lead (README call 3). Unmounted, heading too, when there is none. */
function Why({ prose }: { prose: string }) {
  return (
    <section aria-labelledby="public-commander-why" data-testid="public-commander-why">
      <PublicSectionHead id="public-commander-why" title={c.why} after={<AiLabel />} />
      <p className="m-0 max-w-[720px] text-[16px] md:text-[17.5px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty]">{prose}</p>
    </section>
  );
}

/** Rank and deck count (B1). A blank figure drops; with both blank the card unmounts (C4). Never a dash. */
function OnEdhrec({ rank, deckCount }: { rank: number | null; deckCount: number | null }) {
  const figures = [
    rank !== null ? { label: c.rank, value: `#${number(rank)}` } : null,
    deckCount !== null ? { label: c.decks, value: number(deckCount) } : null,
  ].filter((f) => f !== null);
  if (figures.length === 0) return null;
  return (
    <section aria-labelledby="public-commander-edhrec-head" data-testid="public-commander-edhrec">
      <PublicSectionHead id="public-commander-edhrec-head" title={c.onEdhrec} sub={c.figuresFrom} />
      <dl className="m-0 flex gap-[36px] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[16px] py-[16px] md:gap-[56px] md:px-[20px] md:py-[18px]">
        {figures.map((f) => (
          <div key={f.label} className="flex flex-col-reverse gap-[6px]">
            <dt className="text-[13px] leading-[normal] text-[color:var(--fg-body)]">{f.label}</dt>
            <dd className="m-0 font-mono font-semibold text-[34px] md:text-[44px] leading-[.95] text-[color:var(--fg)]">{f.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Themes({ tags }: { tags: PublicCommander["tags"] }) {
  const shown = [...tags].sort((a, b) => b.count - a.count).slice(0, THEMES_SHOWN);
  return (
    <section aria-labelledby="public-commander-themes" data-testid="public-commander-themes">
      <PublicSectionHead id="public-commander-themes" title={c.themes} sub={c.themesSub} />
      <ul className="m-0 flex list-none flex-wrap gap-[8px] p-0">
        {shown.map((t) => (
          <li
            key={t.slug}
            className="box-border inline-flex h-[34px] items-center gap-[7px] rounded-[8px] border border-[color:var(--border)] bg-[color:var(--surface)] px-[12px]"
          >
            <span className="text-[13.5px] text-[color:var(--fg-body)]">{t.label}</span>
            <span className="font-mono text-[11px] text-[color:var(--fg-faint)]">{number(t.count)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The decks' declared brackets, one bar each, scaled to the largest (B1). */
function Brackets({ counts }: { counts: Record<string, number> }) {
  const rows = BRACKETS.map((b) => ({ bracket: b, count: counts[String(b)] ?? 0 }));
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <section aria-labelledby="public-commander-brackets" data-testid="public-commander-brackets">
      <PublicSectionHead id="public-commander-brackets" title={c.brackets} sub={c.bracketsSub(number(total))} />
      <ul className="m-0 flex list-none flex-col gap-[4px] rounded-[10px] border border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[14px] py-[8px] md:px-[18px]">
        {rows.map((r) => (
          <li
            key={r.bracket}
            className="grid min-h-[36px] grid-cols-[26px_82px_minmax(0,1fr)_52px] items-center gap-[12px] md:grid-cols-[26px_92px_minmax(0,1fr)_52px]"
          >
            <BracketMark bracket={r.bracket} px={26} />
            <span className="text-[13.5px] text-[color:var(--fg-body)]">{BRACKET_NAMES[r.bracket]}</span>
            <span aria-hidden="true" className="block h-[8px] overflow-hidden rounded-[99px] bg-[color:var(--elevated)]">
              <span
                data-testid="public-commander-bracket-bar"
                className="block h-full rounded-[99px]"
                style={{ width: `${max > 0 ? (r.count / max) * 100 : 0}%`, background: `var(--bracket-${r.bracket})` }}
              />
            </span>
            <span className="text-right font-mono text-[12px] text-[color:var(--fg)]">{number(r.count)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** S5: the deck list's rows, the share of decks at each row's end. */
function MostPlayed({ short, cards }: { short: string; cards: PublicCommander["signature"] }) {
  const shown = cards.slice(0, MOST_PLAYED_SHOWN);
  return (
    <section aria-labelledby="public-commander-most-played" data-testid="public-commander-most-played">
      <PublicSectionHead id="public-commander-most-played" title={c.mostPlayed(short)} count={shown.length} sub={c.mostPlayedSub(short)} />
      <PublicLinkRows cards={shown.map((x) => ({ oracleId: x.oracleId, name: x.name, imageUri: x.imageUri, href: cardPagePath(x.slug), end: x.inclusion !== null ? `${Math.round(x.inclusion)}%` : null }))} />
    </section>
  );
}

/** S5: the deck list's Cards-view tiles. */
function Similar({ commanders }: { commanders: PublicCommander["similar"] }) {
  const shown = commanders.slice(0, SIMILAR_SHOWN);
  return (
    <section aria-labelledby="public-commander-similar" data-testid="public-commander-similar">
      <PublicSectionHead id="public-commander-similar" title={c.similar} count={shown.length} sub={c.similarSub} />
      <PublicLinkTiles cards={shown.map((x) => ({ oracleId: x.oracleId, name: x.name, imageUri: x.imageUri, href: commanderPagePath(x.slug) }))} />
    </section>
  );
}

/** B3: EDHREC does not index this commander. A settled fact, drawn as the signed-in synergy note's grey chrome. */
function AbsentNote({ short }: { short: string }) {
  return (
    <div
      role="note"
      data-testid="public-commander-absent"
      className="box-content flex max-w-[640px] gap-[10px] rounded-[8px] border border-[color:var(--border-strong)] border-l-2 border-l-[color:var(--fg-faint)] bg-[color:var(--elevated-hover)] px-[16px] py-[13px]"
    >
      <WarningMark tone="faint" className="text-[13.5px] leading-[1.6]" />
      <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-muted)]">
        <b className="font-semibold text-[color:var(--fg-body)]">{c.absentTitle(short)}</b>
        {c.absentBody}
      </p>
    </div>
  );
}

/** B4: the support read failed. No Retry: the page is the same cached HTML for everyone, so a visitor has nothing to retry. */
function DegradedNote() {
  return (
    <div
      role="note"
      data-testid="public-commander-degraded"
      className="box-content max-w-[640px] rounded-[9px] border border-[color:var(--border)] border-l-[3px] border-l-[color:var(--warning)] bg-[color:var(--surface-sunken)] px-[16px] py-[13px]"
    >
      <p className="m-0 text-[13.5px] leading-[1.6] text-[color:var(--fg-muted)]">
        <b className="font-semibold text-[color:var(--fg-body)]">{c.degradedTitle}</b>
        {c.degradedBody}
      </p>
    </div>
  );
}

function Sections({ commander, short, story }: { commander: PublicCommander; short: string; story: CardStory | null }) {
  if (commander.state === "absent") return <><AbsentNote short={short} />{story ? <StoryBox story={story} /> : null}</>;
  if (commander.state === "degraded") return <><DegradedNote />{story ? <StoryBox story={story} /> : null}</>;
  const hasBrackets = Object.values(commander.bracketCounts).some((n) => n > 0);
  return (
    <>
      {commander.prose ? <Why prose={commander.prose} /> : null}
      {story ? <StoryBox story={story} /> : null}
      <OnEdhrec rank={commander.rank} deckCount={commander.deckCount} />
      {commander.tags.length > 0 ? <Themes tags={commander.tags} /> : null}
      {hasBrackets ? <Brackets counts={commander.bracketCounts} /> : null}
      {commander.signature.length > 0 ? <MostPlayed short={short} cards={commander.signature} /> : null}
      {commander.similar.length > 0 ? <Similar commanders={commander.similar} /> : null}
    </>
  );
}

/**
 * The public commander page (launch epic F3; alignment R1 2026-12-19). The public deck link's shell (`page-shell.tsx`):
 * the card, its head (kicker, name, cost, type, identity, Out date while it is not out) and the card page link on the
 * left; on the right, the prose, *The story* (when the card has one), then the EDHREC sections under the deck list's
 * group head. Catalog only; `engine` and `budgetCounts` are never drawn, nor anything that reads a visitor.
 */
export function PublicCommanderPage({ commander, story = null, launchAction = null, open = null }: { commander: PublicCommander; story?: CardStory | null; launchAction?: LaunchAction | null; open?: OpenOffer | null }) {
  const short = shortName(commander.name);
  const faces = commander.name.split(" // ").map((name) => ({ name }));
  const identity = identityName(commander.colorIdentity);
  return (
    <PublicShell
      testId="public-commander-page"
      launchAction={launchAction}
      open={open}
      left={
        <>
          <PublicCardBand imageUri={commander.imageUri} identity={commander.colorIdentity} testId="public-commander-wash">
            <PublicCardArt name={commander.name} faces={faces} imageUri={commander.imageUri} backImageUri={commander.backImageUri} colorIdentity={commander.colorIdentity} printing={commander.imageUri ? commander.printing : null} />
          </PublicCardBand>
          <PublicHead
            kicker={c.kicker}
            title={faces[0]?.name ?? commander.name}
            back={faces.length > 1 ? faces[1].name : null}
            backTestId="public-commander-back-name"
            cost={commander.manaCost ? <ManaCost cost={commander.manaCost} /> : null}
            costBelow={costWraps(commander.manaCost)}
            faceCosts={faceCostsOf(faces, commander.manaCost, commander.layout, (cost) => <ManaCost cost={cost} />)}
            line={commander.typeLine}
            identity={<IdentityLine identity={commander.colorIdentity} text={commander.outOn ? `${identity} · ${publicPagesCopy.card.out(preconDate(commander.outOn))}` : identity} testId="public-commander-identity" />}
          />
          <PublicHeadLink href={cardPagePath(commander.slug)} label={c.cardLink} testId="public-commander-card-link" />
        </>
      }
      right={
        <div data-testid="public-commander-sections" className="flex min-w-0 flex-col gap-[10px] md:gap-[14px] lg:-mt-[18px]">
          <Sections commander={commander} short={short} story={story} />
        </div>
      }
    />
  );
}
