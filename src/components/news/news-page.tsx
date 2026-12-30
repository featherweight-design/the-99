// One feature, on a page of its own (`/new/<slug>`; handoff `design/design_handoff_the99_feature_posts/`): Hugh's note on why it was
// built, how it works with a picture a step, what went into it, and where to find it. The words are `lib/copy/news-posts.ts`.

import Link from "next/link";
import type { ReactNode } from "react";
import { paragraphsOf } from "../../lib/copy-editor/validate";
import { creatorNoteCopy } from "../../lib/copy/discovery";
import { newsCopy as c } from "../../lib/copy/news";
import type { NewsPost } from "../../lib/news/posts";
import { SHOTS, type ShotId } from "../../lib/news/shots";
import type { Yours } from "../../lib/news/yours";
import { CreatorFace } from "../about/reference/creator-face";
import { DeckBox, DeckBoxBand } from "../decks/deck-box";
import { NavIcon } from "../shell/nav-icons";
import { PendingReporter } from "../shell/pending-reporter";
import { PrimaryButton } from "../ui/button";
import { StackExampleBox } from "../tracker/stack-guide";
import { Fan, FanGlow } from "./fan";
import { Plate } from "./plate";

const BODY = "m-0 text-[15px] leading-[1.7] text-[color:var(--fg-body)] [text-wrap:pretty] md:text-[16px]";
const H2 = "m-0 flex items-center gap-[9px] font-display text-[19px] font-semibold leading-[1.2] text-[color:var(--fg)] md:text-[22px]";
const RING = "rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]";
const LINK = `self-start text-[13px] font-semibold whitespace-nowrap text-[color:var(--accent-text)] no-underline hover:underline ${RING}`;
const FADE = "[mask-image:linear-gradient(#000_78%,transparent)]";
const DROP_CAP = "first-letter:float-left first-letter:pr-[8px] first-letter:font-display first-letter:text-[48px] first-letter:leading-[0.85] first-letter:text-[color:var(--accent-text)]";

const Diamond = () => <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />;

/** A step's picture at each width. Both are in the document and one is hidden at `md`: a lazy image that is not drawn is never fetched. */
function Shot({ id, alt, fade }: { id: ShotId; alt: string; fade?: boolean }) {
  const shot = SHOTS[id];
  const box = `h-auto w-full rounded-[12px] [border:1px_solid_var(--border-strong)] ${fade ? FADE : ""}`;
  const max = "max" in shot ? { maxWidth: shot.max } : undefined;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size capture served as-is from public/ */}
      <img src={`/news/${id}-p.webp`} width={shot.p[0]} height={shot.p[1]} alt={alt} loading="lazy" decoding="async" className={`${box} block md:hidden`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size capture served as-is from public/ */}
      <img src={`/news/${id}-d.webp`} width={shot.d[0]} height={shot.d[1]} alt={alt} loading="lazy" decoding="async" style={max} className={`${box} hidden md:block`} />
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-[18px]">
      <h2 className={H2}>
        <Diamond />
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Hugh's note: why it was built, in his words, before the page says how it works. It takes the creator note's face and drop cap. */
function Note({ text }: { text: string }) {
  return (
    <section className="flex max-w-[680px] flex-col gap-[18px]">
      <header className="flex items-center gap-[12px]">
        <CreatorFace className="h-[48px] w-[48px] rounded-[12px] border border-solid border-[color:var(--border-strong)] md:h-[56px] md:w-[56px]" />
        <div className="flex flex-col gap-[3px]">
          <h2 className={H2}>{c.why}</h2>
          <span className="text-[13.5px] text-[color:var(--fg-muted)]">
            <b className="font-semibold text-[color:var(--fg)]">{creatorNoteCopy.byline.name}</b> · {creatorNoteCopy.byline.role}
          </span>
        </div>
      </header>
      <div className="flex flex-col gap-[16px]">
        {paragraphsOf(text).map((p, i) => (
          <p key={p} className={`${BODY} ${i === 0 ? DROP_CAP : ""}`}>{p}</p>
        ))}
      </div>
    </section>
  );
}

