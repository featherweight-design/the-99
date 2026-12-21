// Card of the week, every week so far (Lore handoff L1). Props only, public like the pieces: the newest piece out drawn
// large ("This week" in its own week, "Latest" in an off week: readiness 🟡 off week), then each arc with a week out,
// newest first, then How we pick. No nav tab: readers come from a piece, the Home item and the card page.

import type { LoreArcView, LorePieceData } from "../../lib/lore/view";
import { loreCopy as copy } from "../../lib/copy/lore";
import { PrimaryButton } from "../ui/button";
import { ArcStrip } from "./lore-piece";
import { LoreMark, PanelMark } from "../ui/empty-marks";

const MONO = "font-mono text-[10.5px] font-medium uppercase tracking-[.14em]";

export type LoreIndexLatest = { piece: LorePieceData; slug: string; thisWeek: boolean };

export function LoreIndexView({ latest, arcs }: { latest: LoreIndexLatest | null; arcs: LoreArcView[] }) {
  const lead = latest?.piece;
  const [first, ...earlier] = arcs;
  return (
    <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-[22px] px-[16px] pb-[40px] md:px-[34px]">
      <header className="flex flex-col gap-[6px] pt-[22px] md:pt-[26px]">
        <h1 className="m-0 font-display text-[23px] leading-[1.15] font-bold text-[color:var(--fg)] sm:text-[28px]">{copy.indexTitle}</h1>
        <p className="m-0 max-w-[640px] text-[14px] leading-[1.55] text-[color:var(--fg-body)]">{copy.indexLead}</p>
      </header>

      {latest && lead ? (
        <section aria-labelledby="lore-latest" className="relative flex flex-col overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] md:flex-row">
          {lead.card?.art && (
            // eslint-disable-next-line @next/next/no-img-element -- card art is a remote Scryfall image
            <img src={lead.card.art} alt="" className="block h-[180px] w-full object-cover object-[50%_30%] md:h-auto md:w-[46%]" />
          )}
          <div className="flex flex-col gap-[8px] p-[16px] md:justify-center md:p-[24px_28px]">
            <p className={`m-0 ${MONO} text-[color:var(--accent-text)]`}>
              {(latest.thisWeek ? copy.thisWeek : copy.latest)(lead.arc.name, lead.week, lead.arc.weeks)}
            </p>
            <h2 id="lore-latest" className="m-0 font-display text-[20px] leading-[1.2] font-bold text-[color:var(--fg)] md:text-[26px]">{lead.title}</h2>
            {lead.hook && <p className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{lead.hook}</p>}
            <p className="m-0 font-mono text-[11px] text-[color:var(--fg-muted)]">
              {copy.indexByline(lead.writer, lead.card?.artist ?? null, lead.dateLabel, lead.readMinutes)}
            </p>
            <div className="pt-[6px]">
              <PrimaryButton
                href={`/lore/${latest.slug}`}
                className="flex h-[44px] items-center justify-center rounded-[10px] px-[16px] text-[14px] sm:inline-flex sm:h-[34px] sm:rounded-[8px] sm:text-[13px]"
              >
                {copy.readStory}
              </PrimaryButton>
            </div>
          </div>
        </section>
      ) : (
        <div className="flex max-w-[640px] items-center gap-[16px] rounded-[12px] [border:1px_solid_var(--border)] p-[16px] md:gap-[22px]">
          <PanelMark mark={(s) => <LoreMark size={s} />} />
          <p className="m-0 min-w-0 text-[14px] leading-[1.55] text-[color:var(--fg-muted)]">{copy.empty}</p>
        </div>
      )}

      {first && <ArcStrip arc={first} current={lead && lead.arc.id === first.id ? lead.week : null} thisWeek={!!latest?.thisWeek} here={false} />}

      <section aria-labelledby="lore-how" className="flex max-w-[680px] flex-col gap-[8px]">
        <h2 id="lore-how" className="m-0 flex items-center gap-[9px] font-display text-[17px] font-semibold text-[color:var(--fg)]">
          <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />
          {copy.howHead}
        </h2>
        <p className="m-0 text-[14px] leading-[1.6] text-[color:var(--fg-body)]">{copy.howBody}</p>
      </section>

      {earlier.length > 0 && (
        <section aria-labelledby="lore-earlier" className="flex flex-col gap-[14px]">
          <h2 id="lore-earlier" className="m-0 flex items-center gap-[9px] font-display text-[17px] font-semibold text-[color:var(--fg)]">
            <span aria-hidden className="h-[7px] w-[7px] flex-none rotate-45 bg-[color:var(--accent)]" />
            {copy.earlierHead}
          </h2>
          {earlier.map((arc) => <ArcStrip key={arc.id} arc={arc} current={null} thisWeek={false} here={false} />)}
        </section>
      )}
    </main>
  );
}
