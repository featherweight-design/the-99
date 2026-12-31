import { landingCopy } from "../../lib/copy/landing";
import { LORE_ARCS } from "../../lib/lore/arcs";
import { FadingImg } from "../ui/hydrated-art";
import { rise, UNDER_BAR } from "./section";
import { SoonHead } from "./soon-head";

const c = landingCopy.lore;
const scryfall = (kind: "normal" | "art_crop", id: string) => `https://cards.scryfall.io/${kind}/front/${id[0]}/${id[1]}/${id}.jpg`;
/** Shimmering Citadel, the sunken city: the art the release page's story opens with. */
const CITADEL = "5d24978d-05e2-4417-8d4b-3ffd688b1f24";
/** Salinae, whose printed flavor text is the section's quote. */
const SALINAE = { id: "1ab794d3-ea64-4fc1-9e3f-230c13b7ce18", name: "Salinae, the Ocean Mother" };
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

/** Lore, before its first story is out: the words over the first arc's art, one card with its own flavor text, and the arcs ahead
 *  (`lib/lore/arcs.ts`, so a renamed or moved arc follows). Nothing here is a link until there is something to read. */
export function Lore() {
  const arcs = LORE_ARCS.slice(0, 3);
  return (
    <section id="landing-lore-section" aria-labelledby="landing-lore" data-testid="landing-lore" className={`relative overflow-hidden border-t border-solid border-t-[color:var(--border)] ${UNDER_BAR}`}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[300px] overflow-hidden md:inset-0 md:h-auto">
        <FadingImg src={scryfall("art_crop", CITADEL)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover object-[50%_60%]" />
        <span className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--bg)_20%,transparent)_0%,var(--bg)_100%)] md:bg-[linear-gradient(90deg,var(--bg)_0%,color-mix(in_srgb,var(--bg)_88%,transparent)_45%,color-mix(in_srgb,var(--bg)_58%,transparent)_100%)]" />
        <span className="absolute inset-0 max-md:hidden bg-[linear-gradient(180deg,transparent_55%,var(--bg)_100%)]" />
      </div>
      <div className="relative px-[16px] pb-[40px] pt-[190px] md:px-[90px] md:py-[72px]">
        <div className="grid gap-[32px] lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:items-center lg:gap-[56px]">
          <div>
            <SoonHead id="landing-lore" name={c.name} title={c.title} />
            <p className="m-0 mt-[12px] max-w-[520px] text-pretty text-[15.5px] leading-[1.6] text-[color:var(--fg)] md:text-[17px]">{c.line}</p>
            <p className="m-0 mt-[14px] text-[15px] font-semibold text-[color:var(--fg)]">{c.first(day(arcs[0].startsOn))}</p>
          </div>
          <figure className="anim-gentle-in m-0 flex items-center gap-[20px] md:gap-[28px]" style={rise(1)}>
            <span className="relative block w-[128px] flex-none -rotate-2 overflow-hidden rounded-[4.75%/3.5%] shadow-[0_18px_40px_rgba(0,0,0,.6)] md:w-[200px]">
              <FadingImg src={scryfall("normal", SALINAE.id)} alt={SALINAE.name} loading="lazy" className="block aspect-[63/88] w-full object-cover" />
            </span>
            <span className="flex min-w-0 flex-col gap-[10px]">
              <blockquote className="m-0 text-pretty font-sans text-[17px] italic leading-[1.45] text-[color:var(--fg)] [text-shadow:0_0_16px_var(--bg),0_1px_3px_var(--bg)] md:text-[22px]">“{c.quote.text}”</blockquote>
              <figcaption className="text-[13px] leading-[1.5] text-[color:var(--fg)] [text-shadow:0_0_12px_var(--bg),0_1px_3px_var(--bg)]">{SALINAE.name}<br />{c.quote.art}</figcaption>
            </span>
          </figure>
        </div>
        <ol className="m-0 mt-[32px] grid list-none gap-[10px] p-0 md:mt-[48px] md:grid-cols-3 md:gap-[16px]">
          {arcs.map((arc, i) => (
            <li key={arc.id} className={`anim-gentle-in flex flex-col gap-[4px] rounded-[12px] border border-solid bg-[color:color-mix(in_srgb,var(--surface-rail)_92%,transparent)] px-[16px] py-[14px] ${i === 0 ? "border-[color:var(--accent)]" : "border-[color:var(--border-strong)]"}`} style={rise(i)}>
              <span className="font-mono text-[11px] font-medium text-[color:var(--accent-text)]">{c.from(day(arc.startsOn))}</span>
              <b className="font-display text-[17px] font-bold text-[color:var(--fg)]">{arc.name}</b>
              {c.arcs[arc.id] && <span className="text-pretty text-[13.5px] leading-[1.5] text-[color:var(--fg-body)]">{c.arcs[arc.id]}</span>}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