function Where({ post, yours }: { post: NewsPost; yours: readonly Yours[] }) {
  return (
    <>
      <DeckBox className="mt-0! md:mt-0!">
        <DeckBoxBand title={c.where} />
        <ul className="m-0 flex list-none flex-col p-0 px-[14px] md:px-[16px]">
          {post.where.map((at, i) => {
            const words = post.copy.where[i];
            return (
              <li key={words.title} className="flex items-start gap-[12px] py-[14px] [&+&]:[border-top:1px_solid_var(--border)]">
                <Plate><NavIcon href={at.icon} /></Plate>
                <span className="flex min-w-0 flex-col gap-[3px]">
                  <span className="text-[14px] font-semibold leading-[1.35] text-[color:var(--fg)]">{words.title}</span>
                  <span className="text-[13px] leading-[1.5] text-[color:var(--fg-muted)]">{words.text}</span>
                  <Link href={at.href} className={`${LINK} mt-[4px]`}>
                    {words.press} ›
                    <PendingReporter href={at.href} />
                  </Link>
                </span>
              </li>
            );
          })}
        </ul>
      </DeckBox>
      {yours.length > 0 && (
        <DeckBox className="mt-0! md:mt-0!">
          <DeckBoxBand title={c.yours} count={yours.length} />
          <ul className="m-0 flex list-none flex-col p-0 px-[14px] md:px-[16px]">
            {yours.map((y) => (
              <li key={y.deckId} className="[&+&]:[border-top:1px_solid_var(--border)]">
                <Link href={y.href} className={`flex min-h-[64px] items-center gap-[12px] py-[10px] no-underline ${RING}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image */}
                  <img src={y.art} alt="" className="h-[40px] w-[54px] flex-none rounded-[6px] object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                    <span className="truncate text-[14px] font-semibold text-[color:var(--fg)]">{y.commander}</span>
                    <span className="truncate font-mono text-[11px] leading-[1.45] text-[color:var(--fg-muted)]">{y.deck}</span>
                    <span className="font-mono text-[11px] leading-[1.45] text-[color:var(--fg-muted)]">{c.strategies(y.count)}</span>
                  </span>
                  <span aria-hidden className="text-[color:var(--fg-muted)]">›</span>
                  <PendingReporter href={y.href} />
                </Link>
              </li>
            ))}
          </ul>
        </DeckBox>
      )}
    </>
  );
}

/** `yours`: the reader's decks the feature already has something for, only on the strategies post and only signed in. */
export function NewsPostPage({ post, yours = [] }: { post: NewsPost; yours?: readonly Yours[] }) {
  const { copy } = post;
  const mine = yours[0];
  return (
    <article data-news-post={post.id} className="mx-auto flex w-full max-w-[1180px] flex-col px-[16px] pb-[48px] md:px-[34px]">
      <p className="m-0 pt-[16px] font-mono text-[11px]">
        <Link href="/new" className={`text-[color:var(--fg-muted)] no-underline hover:text-[color:var(--fg)] ${RING}`}>
          ‹ <span>{c.name}</span>
          <PendingReporter href="/new" />
        </Link>
      </p>
      <header className="relative mt-[14px] flex flex-col gap-[18px] overflow-hidden rounded-[14px] bg-[color:var(--surface-rail)] p-[24px_18px_20px] [border:1px_solid_var(--border-strong)] md:flex-row-reverse md:items-center md:justify-between md:gap-[40px] md:p-[38px_54px_38px_40px]">
        <FanGlow art={post.art} />
        <Fan cards={post.cards} size="page" />
        <div className="relative flex min-w-0 flex-col gap-[10px] md:max-w-[560px]">
          <p className="m-0 font-mono text-[11px] text-[color:var(--accent-text)]">{post.month}</p>
          <h1 className="m-0 font-display text-[27px] leading-[1.15] font-bold text-[color:var(--fg)] [text-wrap:balance] md:text-[38px]">{copy.title}</h1>
          <p className="m-0 text-[15px] leading-[1.6] text-[color:var(--fg-body)] [text-wrap:pretty] md:text-[16.5px]">{copy.hook}</p>
          <div className="flex pt-[6px]">
            <PrimaryButton href={mine ? mine.href : post.href} className="flex h-[44px] w-full items-center justify-center rounded-[10px] px-[18px] text-[14px] sm:w-auto md:h-[40px]">
              {mine ? c.seeYours(mine.commander.split(",")[0]) : copy.press}
            </PrimaryButton>
          </div>
        </div>
      </header>
      <div className="mt-[34px] grid grid-cols-1 gap-[34px] min-[1000px]:grid-cols-[minmax(0,1fr)_300px] min-[1000px]:gap-[44px]">
        <div className="flex min-w-0 flex-col gap-[44px]">
          <Note text={copy.note} />
          <Section title={c.does}>
            <ol className="m-0 flex list-none flex-col gap-[34px] p-0">
              {post.steps.map((step, i) => {
                const words = copy.steps[i];
                return (
                  <li key={step.shot} className="flex flex-col gap-[14px]">
                    <div className="flex max-w-[680px] flex-col gap-[4px]">
                      <h3 className="m-0 text-[17px] font-semibold leading-[1.35] text-[color:var(--fg)]">{words.title}</h3>
                      <p className={BODY}>{words.text}</p>
                    </div>
                    {step.example ? (
                      <StackExampleBox />
                    ) : <Shot id={step.shot} alt={words.title} fade={step.fade} />}
                  </li>
                );
              })}
            </ol>
          </Section>
          <Section title={c.went}>
            <div className="flex max-w-[680px] flex-col gap-[16px]">
              {paragraphsOf(copy.went).map((p) => (
                <p key={p} className={BODY}>{p}</p>
              ))}
              {post.ai && (
                <Link href="/ai" className={LINK}>
                  {c.ai} ›
                  <PendingReporter href="/ai" />
                </Link>
              )}
            </div>
          </Section>
          <div className="flex flex-col gap-[16px] min-[1000px]:hidden"><Where post={post} yours={yours} /></div>
          <Link href="/new" className={`self-start text-[13px] font-medium text-[color:var(--fg)] no-underline hover:underline ${RING}`}>
            {c.every} ›
            <PendingReporter href="/new" />
          </Link>
        </div>
        <aside className="hidden min-[1000px]:block">
          <div className="sticky top-[24px] flex flex-col gap-[16px]"><Where post={post} yours={yours} /></div>
        </aside>
      </div>
    </article>
  );
}
