"use client";
// Refine strategy (`design/design_handoff_the99_commander_strategies/`, 13): how the deck wins now, then every strategy for its commander
// measured against its list. Free: the strategies are written once for everyone, and the counts are the deck's own cards.

import { useEffect, useState } from "react";
import { readRefineStrategy } from "../../app/decks/tuning-hub-actions";
import type { DeckStrategies } from "../../lib/commander-strategies/deck";
import { towardOf, type Toward } from "../../lib/commander-strategies/toward";
import type { IdeaView, StrategyCardView } from "../../lib/commander-strategies/types";
import { strategyIdeasCopy } from "../../lib/copy/strategy-ideas";
import { captureClientError } from "../../lib/sentry/capture-client";
import { DeckStrategiesBox, StrategyFoot, STRATEGY_LINK, StrategyShapes } from "../commanders/strategy-ideas";
import { AiLabel } from "../ui/ai-label";
import { ArrowLabel } from "../ui/chevron";
import { MutationError } from "../ui/mutation-error";
import { DeckBox, DeckBoxBand, DeckBoxFoot } from "./deck-box";
import { useDeckMaybe } from "./deck-maybe-handle";
import { FailureMark } from "./tuning-history";

const copy = strategyIdeasCopy.refine;

export function RefineStrategy({ deckId, commander, inDeck, wins, onEditWins, onSwaps, read = readRefineStrategy }: {
  deckId: string;
  commander: string;
  /** The deck's list as it stands, its commanders included. */
  inDeck: ReadonlySet<string>;
  /** The Overview's "How this deck wins", null where it has none, undefined while the Overview is read: the page lands once, whole. */
  wins: string | null | undefined;
  onEditWins: () => void;
  /** Opens Suggested changes aimed at a strategy. */
  onSwaps: (toward: Toward) => void;
  read?: (deckId: string) => Promise<DeckStrategies | null>;
}) {
  // Undefined while the read is out, null when it failed.
  const [answer, setAnswer] = useState<DeckStrategies | null | undefined>(undefined);
  const data = wins === undefined ? undefined : answer;
  useEffect(() => {
    let live = true;
    read(deckId).catch((e) => { captureClientError("refine.read", e); return null; }).then((d) => { if (live) setAnswer(d); });
    return () => { live = false; };
  }, [deckId, read]);

  return (
    <div className="flex flex-col gap-[14px]">
      {/* The hub moves focus here, so it waits for the read as every tool's heading does. */}
      {data !== undefined && <h3 id="refine-heading" tabIndex={-1} className="sr-only">{copy.name}</h3>}
      {data !== undefined && wins != null && (
        <DeckBox className="!mt-0">
          <DeckBoxBand title={copy.now} after={<AiLabel />} />
          <p className="m-0 px-[14px] py-[14px] text-[13px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty] md:px-[16px]">{wins}</p>
          <DeckBoxFoot><button type="button" onClick={onEditWins} className={`${STRATEGY_LINK} self-start`}><ArrowLabel>{copy.edit}</ArrowLabel></button></DeckBoxFoot>
        </DeckBox>
      )}
      {data === undefined ? <StrategyShapes commander={commander} /> : data === null ? <Failed /> : (
        <DeckStrategiesBox
          strategies={data.strategies} newestAsOf={data.newestAsOf} commander={commander}
          deck={{
            has: inDeck,
            foot: (idea, missing) => idea.kind === "add" && missing.length > 0 ? <ToMaybeboard idea={idea} missing={missing} /> : null,
            swaps: (id) => { const toward = towardOf(data, id); if (toward) onSwaps(toward); },
          }}
        />
      )}
    </div>
  );
}

function Failed() {
  return (
    <DeckBox className="!mt-0">
      <div className="flex flex-col gap-[6px] px-[14px] py-[14px] md:px-[16px]">
        <p className="m-0 flex items-center gap-[9px] text-[14px] font-semibold text-[color:var(--fg)]">
          <span style={{ color: "var(--critical-fg)" }}><FailureMark size={16} label={copy.failed.tag} /></span>
          {copy.failed.heading}
        </p>
        <p className="m-0 text-[13px] leading-[1.55] text-[color:var(--fg-body)]">{copy.failed.body}</p>
        <p className="m-0 font-mono text-[10.5px] text-[color:var(--fg-faint)]">{copy.failed.kept}</p>
      </div>
    </DeckBox>
  );
}

/** An addition's missing cards onto the Maybeboard in one press. Instant: the line changes at the press, and a refusal puts it back with why under it. */
function ToMaybeboard({ idea, missing }: { idea: IdeaView; missing: readonly StrategyCardView[] }) {
  const maybe = useDeckMaybe();
  // What this visit's press put there, which is all its Undo takes back.
  const [sent, setSent] = useState<readonly string[]>([]);
  const [refusal, setRefusal] = useState<string | null>(null);
  if (!maybe) return null;
  const rest = missing.filter((c) => !maybe.holds(c.oracleId)).map((c) => c.oracleId);
  const back = sent.filter((id) => maybe.holds(id));
  const move = (ids: readonly string[], to: boolean) => {
    setRefusal(null);
    setSent(to ? ids : []);
    maybe.sendAll(ids, to, (r) => {
      if (r.ok) { if (to) setSent(r.ids); return; }
      // Back as it stood: a refused Undo can be pressed again.
      setSent(to ? [] : ids);
      setRefusal(r.message);
    });
  };
  return (
    <div>
      <StrategyFoot>
        {rest.length > 0
          ? <button type="button" aria-label={copy.maybeAria(rest.length, idea.name)} onClick={() => move(rest, true)} className={STRATEGY_LINK}>{copy.maybe(rest.length)}</button>
          : <span role="status" className="font-mono text-[11px] leading-[1.4] text-[color:var(--fg-muted)]">{copy.sent(missing.length)}</span>}
        {rest.length === 0 && back.length > 0 && <button type="button" aria-label={copy.undoAria(idea.name)} onClick={() => move(back, false)} className={STRATEGY_LINK}>{copy.undo}</button>}
      </StrategyFoot>
      {refusal !== null && <MutationError message={refusal} />}
    </div>
  );
}
