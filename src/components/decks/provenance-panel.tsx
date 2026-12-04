"use client";

import { useState } from "react";

import { BRACKET_RULES_SOURCE, SPELLBOOK_SOURCE } from "../../lib/bracket/sources";
import { howItWorksCopy, type HowMethod } from "../../lib/copy/about";
import { deckAnalysisCopy } from "../../lib/copy/deck-analysis";
import { formatDeckDate } from "../../lib/decks/format";
import { MethodTags } from "../ui/method-tag";
import { ARROW_CLASS } from "../ui/chevron";
import { ModalChrome } from "./receipt-modal";
import { LinkOutLabel } from "../ui/link-out-icon";
import { FindingMark } from "./finding-mark";

const copy = deckAnalysisCopy;

/**
 * "How we make these decisions →", and the sheet it opens (the Analysis tab handoff's 3c): 560px,
 * no mark, no aside, and the shipped body unchanged. Opened from the findings' head row. Outside
 * links leave the app, and nothing else in the sheet opens anything.
 *
 * FIVE ROWS, the four bracket rules and tutors (brief §5.5): where each figure comes from, then
 * what it might miss. Game changers carries no misses line, and that contrast is the point: a
 * reader who sees four caveats beside one flat statement learns which count is exact without
 * being told.
 *
 * TWO SOURCES ARE LINKED, and they are the two that ARE someone else's list. The Game Changer
 * list and the bracket rules are Wizards' — a dated blog post, so the row says when it was last
 * read against the code — and the combo index is Commander Spellbook's. The land-denial and
 * extra-turn rows combine Spellbook's bracket estimate with our own reading of the rules text,
 * and say so in their sentences; neither is a list to link to.
 *
 * METHOD TAGS (About's "How the app reaches its answers", Hugh 2026-09-28): each row names how its
 * count is reached, in the same words the About appendix uses.
 *
 * LOCAL STATE, NEVER PERSISTED. It is read once, mid-argument, and a sheet that reopened itself
 * on every visit would be a sheet nobody asked to see again.
 */
