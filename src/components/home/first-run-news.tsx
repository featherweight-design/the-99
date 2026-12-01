"use client";
// "Choose your news" (menu and Home handoff, `.frw.new`): last in the setup group (discovery r5). No feed before cards,
// since nothing in it would be about the reader yet; this row is where its choices start. Always on (`HOME_FEED_ENABLED`
// is retired).
//
// While the reader has never chosen (`offer`, from `loadFeedOffer`), the row carries What's new's own offer control:
// Pick ▾ opens the shipped boxes in place (`KindBoxes`), so the choice is made without leaving onboarding. The boxes sit
// under the title as the store row's switch does (indented from xl). Once the reader has chosen, or the read failed,
// the row is the link to Settings' Notifications, which washes on arrival.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { feedCopy } from "../../lib/copy/feed";
import { NEWS_SETTINGS_HREF, type FeedKind } from "../../lib/feed/kinds";
import { PendingReporter } from "../shell/pending-reporter";
import { KindBoxes, PickButton } from "./feed-offer";

function Diamond() {
  return (
    <span aria-hidden className="flex h-[22px] w-[22px] flex-none items-center justify-center rounded-[6px] [border:1.5px_solid_var(--accent-shadow)]">
      <span className="h-[6px] w-[6px] rotate-45 bg-[color:var(--accent)]" />
    </span>
  );
}

function Words({ titleId }: { titleId?: string }) {
  const n = feedCopy.firstRun;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
      <b id={titleId} className="font-display text-[15px] font-semibold text-[color:var(--fg)]">{n.title}</b>
      <span className="text-[12px] text-[color:var(--fg-muted)]">{n.line}</span>
    </span>
  );
}

export function FirstRunNewsRow({ offer }: { offer: FeedKind[] | null }) {
  if (!offer) {
    return (
      <Link
        href={NEWS_SETTINGS_HREF}
        data-first-run-news=""
        className="flex min-h-[56px] items-center gap-[12px] p-[12px_15px] font-sans no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--accent)]"
      >
        <Diamond />
        <Words />
        <span aria-hidden className="text-[color:var(--fg-faint)]">›</span>
        <PendingReporter href={NEWS_SETTINGS_HREF} />
      </Link>
    );
  }
  return <NewsPick offer={offer} />;
}

function NewsPick({ offer }: { offer: FeedKind[] }) {
  const [open, setOpen] = useState(false);
  const boxes = useRef<HTMLDivElement>(null);
  // Pick leaves as the boxes open, so focus moves to the first box rather than falling to the page.
  useEffect(() => {
    if (open) boxes.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);
  return (
    <section
      aria-labelledby="first-run-news-title"
      data-first-run-news=""
      data-news-pick={open ? "open" : "closed"}
      className="flex flex-col gap-[8px] p-[12px_15px] font-sans"
    >
      <div className="flex min-h-[32px] items-center gap-[12px]">
        <Diamond />
        <Words titleId="first-run-news-title" />
        {!open && <PickButton onPress={() => setOpen(true)} className="mr-[-6px] flex-none" />}
      </div>
      {open && (
        <div ref={boxes} className="xl:pl-[34px]">
          <KindBoxes offer={offer} />
        </div>
      )}
    </section>
  );
}
