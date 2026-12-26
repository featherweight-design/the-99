// Every feature with a page of its own, newest first (`/new`): the newest drawn large, then the rest as tiles.

import Link from "next/link";
import { newsCopy as c } from "../../lib/copy/news";
import { newsHref, type NewsPost } from "../../lib/news/posts";
import { PendingReporter } from "../shell/pending-reporter";
import { PrimaryButton } from "../ui/button";
import { Fan, FanGlow } from "./fan";

export function NewsLog({ posts }: { posts: readonly NewsPost[] }) {
  const [latest, ...earlier] = posts;
  return (
    <div data-news-log className="mx-auto flex w-full max-w-[1180px] flex-col gap-[22px] px-[16px] pb-[48px] md:px-[34px]">
      <header className="flex flex-col gap-[6px] pt-[22px] md:pt-[26px]">
        <h1 className="m-0 font-display text-[23px] leading-[1.15] font-bold text-[color:var(--fg)] sm:text-[28px]">{c.name}</h1>
        <p className="m-0 max-w-[640px] text-[14px] leading-[1.55] text-[color:var(--fg-body)]">{c.lead}</p>
      </header>
      {latest && (
        <section
          aria-labelledby="news-latest"
          className="relative flex flex-col gap-[18px] overflow-hidden rounded-[14px] bg-[color:var(--surface-rail)] p-[24px_16px_16px] [border:1px_solid_var(--accent)] md:flex-row md:items-center md:gap-[44px] md:p-[30px_34px_30px_40px]"
        >
          <FanGlow art={latest.art} />
          <Fan cards={latest.cards} size="list" />
          <div className="relative flex min-w-0 flex-col gap-[8px]">
            <p className="m-0 font-mono text-[10.5px] font-medium tracking-[.14em] text-[color:var(--accent-text)] uppercase">
              <span>{c.latest}</span> · {latest.month}
            </p>
            <h2 id="news-latest" className="m-0 font-display text-[20px] leading-[1.2] font-bold text-[color:var(--fg)] md:text-[26px]">{latest.copy.title}</h2>
            <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)] [text-wrap:pretty] md:max-w-[560px] md:text-[14px]">{latest.copy.line}</p>
            <div className="flex pt-[6px]">
              <PrimaryButton href={newsHref(latest)} className="flex h-[44px] w-full items-center justify-center rounded-[10px] px-[16px] text-[14px] sm:h-[34px] sm:w-auto sm:rounded-[8px] sm:text-[13px]">{c.read}</PrimaryButton>
            </div>
          </div>
        </section>
      )}
      {earlier.length > 0 && (
        <section aria-labelledby="news-earlier" className="flex flex-col gap-[14px] pt-[8px]">
          <h2 id="news-earlier" className="m-0 flex items-center gap-[9px] font-display text-[17px] leading-[1.2] font-semibold text-[color:var(--fg)]">
            <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />
            {c.earlier}
          </h2>
          <ul className="m-0 grid list-none grid-cols-1 gap-[12px] p-0 md:grid-cols-3 md:gap-[18px] xl:grid-cols-4">
            {earlier.map((p) => (
              <li key={p.id}>
                <Link
                  href={newsHref(p)}
                  data-news-tile={p.id}
                  className="flex h-full overflow-hidden rounded-[14px] bg-[color:var(--surface)] no-underline [border:1px_solid_var(--border)] hover:[border-color:var(--border-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:flex-col"
                >
                  <span className="relative w-[104px] flex-none overflow-hidden bg-[color:var(--bg)] [border-right:1px_solid_var(--border)] md:aspect-[4/3] md:w-full md:[border-right:0] md:[border-bottom:1px_solid_var(--border)]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image */}
                    <img src={p.art} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full scale-[1.08] object-cover" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-[4px] p-[14px]">
                    <span className="font-mono text-[11px] text-[color:var(--fg-muted)]">{p.month}</span>
                    <span className="text-[15.5px] font-semibold text-[color:var(--fg)]">{p.copy.title}</span>
                    <span className="text-[13.5px] leading-[1.5] text-[color:var(--fg-body)] [text-wrap:pretty]">{p.copy.line}</span>
                  </span>
                  <PendingReporter href={newsHref(p)} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
