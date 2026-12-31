import { landingCopy } from "../../lib/copy/landing";
import { releaseByCode } from "../../lib/releases/records";
import { ReleaseFxBack, ReleaseFxRing } from "../release/release-fx";
import { ReleaseFan } from "../release/release-hero";
import { ArtLayer } from "../ui/art-layer";
import { UNDER_BAR } from "./section";
import { SoonHead } from "./soon-head";

const c = landingCopy.releases;
const scryfall = (kind: "normal" | "art_crop", id: string) => `https://cards.scryfall.io/${kind}/front/${id[0]}/${id[1]}/${id}.jpg`;

/** Nauctis' three hero cards, in the order its record lists them (`releases/records.ts`): Salinae, Abyssal Lotus in front, Tecton. */
const LOTUS = "5079439a-9acc-4460-bf75-f33400a318d3";
const card = (oracleId: string, id: string) => ({ oracleId, image: scryfall("normal", id) });
const FAN = [
  card("763382f5-146b-45aa-a306-03406dd6abd6", "1ae63298-f198-4304-acca-d867835130d4"),
  card("3424cd7f-4fe8-4ab5-8e24-fb2eb2478d1b", LOTUS),
  card("2ffc69c3-04bf-4f28-8739-fffd13350300", "68803f4c-4be7-489d-9edf-474e15d70191"),
] as const;

/** Set releases, before the first page opens: the release page's hero, in its own look (backdrop, moving light, floating cards,
 *  border light), with the landing page's words. Nothing here is a link. */
export function Releases() {
  const release = releaseByCode("nau");
  if (!release) return null;
  const date = new Date(`${release.streetDate}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  return (
    <section id="landing-releases-section" aria-labelledby="landing-releases" data-testid="landing-releases" className={`border-t border-solid border-t-[color:var(--border)] px-[16px] py-[40px] md:px-[90px] md:py-[64px] ${UNDER_BAR}`}>
      <div className="relative flex flex-col-reverse gap-[22px] overflow-hidden rounded-[14px] [border:1px_solid_var(--accent)] bg-[color:var(--surface-rail)] p-[20px_18px_22px] md:flex-row md:items-center md:justify-between md:gap-[40px] md:p-[34px_40px_34px_38px]">
        <div aria-hidden className="pointer-events-none absolute inset-[-40px] opacity-[.32] [filter:blur(38px)_saturate(1.3)]">
          <ArtLayer src={scryfall("art_crop", LOTUS)} />
        </div>
        <ReleaseFxBack theme={release.theme} code={release.code} size="hero" />
        {/* The light passes behind the words, so the ground covers part of it there. */}
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,transparent_35%,color-mix(in_srgb,var(--surface-rail)_72%,transparent)_55%)] md:bg-[linear-gradient(90deg,color-mix(in_srgb,var(--surface-rail)_72%,transparent)_45%,transparent_70%)]" />
        <div className="relative min-w-0 md:max-w-[600px]">
          <SoonHead id="landing-releases" name={c.name} title={c.title} />
          <p className="m-0 mt-[12px] text-pretty text-[15.5px] leading-[1.6] text-[color:var(--fg)] md:text-[17px]">{c.line}</p>
          <p className="m-0 mt-[14px] text-pretty text-[15px] font-semibold text-[color:var(--fg)]">{c.first(release.name, date)}</p>
        </div>
        <ReleaseFan cards={FAN} />
        <ReleaseFxRing theme={release.theme} />
      </div>
    </section>
  );
}