export function ProvenanceOpener({
  className = "",
  tone = "quiet",
}: {
  className?: string;
  /**
   * `quiet` is the findings head row's (10px, `--fg-faint`); `accent` is the empty state's
   * (11px, `--accent-text`), where it sits beside the one call to action (handoff §2, 2a).
   */
  tone?: "quiet" | "accent";
}) {
  const [open, setOpen] = useState(false);
  const accent = tone === "accent";
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-testid="provenance-opener"
        className={
          "inline-flex min-h-[44px] items-center gap-[8px] bg-transparent border-0 p-0 font-mono cursor-pointer "
          + (accent ? "text-[11px] text-[color:var(--accent-text)] " : "md:min-h-0 text-[10px] text-[color:var(--fg-faint)] ")
          + className
        }
      >
        <span
          className={`border-b border-dotted ${accent ? "border-b-[color:var(--accent)] border-[color:var(--accent)]" : "border-b-[color:var(--border-dashed)] border-[color:var(--border-dashed)]"}`}
        >
          {copy.provenance.toggle}
        </span>
        <span aria-hidden className={ARROW_CLASS}>→</span>
      </button>
      {open ? <ProvenanceSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * Figures inside a sentence read in mono ink, so the measured part is what the eye lands on. The
 * spans are the ones the copy declares (`detection.<row>.figures`), found by position, never
 * guessed from the prose.
 */
function Figures({ text, figures }: { text: string; figures: readonly string[] }) {
  const parts: { text: string; figure: boolean }[] = [];
  let rest = text;
  while (rest) {
    let at = -1;
    let hit = "";
    for (const f of figures) {
      const i = rest.indexOf(f);
      if (i >= 0 && (at < 0 || i < at)) {
        at = i;
        hit = f;
      }
    }
    if (at < 0) {
      parts.push({ text: rest, figure: false });
      break;
    }
    if (at > 0) parts.push({ text: rest.slice(0, at), figure: false });
    parts.push({ text: hit, figure: true });
    rest = rest.slice(at + hit.length);
  }
  return (
    <>
      {parts.map((part, i) =>
        part.figure ? (
          <span key={i} className="font-mono text-[11.5px] font-medium" style={{ color: "var(--fg)" }}>{part.text}</span>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </>
  );
}

const KICKER = "m-0 font-mono text-[9.5px] uppercase tracking-[0.14em]";

type Row = {
  key: "gameChangers" | "massLandDenial" | "extraTurns" | "twoCardCombos" | "tutors";
  label: string;
  from: string;
  methods: readonly HowMethod[];
  figures: readonly string[];
  misses?: string | null;
  link?: { name: string; url: string };
};

function SourceLink({ name, url }: { name: string; url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-[10.5px] no-underline border-b border-b-[color:var(--accent)] border-[color:var(--accent)] text-[color:var(--accent-text)]"
    >
      <LinkOutLabel>{name}</LinkOutLabel>
    </a>
  );
}

function RowHead({ row }: { row: Row }) {
  return (
    <dt className="flex items-center gap-[9px] font-semibold text-[13px] leading-tight" style={{ color: "var(--fg)" }}>
      <FindingMark id={row.key} />
      <span className="min-w-0 flex-1">{row.label}</span>
      <MethodTags methods={row.methods} className="justify-end" />
    </dt>
  );
}

function FromBlock({ row, withLink }: { row: Row; withLink: boolean }) {
  return (
    <dd className="m-0">
      <p className={KICKER} style={{ color: "var(--fg-faint)" }}>{copy.provenance.fromKicker}</p>
      <p className="m-0 mt-[2px]">
        <Figures text={row.from} figures={row.figures} />
        {withLink && row.link ? <>{" "}<SourceLink {...row.link} /></> : null}
      </p>
    </dd>
  );
}

/**
 * A rule we work out: what it reads, then what it might miss in a dashed well. The dashed edge is
 * the sheet's one picture of "this count has a known gap"; Game changers is the only box without
 * one. A row whose `misses` is null (the land-denial guard) draws no well.
 */
function WorkedRow({ row }: { row: Row }) {
  return (
    <div data-row={row.key} className="flex flex-col rounded-[10px] border border-[color:var(--border)] overflow-hidden" style={{ background: "var(--surface)" }}>
      <div className="flex flex-col gap-[6px] px-[12px] pt-[11px] pb-[10px] md:px-[14px]">
        <RowHead row={row} />
        <FromBlock row={row} withLink />
      </div>
      {row.misses ? (
        <dd className="m-0 mx-[8px] mb-[8px] rounded-[7px] border border-dashed border-[color:var(--border-dashed)] px-[10px] py-[8px] md:px-[12px]" style={{ background: "var(--surface-sunken)" }}>
          <p className={KICKER} style={{ color: "var(--fg-faint)" }}>{copy.provenance.missesKicker}</p>
          <p className="m-0 mt-[2px]"><Figures text={row.misses} figures={row.figures} /></p>
        </dd>
      ) : null}
    </div>
  );
}

/** The exact one: a solid, stronger edge and no well. Its foot is the dated check, not a miss. */
function ExactRow({ row }: { row: Row }) {
  return (
    <div data-row={row.key} className="flex flex-col rounded-[10px] border border-[color:var(--border-strong)] overflow-hidden" style={{ background: "var(--surface)" }}>
      <div className="flex flex-col gap-[6px] px-[12px] pt-[11px] pb-[10px] md:px-[14px]">
        <RowHead row={row} />
        <FromBlock row={row} withLink={false} />
      </div>
      <dd className="m-0 flex flex-wrap items-center justify-between gap-x-[12px] gap-y-[4px] border-t border-[color:var(--border)] px-[12px] py-[8px] md:px-[14px] font-mono text-[10.5px]" style={{ color: "var(--fg-faint)" }}>
        <span>{copy.provenance.rulesChecked(formatDeckDate(new Date(`${BRACKET_RULES_SOURCE.lastChecked}T12:00:00Z`)))}</span>
        {row.link ? <SourceLink {...row.link} /> : null}
      </dd>
    </div>
  );
}

function Group({ intro, children }: { intro: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-[8px]">
      <p className="m-0 text-[12.5px]" style={{ color: "var(--fg-body)" }}>{intro}</p>
      <dl className="m-0 flex flex-col gap-[8px]">{children}</dl>
    </section>
  );
}

function ProvenanceSheet({ onClose }: { onClose: () => void }) {
  const d = copy.detection;
  const m = howItWorksCopy.bracketMethods;
  const gc: Row = {
    key: "gameChangers",
    label: copy.findings.labels.gameChangers,
    from: d.gameChangers.from,
    methods: m.gameChangers,
    figures: d.gameChangers.figures,
    link: { name: BRACKET_RULES_SOURCE.name, url: BRACKET_RULES_SOURCE.url },
  };
  const worked: Row[] = [
    { key: "massLandDenial", label: copy.findings.labels.massLandDenial, from: d.landDenial.from, methods: m.landDenial, figures: d.landDenial.figures, misses: d.landDenial.misses },
    { key: "extraTurns", label: copy.findings.labels.extraTurns, from: d.extraTurns.from, methods: m.extraTurns, figures: d.extraTurns.figures, misses: d.extraTurns.misses },
    {
      key: "twoCardCombos",
      label: copy.findings.labels.twoCardCombos,
      from: d.combos.from,
      methods: m.combos,
      figures: d.combos.figures,
      misses: d.combos.misses,
      link: { name: SPELLBOOK_SOURCE.name, url: SPELLBOOK_SOURCE.url },
    },
  ];
  const tutors: Row = { key: "tutors", label: copy.findings.labels.tutors, from: d.tutors.from, methods: m.tutors, figures: d.tutors.figures, misses: d.tutors.misses };

  return (
    <ModalChrome
      title={copy.provenance.toggle}
      closeLabel={copy.sheets.closeProvenance}
      onClose={onClose}
      width={560}
    >
      <div data-testid="provenance" className="flex flex-col text-[12.5px] leading-[1.6]" style={{ color: "var(--fg-muted)" }}>
        <div className="flex flex-col gap-[16px] px-[16px] pt-[14px] pb-[18px] md:px-[18px] md:pt-[16px]">
          <p className="m-0 font-display text-[15px] font-bold leading-snug" style={{ color: "var(--fg)" }}>{copy.provenance.leadHead}</p>
          <Group intro={copy.provenance.leadExact}>
            <ExactRow row={gc} />
          </Group>
          <Group intro={copy.provenance.leadWorked}>
            {worked.map((row) => <WorkedRow key={row.key} row={row} />)}
          </Group>
          <Group intro={copy.provenance.leadTutors}>
            <WorkedRow row={tutors} />
          </Group>
        </div>
        <p className="m-0 border-t border-[color:var(--border)] px-[16px] py-[14px] md:px-[18px] md:pb-[18px]" style={{ color: "var(--fg-faint)", background: "var(--surface-sunken)" }}>{d.why}</p>
      </div>
    </ModalChrome>
  );
}
