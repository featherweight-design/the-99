"use client";

// Admin › Lore's piece editor (addendum M4–M8), after the group editor: the fields, the Before it goes out checklist and
// the Schedule box (a right column from 1100px), the pending bar, and Delete draft. It holds the whole draft and sends
// it on Save; the server re-checks every rule (`lib/admin/lore-writes.ts`). Write | Preview swaps the fields for the
// real reader page drawn from the draft (`LorePieceView`).

import { unstable_rethrow, useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import {
  deleteLorePiece,
  findLoreCards,
  findLorePrintings,
  readLorePick,
  saveLorePiece,
  scheduleLorePiece,
  unscheduleLorePiece,
} from "../../app/admin/lore/actions";
import type { LoreSource } from "../../db/schema";
import type { LoreWriteResult } from "../../lib/admin/lore-writes";
import type { LoreEditorPage, LoreEditorPiece, LorePrinting } from "../../lib/admin/lore-read";
import { loreAdminCopy as copy } from "../../lib/copy/admin-lore";
import { arcById, LORE_ARCS } from "../../lib/lore/arcs";
import {
  checkPiece,
  normalizePiece,
  readiness,
  readMinutes,
  SOURCES_MAX,
  TITLE_MAX,
  wordCount,
  type PieceInput,
  type PieceRefusal,
} from "../../lib/lore/piece-rule";
import { mondayOf, publishAt } from "../../lib/lore/schedule";
import { pieceData, shortDay } from "../../lib/lore/view";
import { captureClientError } from "../../lib/sentry/capture-client";
import { LorePieceView } from "../lore/lore-piece";
import { UNAVAILABLE_FILLED, UNAVAILABLE_OUTLINED } from "../ui/button";
import { ExternalLink } from "../ui/external-link";
import { BUSY_HOST, BusyEdge, held, waiting } from "../ui/pending-mark";
import { SegmentedSwitch } from "../ui/segmented-switch";
import { ConfirmFrame } from "./confirm-frame";
import { StateTag } from "./lore-list";

const LINK = "cursor-pointer border-0 bg-transparent p-0 text-[13px] text-[color:var(--accent-text)]";
const FIELD =
  "h-[44px] w-full min-w-0 rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[12px] text-[16px] text-[color:var(--fg)] md:h-[38px] [@media(pointer:fine)]:md:text-[13.5px]";
const AREA =
  "block w-full min-w-0 resize-y rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[12px] py-[10px] text-[16px] leading-[1.6] text-[color:var(--fg)] [@media(pointer:fine)]:md:text-[14px]";
const BOX = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const ROW = "flex items-start gap-[12px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[12px] first:border-t-0 md:px-[16px]";
const TAG = "whitespace-nowrap rounded-[4px] border border-solid px-[6px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.08em]";
// One line look for a refusal (error-placement.md): MutationError's --warning ink.
const ERROR = "m-0 text-[12.5px] leading-[1.5] text-[color:var(--warning)]";
const MUTED = "m-0 text-[13px] leading-[1.5] text-[color:var(--fg-muted)]";
const PRIMARY = "h-[46px] whitespace-nowrap rounded-[10px] bg-[color:var(--fg)] px-[20px] text-[14px] font-semibold text-[color:var(--bg)] md:h-[40px] md:rounded-[8px]";
const SECONDARY = "h-[46px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[18px] text-[14px] text-[color:var(--fg)] md:h-[40px]";

type Draft = Omit<LoreEditorPiece, "id" | "state">;
type FieldKey = keyof typeof copy.fields;
type FieldError = { field: FieldKey; text: string } | null;

const draftOf = (p: LoreEditorPiece): Draft => ({
  arcId: p.arcId,
  week: p.week,
  card: p.card,
  title: p.title,
  hook: p.hook,
  writer: p.writer,
  body: p.body,
  artNote: p.artNote,
  sources: p.sources,
});

export const inputOf = (d: Draft): PieceInput => ({
  arcId: d.arcId,
  week: d.week,
  scryfallId: d.card?.scryfallId ?? null,
  title: d.title,
  hook: d.hook,
  writer: d.writer,
  body: d.body,
  artNote: d.artNote,
  sources: d.sources,
});

const sameSources = (a: readonly LoreSource[], b: readonly LoreSource[]) =>
  a.length === b.length && a.every((s, i) => s.url === b[i].url && s.title === b[i].title && s.by === b[i].by && s.kind === b[i].kind);

/** The fields a draft changes against what is stored, compared as the server would store them (trimmed). */
export function changedFields(saved: Draft, draft: Draft): FieldKey[] {
  const a = normalizePiece(inputOf(saved));
  const b = normalizePiece(inputOf(draft));
  const out: FieldKey[] = [];
  if (a.arcId !== b.arcId || a.week !== b.week) out.push("place");
  if (a.scryfallId !== b.scryfallId) out.push("card");
  if (a.title !== b.title) out.push("title");
  if (a.hook !== b.hook) out.push("hook");
  if (a.writer !== b.writer) out.push("writer");
  if (a.body !== b.body) out.push("story");
  if (a.artNote !== b.artNote) out.push("art");
  if (!sameSources(a.sources, b.sources)) out.push("sources");
  return out;
}

/** The field a refusal is shown under; null for one shown in the pending bar. */
export function fieldOf(error: Exclude<LoreWriteResult, { ok: true }>["error"]): FieldKey | null {
  switch (error) {
    case "arc":
    case "week":
    case "taken":
    case "out":
    case "past":
      return "place";
    case "card":
      return "card";
    case "title":
    case "hook":
    case "writer":
      return error;
    case "body":
      return "story";
    case "art":
      return "art";
    case "sources":
    case "source":
      return "sources";
    default:
      return null;
  }
}

function Field({ label, hint, aside, error, children }: { label: string; hint?: string; aside?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-[6px]">
      <span className="flex items-baseline gap-[8px]">
        <span className="text-[12.5px] text-[color:var(--fg-muted)]">{label}</span>
        {aside && <span className="ml-auto font-mono text-[10.5px] text-[color:var(--fg-faint)]">{aside}</span>}
      </span>
      {children}
      {hint && <span className="text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{hint}</span>}
      {error && (
        <span role="alert" className={ERROR}>
          {error}
        </span>
      )}
    </label>
  );
}

function Select({ label, value, onChange, disabled, children }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <span className="relative flex min-w-0">
      <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${FIELD} appearance-none pr-[32px] disabled:opacity-50`}>
        {children}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-[12px] top-1/2 -translate-y-1/2 text-[12px] text-[color:var(--fg-muted)]">
        ▾
      </span>
    </span>
  );
}

function Check({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-start gap-[9px] text-[13px] leading-[1.45]">
      <span
        aria-hidden
        className={`mt-[1px] flex h-[16px] w-[16px] flex-none items-center justify-center rounded-full border-[1.5px] border-solid text-[10px] ${
          ok ? "border-[color:var(--success)] bg-[color:var(--success)] text-[color:var(--bg)]" : "border-[color:var(--fg-faint)] text-transparent"
        }`}
      >
        ✓
      </span>
      <span className={ok ? "text-[color:var(--fg-body)]" : "text-[color:var(--fg)]"}>
        {text}
        <span className="sr-only">{`, ${ok ? copy.done : copy.notDone}`}</span>
      </span>
    </li>
  );
}

type Pick = NonNullable<Draft["card"]>;

/** Card: the picked printing, and the inline picker (name → cards → printings). Each step is a Waits press. */
function CardPicker({ card, error, onPick }: { card: Draft["card"]; error: string | null; onPick: (c: Pick) => void }) {
  const [open, setOpen] = useState(card === null);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState<{ oracleId: string; name: string }[] | null>(null);
  const [named, setNamed] = useState<{ oracleId: string; name: string } | null>(null);
  const [prints, setPrints] = useState<LorePrinting[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const run = (key: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    setFailure(null);
    startTransition(async () => {
      try {
        await task();
      } catch (e) {
        captureClientError("admin.lore-card", e);
        setFailure(copy.findFailed);
      }
      setBusy(null);
    });
  };
  const find = () => {
    const q = query.trim();
    if (!q) return;
    run("find", async () => {
      const hits = await findLoreCards(q);
      if (hits === null) return setFailure(copy.findFailed);
      setNamed(null);
      setPrints(null);
      setCards(hits);
    });
  };
  const choose = (c: { oracleId: string; name: string }) =>
    run(`card:${c.oracleId}`, async () => {
      const rows = await findLorePrintings(c.oracleId);
      if (rows === null) return setFailure(copy.findFailed);
      setNamed(c);
      setPrints(rows);
    });
  const pick = (p: LorePrinting) =>
    run(`print:${p.scryfallId}`, async () => {
      const lines = await readLorePick(p.scryfallId);
      if (!lines) return setFailure(copy.errors.card);
      onPick(lines);
      setOpen(false);
      setCards(null);
      setPrints(null);
      setNamed(null);
      setQuery("");
    });

  return (
    <div className="flex min-w-0 flex-col gap-[6px]">
      <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.card}</span>
      {card && (
        <div data-testid="lore-card" className={`${BOX} flex items-center gap-[12px] px-[12px] py-[10px]`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image */}
          {card.image && <img src={card.image} alt="" className="block h-[64px] w-[46px] flex-none rounded-[3px] object-cover" />}
          <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="text-[14px] font-medium text-[color:var(--fg)] [overflow-wrap:anywhere]">{card.name}</span>
            <span className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">{`${card.setName} · #${card.collectorNumber}`}</span>
            {card.artist && <span className="text-[12px] text-[color:var(--fg-muted)]">{copy.artBy(card.artist)}</span>}
          </span>
          {!open && (
            <button type="button" onClick={() => setOpen(true)} className={`${LINK} min-h-[32px] flex-none`}>
              {copy.change}
            </button>
          )}
        </div>
      )}
      {open && (
        <div data-testid="lore-card-picker" className={`${BOX} flex flex-col gap-[10px] px-[12px] py-[12px]`}>
          {!named ? (
            <>
              <form
                className="flex gap-[8px]"
                onSubmit={(e) => {
                  e.preventDefault();
                  find();
                }}
              >
                <input aria-label={copy.findCard} placeholder={copy.findCard} value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" className={FIELD} />
                <span className={`${BUSY_HOST} flex flex-none rounded-[8px]`}>
                  <button type="submit" {...waiting(busy === "find")} className={`${SECONDARY} flex-none`}>
                    {copy.find}
                  </button>
                  <BusyEdge busy={busy === "find"} />
                </span>
              </form>
              {cards && cards.length === 0 && <p className={MUTED}>{copy.noCards}</p>}
              {cards && cards.length > 0 && (
                <ul className="m-0 flex list-none flex-col p-0">
                  {cards.slice(0, 12).map((c) => (
                    <li key={c.oracleId} className={`${BUSY_HOST} rounded-[6px]`}>
                      <button
                        type="button"
                        onClick={() => choose(c)}
                        {...waiting(busy === `card:${c.oracleId}`)}
                        className="flex min-h-[40px] w-full cursor-pointer items-center border-0 bg-transparent px-[4px] text-left text-[14px] text-[color:var(--fg)]"
                      >
                        {c.name}
                      </button>
                      <BusyEdge busy={busy === `card:${c.oracleId}`} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <span className="flex items-baseline gap-[10px]">
                <span className="text-[13px] font-medium text-[color:var(--fg)]">{copy.pickPrinting(named.name)}</span>
                <button
                  type="button"
                  onClick={() => {
                    setNamed(null);
                    setPrints(null);
                  }}
                  className={`${LINK} ml-auto min-h-[32px]`}
                >
                  {copy.backToCards}
                </button>
              </span>
              {prints && prints.length === 0 && <p className={MUTED}>{copy.noCards}</p>}
              <ul className="m-0 grid list-none grid-cols-3 gap-[10px] p-0 sm:grid-cols-5">
                {(prints ?? []).map((p) => (
                  <li key={p.scryfallId} className={`${BUSY_HOST} rounded-[6px]`}>
                    <button
                      type="button"
                      onClick={() => pick(p)}
                      {...waiting(busy === `print:${p.scryfallId}`)}
                      aria-label={`${named.name}, ${p.setName} #${p.collectorNumber}`}
                      className="flex w-full cursor-pointer flex-col gap-[4px] border-0 bg-transparent p-0 text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image */}
                      {p.image && <img src={p.image} alt="" loading="lazy" className="block aspect-[488/680] w-full rounded-[5px] object-cover" />}
                      <span className="font-mono text-[10px] leading-[1.35] text-[color:var(--fg-muted)]">{`${p.setName}${p.year ? ` · ${p.year}` : ""}`}</span>
                    </button>
                    <BusyEdge busy={busy === `print:${p.scryfallId}`} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {failure && <p role="alert" className={ERROR}>{failure}</p>}
          {card && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setFailure(null);
              }}
              className={`${LINK} min-h-[32px] self-start`}
            >
              {copy.cancel}
            </button>
          )}
        </div>
      )}
      <span className="text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.cardHint}</span>
      {error && (
        <span role="alert" className={ERROR}>
          {error}
        </span>
      )}
    </div>
  );
}

/** Wizards sources: the rows, Add from story posts (the matched and recent posts) and Add a link. All Instant: they edit the draft. */
function Sources({
  sources,
  posts,
  error,
  onChange,
}: {
  sources: LoreSource[];
  posts: LoreEditorPage["posts"];
  error: string | null;
  onChange: (next: LoreSource[]) => void;
}) {
  const [adding, setAdding] = useState<"posts" | "link" | null>(null);
  const [link, setLink] = useState<LoreSource>({ title: "", by: "", url: "", kind: "read" });
  const [bad, setBad] = useState(false);
  const full = sources.length >= SOURCES_MAX;
  const unused = posts.filter((p) => !sources.some((s) => s.url === p.url));

  const addLink = () => {
    const next = { title: link.title.trim(), by: link.by.trim(), url: link.url.trim(), kind: link.kind };
    if (!next.title || !/^https:\/\/\S+$/.test(next.url)) return setBad(true);
    onChange([...sources, next]);
    setLink({ title: "", by: "", url: "", kind: "read" });
    setBad(false);
    setAdding(null);
  };

  return (
    <div className="flex min-w-0 flex-col gap-[8px]">
      <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.sources}</span>
      {sources.length === 0 ? (
        <p className={MUTED}>{copy.noSources}</p>
      ) : (
        <ul data-testid="lore-sources" className={`m-0 list-none p-0 ${BOX}`}>
          {sources.map((s, i) => (
            <li key={`${s.url}:${i}`} className={ROW}>
              <span className={`${TAG} mt-[2px] flex-none border-[color:var(--border-strong)] text-[color:var(--fg-muted)]`}>{s.kind === "read" ? copy.read : copy.listen}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                <ExternalLink href={s.url} label={s.title} className="text-[13.5px] text-[color:var(--fg)]" />
                {s.by && <span className="text-[12px] text-[color:var(--fg-muted)]">{s.by}</span>}
              </span>
              <button type="button" aria-label={`${copy.remove}: ${s.title}`} onClick={() => onChange(sources.filter((_, j) => j !== i))} className={`${LINK} min-h-[32px] flex-none`}>
                {copy.remove}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <span className="flex flex-wrap gap-x-[18px] gap-y-[4px]">
          <button type="button" aria-expanded={adding === "posts"} onClick={() => setAdding(adding === "posts" ? null : "posts")} className={`${LINK} min-h-[32px]`}>
            {copy.addFromPosts}
          </button>
          <button type="button" aria-expanded={adding === "link"} onClick={() => setAdding(adding === "link" ? null : "link")} className={`${LINK} min-h-[32px]`}>
            {copy.addLink}
          </button>
        </span>
      )}
      {adding === "posts" && !full && (
        <div data-testid="lore-add-posts" className={`${BOX} flex flex-col`}>
          {unused.length === 0 ? (
            <p className={`${MUTED} px-[14px] py-[12px]`}>{copy.noStoryPosts}</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {unused.map((p) => (
                <li key={p.url} className={ROW}>
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="text-[13.5px] text-[color:var(--fg)] [overflow-wrap:anywhere]">{p.title}</span>
                    <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{p.date}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${copy.add}: ${p.title}`}
                    onClick={() => {
                      onChange([...sources, { title: p.title, by: p.date, url: p.url, kind: "read" }]);
                      setAdding(null);
                    }}
                    className={`${LINK} min-h-[32px] flex-none`}
                  >
                    {copy.add}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {adding === "link" && !full && (
        <div data-testid="lore-add-link" className={`${BOX} grid grid-cols-[minmax(0,1fr)] gap-[10px] px-[14px] py-[12px] md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]`}>
          <Field label={copy.sourceTitle}>
            <input aria-label={copy.sourceTitle} value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} autoComplete="off" className={FIELD} />
          </Field>
          <Field label={copy.sourceBy} hint={copy.sourceByHint}>
            <input aria-label={copy.sourceBy} value={link.by} onChange={(e) => setLink({ ...link, by: e.target.value })} autoComplete="off" className={FIELD} />
          </Field>
          <Field label={copy.sourceUrl}>
            <input aria-label={copy.sourceUrl} type="url" inputMode="url" value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} autoComplete="off" className={`${FIELD} font-mono`} />
          </Field>
          <Field label={copy.sourceKind}>
            <Select label={copy.sourceKind} value={link.kind} onChange={(v) => setLink({ ...link, kind: v === "listen" ? "listen" : "read" })}>
              <option value="read">{copy.read}</option>
              <option value="listen">{copy.listen}</option>
            </Select>
          </Field>
          {bad && <p role="alert" className={`${ERROR} md:col-span-2`}>{copy.sourceBad}</p>}
          <span className="flex gap-[10px] md:col-span-2">
            <button type="button" onClick={addLink} className={`${SECONDARY} flex-none`}>
              {copy.add}
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(null);
                setBad(false);
              }}
              className={`${LINK} min-h-[32px]`}
            >
              {copy.cancel}
            </button>
          </span>
        </div>
      )}
      <span className="text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.sourcesHint}</span>
      {error && (
        <span role="alert" className={ERROR}>
          {error}
        </span>
      )}
    </div>
  );
}

export function LoreEditor({ page }: { page: LoreEditorPage }) {
  const router = useRouter();
  const saved = page.piece;
  const savedDraft = useMemo(() => draftOf(saved), [saved]);
  const [draft, setDraft] = useState<Draft>(savedDraft);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [fieldError, setFieldError] = useState<FieldError>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [stateBusy, setStateBusy] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // The clock is read once, at mount: a Monday passing while the editor is open is caught by the server's "past".
  const [openedAt] = useState(() => Date.now());
  const reasonId = useId();

  const arc = arcById(draft.arcId);
  const weeks = arc?.weeks.length ?? 0;
  const monday = arc ? mondayOf(arc, draft.week) : null;
  const mondayLabel = monday ? `Mon ${shortDay(monday)}` : "";
  const dateLabel = monday && saved.state === "out" ? copy.outOn(shortDay(monday)) : mondayLabel;
  const changed = changedFields(savedDraft, draft);
  const dirty = saved.id === null || changed.length > 0;
  const checks = readiness(inputOf(draft));
  const missing = checks.filter((c) => !c.ok).length;
  const gone = arc ? publishAt(arc, draft.week).getTime() <= openedAt : true;
  const isOut = saved.state === "out";
  const words = wordCount(draft.body);

  const err = (f: FieldKey) => (fieldError?.field === f ? fieldError.text : null);
  const errorText = (e: Exclude<LoreWriteResult, { ok: true }>["error"]) => copy.errors[e] ?? copy.errors.failed;

  const edit = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setFieldError(null);
    setFailure(null);
    setStateError(null);
  };
  const undo = () => {
    setDraft(savedDraft);
    setFieldError(null);
    setFailure(null);
  };

  function save() {
    if (saving) return;
    const input = normalizePiece(inputOf(draft));
    const bad: PieceRefusal | null = checkPiece(input);
    if (bad) {
      const field = fieldOf(bad);
      if (field) setFieldError({ field, text: copy.errors[bad] });
      else setFailure(copy.errors[bad]);
      return;
    }
    setSaving(true);
    setFailure(null);
    // The draft as pressed: keystrokes typed while the save is out are kept, not overwritten by what was sent.
    const sent = draft;
    startTransition(async () => {
      let result: LoreWriteResult;
      try {
        result = await saveLorePiece(saved.id, input);
      } catch (e) {
        captureClientError("admin.lore-save", e);
        setSaving(false);
        setFailure(copy.errors.unknown);
        router.refresh();
        return;
      }
      if (result.ok) {
        // A create stays busy until its page opens, so a second press can't create it twice.
        if (!saved.id) {
          router.push(`/admin/lore/${result.id}`);
          return;
        }
        setSaving(false);
        // The trimmed draft is what was stored; take it only if nothing was typed while the save was out.
        setDraft((d) => (d === sent ? { ...d, title: input.title, hook: input.hook, writer: input.writer, body: input.body, artNote: input.artNote, sources: input.sources } : d));
        return;
      }
      setSaving(false);
      const field = fieldOf(result.error);
      if (field) setFieldError({ field, text: errorText(result.error) });
      else setFailure(errorText(result.error));
    });
  }

  function flip(action: (id: string) => Promise<LoreWriteResult>, where: string) {
    if (stateBusy || !saved.id) return;
    const id = saved.id;
    setStateBusy(true);
    setStateError(null);
    startTransition(async () => {
      try {
        const result = await action(id);
        if (!result.ok) setStateError(errorText(result.error));
      } catch (e) {
        captureClientError(where, e);
        setStateError(copy.errors.unknown);
        router.refresh();
      }
      setStateBusy(false);
    });
  }

  function remove() {
    if (deleting || !saved.id) return;
    const id = saved.id;
    setDeleting(true);
    setDeleteError(null);
    startTransition(async () => {
      try {
        // A delete that lands redirects to the list (it throws); only a refusal returns.
        const result = await deleteLorePiece(id, saved.title || copy.untitled);
        if (result.ok) {
          router.push("/admin/lore");
          return;
        }
        setDeleteError(errorText(result.error));
      } catch (e) {
        unstable_rethrow(e);
        captureClientError("admin.lore-delete", e);
        setDeleteError(copy.errors.unknown);
      }
      setDeleting(false);
    });
  }

  const preview = useMemo(() => {
    const out = new Map(Object.entries(page.out[draft.arcId] ?? {}).map(([w, v]) => [Number(w), v] as const));
    return pieceData(
      { arcId: draft.arcId, week: draft.week, title: draft.title, hook: draft.hook, writer: draft.writer, body: draft.body, artNote: draft.artNote, sources: draft.sources },
      draft.card,
      out,
    );
  }, [page.out, draft]);

  const blockedReason = !saved.id || changed.length > 0 ? copy.scheduleSaveFirst : missing === 1 ? copy.scheduleBlockedOne : missing > 1 ? copy.scheduleBlocked(missing) : gone ? copy.scheduleGone : null;

  const side = (
    <div className="flex min-w-0 flex-col gap-[12px]">
      <section aria-labelledby="lore-ready" data-testid="lore-ready" className={`${BOX} flex flex-col gap-[10px] px-[14px] py-[13px] md:px-[16px]`}>
        <h2 id="lore-ready" className="m-0 text-[14px] font-semibold text-[color:var(--fg)]">
          {copy.ready}
        </h2>
        <ul className="m-0 flex list-none flex-col gap-[7px] p-0">
          {checks.map((c) => (
            <Check key={c.key} ok={c.ok} text={copy.checks[c.key]} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="lore-schedule" data-testid="lore-schedule" className={`${BOX} flex flex-col gap-[10px] px-[14px] py-[13px] md:px-[16px]`}>
        <h2 id="lore-schedule" className="m-0 text-[14px] font-semibold text-[color:var(--fg)]">
          {copy.scheduleHead}
        </h2>
        {saved.state === "draft" ? (
          <>
            <span className={`${BUSY_HOST} flex rounded-[10px] md:rounded-[8px]`}>
              <button
                type="button"
                disabled={blockedReason !== null}
                aria-describedby={blockedReason ? reasonId : undefined}
                onClick={() => flip(scheduleLorePiece, "admin.lore-schedule")}
                {...waiting(stateBusy)}
                className={`${PRIMARY} w-full ${UNAVAILABLE_FILLED}`}
              >
                {copy.schedule(mondayLabel)}
              </button>
              <BusyEdge busy={stateBusy} />
            </span>
            {blockedReason && (
              <p id={reasonId} className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
                {blockedReason}
              </p>
            )}
          </>
        ) : saved.state === "scheduled" ? (
          <>
            <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{copy.scheduled(mondayLabel)}</p>
            <span className={`${BUSY_HOST} flex rounded-[8px]`}>
              {/* Held while edits are unsaved: unscheduling remounts the editor on the stored piece (keyed on its state). */}
              <button
                type="button"
                disabled={changed.length > 0}
                aria-describedby={changed.length > 0 ? reasonId : undefined}
                onClick={() => flip(unscheduleLorePiece, "admin.lore-unschedule")}
                {...waiting(stateBusy)}
                className={`${SECONDARY} w-full ${UNAVAILABLE_OUTLINED}`}
              >
                {copy.unschedule}
              </button>
              <BusyEdge busy={stateBusy} />
            </span>
            {changed.length > 0 && (
              <p id={reasonId} className="m-0 text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">
                {copy.scheduleSaveFirst}
              </p>
            )}
          </>
        ) : (
          <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)]">{copy.out(mondayLabel)}</p>
        )}
        {stateError && (
          <p role="alert" className={ERROR}>
            {stateError}
          </p>
        )}
      </section>
    </div>
  );

  const pending = dirty && (
    <div
      data-testid="lore-pending"
      className="flex flex-col items-stretch gap-[14px] rounded-[12px] border border-solid border-[color:var(--accent)] bg-[color:var(--surface-raised)] p-[14px] md:flex-row md:items-center md:px-[16px]"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
        <span className="text-[14px] font-semibold text-[color:var(--fg)]">{copy.pendingTitle}</span>
        {changed.length > 0 && <span className="text-pretty text-[13px] leading-[1.55] text-[color:var(--fg-body)]">{copy.pendingLines(changed.map((f) => copy.fields[f]).join(", "))}</span>}
        {failure && (
          <p role="alert" className={ERROR}>
            {failure}
          </p>
        )}
      </div>
      <div className="flex flex-none justify-end gap-[10px]">
        {saved.id && (
          <button
            type="button"
            onClick={() => {
              if (!saving) undo();
            }}
            {...held(saving)}
            className={`${SECONDARY} flex-1 md:flex-none`}
          >
            {copy.undo}
          </button>
        )}
        <span className={`${BUSY_HOST} flex flex-1 rounded-[10px] md:flex-none md:rounded-[8px]`}>
          <button type="button" onClick={save} {...waiting(saving)} className={`${PRIMARY} w-full`}>
            {saved.id === null ? copy.create : saved.state === "draft" ? copy.saveDraft : copy.save}
          </button>
          <BusyEdge busy={saving} />
        </span>
      </div>
    </div>
  );

  const del = saved.state === "draft" && saved.id && (
    <button
      type="button"
      onClick={() => {
        setDeleteError(null);
        setConfirming(true);
      }}
      className="min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-[13px] text-[color:var(--danger)] md:min-h-[32px]"
    >
      {copy.delete}
    </button>
  );

  return (
    <div className="flex flex-col gap-[14px] px-[16px] pb-[28px] pt-[16px] md:px-[28px] md:pb-[40px] md:pt-[20px]">
      <div className="flex flex-wrap items-center gap-[10px]">
        <SegmentedSwitch
          kind="tabs"
          size="compact"
          fill
          ariaLabel={copy.tabs.label}
          segments={[
            { value: "write", label: copy.tabs.write },
            { value: "preview", label: copy.tabs.preview },
          ]}
          value={tab}
          onChange={setTab}
        />
        <span className="flex items-center gap-[8px]">
          <StateTag state={saved.state} />
          <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{dateLabel}</span>
        </span>
      </div>

      {tab === "preview" ? (
        <>
          <p className="m-0 text-[12.5px] text-[color:var(--fg-muted)]">{copy.previewNote}</p>
          {preview ? (
            <div data-testid="lore-preview" className="overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--bg)]">
              <LorePieceView piece={preview} everyWeekHref={null} />
            </div>
          ) : (
            <p className={MUTED}>{copy.previewEmpty}</p>
          )}
          {pending}
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-[22px] min-[1100px]:grid-cols-[minmax(0,1fr)_320px] min-[1100px]:gap-[28px]">
          <div className="flex min-w-0 flex-col gap-[16px]">
            <div className="flex min-w-0 flex-col gap-[6px]">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] gap-[12px] md:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
                <Field label={copy.arc}>
                  <Select
                    label={copy.arc}
                    value={draft.arcId}
                    disabled={isOut}
                    onChange={(v) => {
                      const next = arcById(v);
                      edit({ arcId: v, week: next && draft.week > next.weeks.length ? 1 : draft.week });
                    }}
                  >
                    {!arc && <option value={draft.arcId}>{copy.errors.arc}</option>}
                    {LORE_ARCS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={copy.week}>
                  <Select label={copy.week} value={String(draft.week)} disabled={isOut} onChange={(v) => edit({ week: Number(v) })}>
                    {Array.from({ length: weeks }, (_, i) => (
                      <option key={i + 1} value={String(i + 1)}>
                        {`${i + 1} · ${arc?.weeks[i].label ?? ""}`}
                      </option>
                    ))}
                  </Select>
                </Field>
                <p className="col-span-2 m-0 text-[12.5px] text-[color:var(--fg-muted)] md:hidden">
                  {`${copy.monday} `}
                  <span className="font-mono text-[12.5px] text-[color:var(--fg)]">{mondayLabel}</span>
                  {`, ${copy.mondayTime}`}
                </p>
                <div className="hidden min-w-0 flex-col gap-[6px] md:flex">
                  <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.monday}</span>
                  <span className="flex h-[44px] items-center font-mono text-[13.5px] text-[color:var(--fg)] md:h-[38px]">{mondayLabel}</span>
                  <span className="text-[12px] leading-[1.5] text-[color:var(--fg-faint)]">{copy.mondayHint}</span>
                </div>
              </div>
              {err("place") && (
                <span role="alert" className={ERROR}>
                  {err("place")}
                </span>
              )}
            </div>

            <CardPicker card={draft.card} error={err("card")} onPick={(card) => edit({ card })} />

            <Field label={copy.title} hint={copy.titleHint(TITLE_MAX - draft.title.trim().length)} error={err("title")}>
              <input aria-label={copy.title} value={draft.title} onChange={(e) => edit({ title: e.target.value })} autoComplete="off" className={FIELD} />
            </Field>
            <Field label={copy.hook} hint={copy.hookHint} error={err("hook")}>
              <input aria-label={copy.hook} value={draft.hook} onChange={(e) => edit({ hook: e.target.value })} autoComplete="off" className={FIELD} />
            </Field>
            <Field label={copy.writer} hint={copy.writerHint} error={err("writer")}>
              <input aria-label={copy.writer} value={draft.writer} onChange={(e) => edit({ writer: e.target.value })} autoComplete="off" className={`${FIELD} md:max-w-[320px]`} />
            </Field>
            <Field label={copy.story} hint={copy.storyHint} aside={copy.storyCount(words, readMinutes(draft.body))} error={err("story")}>
              <textarea aria-label={copy.story} value={draft.body} onChange={(e) => edit({ body: e.target.value })} rows={14} className={AREA} />
            </Field>
            <Field label={copy.art} hint={copy.artHint} error={err("art")}>
              <textarea aria-label={copy.art} value={draft.artNote} onChange={(e) => edit({ artNote: e.target.value })} rows={3} className={AREA} />
            </Field>

            <Sources sources={draft.sources} posts={page.posts} error={err("sources")} onChange={(sources) => edit({ sources })} />

            {pending}
            {del && <div className="hidden min-[1100px]:flex">{del}</div>}
          </div>
          <div className="min-[1100px]:sticky min-[1100px]:top-[calc(var(--header-offset,0px)+var(--admin-head-h,0px)+16px)] min-[1100px]:self-start">{side}</div>
          {del && <div className="flex min-[1100px]:hidden">{del}</div>}
        </div>
      )}

      {confirming && (
        <ConfirmFrame
          title={copy.deleteTitle}
          lead={copy.deleteLead(saved.title || copy.untitled)}
          facts={[]}
          cancelLabel={copy.cancel}
          confirmLabel={copy.deleteConfirm}
          tone="danger"
          pending={deleting}
          onCancel={() => {
            if (deleting) return;
            setConfirming(false);
            setDeleteError(null);
          }}
          onConfirm={remove}
        >
          {deleteError && (
            <p role="alert" className="m-0 text-[13px] text-[color:var(--warning)]">
              {deleteError}
            </p>
          )}
        </ConfirmFrame>
      )}
    </div>
  );
}
