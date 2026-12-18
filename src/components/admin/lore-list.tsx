"use client";

// Admin › Lore's list (addendum M1–M3), after the Groups list: the gap line, Coming up by Monday, the pieces Out, the
// arcs (read-only: they live in `lib/lore/arcs.ts`, readiness A1), and the Wizards story posts to match to a set. Arcs and
// posts sit in a right column from 1100px.

import Link from "next/link";
import { useState, useTransition } from "react";
import { matchLoreStoryPost } from "../../app/admin/lore/actions";
import type { LoreListPage, LoreSlot, LoreState, StoryPostRow } from "../../lib/admin/lore-read";
import { loreAdminCopy as copy } from "../../lib/copy/admin-lore";
import { shortDay } from "../../lib/lore/view";
import { captureClientError } from "../../lib/sentry/capture-client";
import { MutationError } from "../decks/mutation-error";
import { PendingReporter } from "../shell/pending-reporter";
import { ExternalLink } from "../ui/external-link";
import { UNAVAILABLE_OUTLINED } from "../ui/button";
import { BUSY_HOST, BusyEdge, held, waiting } from "../ui/pending-mark";
import { SectionHead } from "./costs-detail";

const LINK = "text-[13px] text-[color:var(--accent-text)]";
const FIELD =
  "h-[44px] w-full min-w-0 rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[12px] text-[16px] text-[color:var(--fg)] md:h-[38px] [@media(pointer:fine)]:md:text-[13.5px]";
const BOX = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const ROW = "flex items-start gap-[12px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[12px] first:border-t-0 md:px-[16px]";
const TAG = "whitespace-nowrap rounded-[4px] border border-solid px-[6px] py-[2px] font-mono text-[9.5px] uppercase tracking-[0.08em]";
const MUTED = "m-0 text-[13px] leading-[1.6] text-[color:var(--fg-muted)]";

export function StateTag({ state }: { state: LoreState | "empty" | "off" }) {
  const tone =
    state === "scheduled"
      ? "border-[color:var(--accent)] text-[color:var(--accent-text)]"
      : state === "empty"
        ? "border-[color:var(--warning)] text-[color:var(--warning)]"
        : state === "out"
          ? "border-[color:var(--border)] text-[color:var(--fg-faint)]"
          : "border-[color:var(--border-strong)] text-[color:var(--fg-muted)]";
  return <span className={`${TAG} ${tone}`}>{copy.state[state]}</span>;
}

/** The date column: text, not a heading (readiness clarification 13). */
const Day = ({ d }: { d: string }) => <span className="w-[52px] flex-none pt-[1px] font-mono text-[12px] text-[color:var(--fg-body)]">{d}</span>;

function EditLink({ href, label = copy.edit, name }: { href: string; label?: string; name: string }) {
  return (
    <Link href={href} aria-label={`${label}: ${name}`} className={`${LINK} flex-none`}>
      {label}
      <PendingReporter href={href} />
    </Link>
  );
}

function SlotRow({ slot }: { slot: LoreSlot }) {
  const day = shortDay(slot.monday);
  if (slot.kind === "off")
    return (
      <li className={ROW}>
        <Day d={day} />
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span>
            <StateTag state="off" />
          </span>
          <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.offLine}</span>
        </span>
      </li>
    );
  if (slot.kind === "empty") {
    const href = `/admin/lore/new?arc=${encodeURIComponent(slot.arcId)}&week=${slot.week}`;
    return (
      <li className={ROW}>
        <Day d={day} />
        <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
          <span>
            <StateTag state="empty" />
          </span>
          <span className="text-[12.5px] text-[color:var(--fg-muted)]">{copy.emptyLine(slot.arc, slot.week, slot.weeks)}</span>
        </span>
        <EditLink href={href} label={copy.write} name={`${slot.arc}, ${copy.weekOf(slot.week, slot.weeks)}`} />
      </li>
    );
  }
  const title = slot.title || copy.untitled;
  const meta = [`${slot.arc} · ${copy.weekOf(slot.week, slot.weeks)}`, slot.card, slot.writer && copy.by(slot.writer), slot.state === "draft" && copy.words(slot.words)]
    .filter(Boolean)
    .join(" · ");
  return (
    <li className={ROW}>
      <Day d={day} />
      <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
        <span className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
          <span className="min-w-0 text-[14px] font-medium text-[color:var(--fg)] [overflow-wrap:anywhere]">{title}</span>
          <StateTag state={slot.state} />
        </span>
        <span className="text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)] [overflow-wrap:anywhere]">{meta}</span>
      </span>
      <EditLink href={`/admin/lore/${slot.id}`} name={title} />
    </li>
  );
}

/**
 * One story post: its link and date, the set picker (prefilled with the guess) and Save, a Waits press; the post then
 * leaves the list. Save is its own press, not a change event, so the prefilled guess itself can be saved.
 */
