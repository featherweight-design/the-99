"use client";
// Home's card about the newest big feature (handoff `design/design_handoff_the99_feature_posts/`, board Home): the lead story's
// frame, in the place of About's one line, until the reader opens the post or closes the card, once.

import Link from "next/link";
import { useState } from "react";
import { markPostSeen } from "../../app/new/actions";
import { newsCopy } from "../../lib/copy/news";
import { captureClientError } from "../../lib/sentry/capture-client";
import { DismissButton } from "../feed/dismiss";
import { closePost, postClosed } from "../news/closed-posts";
import { Fan, FanGlow } from "../news/fan";
import { PendingReporter } from "../shell/pending-reporter";
import { HOME_HEADING_ID } from "./home-heading";

export type FeatureLeadPost = { slug: string; title: string; line: string; href: string; art: string; cards: readonly string[] };

/** `preview` is the admin screen gallery: the card is always drawn there, and closing it marks nothing on the reader's own Home. */
export function FeatureLead({ post, preview = false }: { post: FeatureLeadPost; preview?: boolean }) {
  const [gone, setGone] = useState(() => !preview && postClosed(post.slug));
  if (gone) return null;
  const close = () => {
    if (preview) return setGone(true);
    const undo = closePost(post.slug);
    setGone(true);
    document.getElementById(HOME_HEADING_ID)?.focus();
    // Closed at the press. A write that fails leaves the post unseen, so the card is back on the next visit and nothing is lost.
    markPostSeen(post.slug).catch((error: unknown) => {
      undo();
      captureClientError("home-feature-lead-close", error);
    });
  };
  return (
    <div className="px-[16px] pt-[14px] sm:px-[26px]">
      <section
        data-feature-lead={post.slug}
        aria-labelledby="home-feature-title"
        className="relative flex flex-col gap-[14px] overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] p-[18px_16px_16px] md:flex-row md:items-center md:gap-[34px] md:p-[20px_24px_20px_30px]"
      >
        <FanGlow art={post.art} />
        <Fan cards={post.cards} size="home" />
        <div className="relative flex min-w-0 flex-1 flex-col gap-[6px] md:pr-[30px]">
          <p className="m-0 font-mono text-[10px] font-medium tracking-[.14em] text-[color:var(--accent-text)] uppercase">{newsCopy.name}</p>
          <h2 id="home-feature-title" className="m-0 font-display text-[18px] leading-[1.25] font-bold text-[color:var(--fg)] [text-wrap:balance] md:text-[22px]">{post.title}</h2>
          <p className="m-0 text-[13px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty] md:max-w-[680px] md:text-[13.5px]">{post.line}</p>
          <div className="mt-[6px] flex">
            <Link
              href={post.href}
              className="inline-flex h-[40px] items-center justify-center rounded-[8px] bg-[color:var(--accent)] px-[16px] font-sans text-[13.5px] font-semibold whitespace-nowrap text-[color:var(--bg)] md:h-[36px] md:text-[13px]"
            >
              {newsCopy.home.press}
              <PendingReporter href={post.href} />
            </Link>
          </div>
        </div>
        <span className="absolute top-[6px] right-[6px] z-[2] md:top-[10px] md:right-[10px]">
          <DismissButton title={post.title} onPress={close} />
        </span>
      </section>
    </div>
  );
}