function PostRow({ post, sets }: { post: StoryPostRow; sets: LoreListPage["sets"] }) {
  const [value, setValue] = useState(post.guess ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const save = () => {
    if (pending || value === "") return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await matchLoreStoryPost(post.url, value === "none" ? null : value);
        if (!result.ok) setError(result.error === "set" || result.error === "post" ? copy.errors[result.error] : copy.matchFailed);
      } catch (e) {
        captureClientError("admin.lore-match", e);
        setError(copy.matchFailed);
      }
    });
  };
  return (
    <li className="flex flex-col gap-[8px] border-0 border-t border-solid border-[color:var(--border)] px-[14px] py-[12px] first:border-t-0 md:px-[16px]">
      <span className="flex flex-col gap-[2px]">
        <ExternalLink href={post.url} label={post.title} className="text-[13.5px] text-[color:var(--fg)]" />
        <span className="font-mono text-[10.5px] text-[color:var(--fg-faint)]">{post.date}</span>
      </span>
      <span className="flex min-w-0 gap-[8px]">
        <span className="relative flex min-w-0 flex-1">
          <select
            aria-label={copy.matchTo(post.title)}
            value={value}
            onChange={(e) => {
              if (pending) return;
              setValue(e.target.value);
              setError(null);
            }}
            {...held(pending)}
            className={`${FIELD} appearance-none pr-[32px] ${value ? "" : "text-[color:var(--fg-muted)]"}`}
          >
            <option value="" disabled>{copy.matchPick}</option>
            {sets.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
            <option value="none">{copy.matchNone}</option>
          </select>
          <span aria-hidden className="pointer-events-none absolute right-[12px] top-1/2 -translate-y-1/2 text-[12px] text-[color:var(--fg-muted)]">▾</span>
        </span>
        <span className={`${BUSY_HOST} flex flex-none rounded-[8px]`}>
          <button
            type="button"
            disabled={value === ""}
            onClick={save}
            {...waiting(pending)}
            aria-label={`${copy.matchSave}: ${copy.matchTo(post.title)}`}
            className={`h-[44px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[16px] text-[14px] text-[color:var(--fg)] md:h-[38px] ${UNAVAILABLE_OUTLINED}`}
          >
            {copy.matchSave}
          </button>
          <BusyEdge busy={pending} />
        </span>
      </span>
      {error && <MutationError message={error} />}
    </li>
  );
}

export function LoreList({ page }: { page: LoreListPage }) {
  const gap = page.slots.find((s) => s.kind === "empty");
  return (
    <div className="flex flex-col gap-[12px] px-[16px] pb-[28px] pt-[16px] md:px-[28px] md:pb-[40px] md:pt-[22px]">
      {gap && <p role="status" className="m-0 text-pretty text-[13px] leading-[1.6] text-[color:var(--warning)]">{copy.gap(`Mon ${shortDay(gap.monday)}`)}</p>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-[28px] gap-y-[12px] min-[1100px]:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-[12px]">
          <div className="flex items-end gap-[10px]">
            <SectionHead title={copy.upNext} meta={copy.upNextMeta(page.slots.length)} />
            <Link href="/admin/lore/new" className={`${LINK} ml-auto inline-flex min-h-[32px] items-center`}>
              {copy.newPiece}
              <PendingReporter href="/admin/lore/new" />
            </Link>
          </div>
          <ul data-testid="lore-coming-up" className={`m-0 list-none p-0 ${BOX}`}>
            {page.slots.map((s) => <SlotRow key={s.monday} slot={s} />)}
          </ul>

          <SectionHead title={copy.published} meta={copy.publishedMeta(page.outTotal)} />
          {page.out.length ? (
            <ul data-testid="lore-out" className={`m-0 list-none p-0 ${BOX}`}>
              {page.out.map((o) => (
                <li key={o.id} className={ROW}>
                  <Day d={o.date} />
                  <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                    <span className="text-[14px] text-[color:var(--fg)] [overflow-wrap:anywhere]">{o.title}</span>
                    <span className="text-[12.5px] text-[color:var(--fg-muted)]">{[`${o.arc} · ${copy.weekOf(o.week, o.weeks)}`, o.writer && copy.by(o.writer)].filter(Boolean).join(" · ")}</span>
                  </span>
                  <EditLink href={`/admin/lore/${o.id}`} name={o.title} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={MUTED}>{copy.noneOut}</p>
          )}
          {page.outMore && (
            <Link href={page.allOut ? "/admin/lore" : "/admin/lore?out=all"} scroll={false} className={`${LINK} inline-flex min-h-[32px] items-center self-start`}>
              {page.allOut ? copy.showFewer : copy.showAll(page.outTotal)}
              <PendingReporter href={page.allOut ? "/admin/lore" : "/admin/lore?out=all"} />
            </Link>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-[12px]">
          <SectionHead title={copy.arcs} meta={copy.arcsMeta(page.arcs.length)} />
          <ul data-testid="lore-arcs" className={`m-0 list-none p-0 ${BOX}`}>
            {page.arcs.map((a) => (
              <li key={a.id} className={ROW}>
                <span className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <span className="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
                    <span className="min-w-0 text-[14px] font-medium text-[color:var(--fg)]">{a.name}</span>
                    <span className={`${TAG} border-[color:var(--border-strong)] text-[color:var(--fg-muted)]`}>{copy.arcKind[a.kind]}</span>
                  </span>
                  <span className="text-[12.5px] text-[color:var(--fg-muted)]">
                    <span className="font-mono text-[11px]">{a.span}</span>
                    {` · ${copy.arcProgress(a.out, a.weeks)}`}
                  </span>
                </span>
              </li>
            ))}
          </ul>

          <SectionHead title={copy.posts} meta={copy.postsMeta(page.postsTotal)} />
          <p className="m-0 text-pretty text-[12.5px] leading-[1.5] text-[color:var(--fg-muted)]">{copy.postsHint}</p>
          {page.posts.length ? (
            <ul data-testid="lore-posts" className={`m-0 list-none p-0 ${BOX}`}>
              {page.posts.map((p) => <PostRow key={p.url} post={p} sets={page.sets} />)}
            </ul>
          ) : (
            <p className={MUTED}>{copy.noPosts}</p>
          )}
        </div>
      </div>
    </div>
  );
}
