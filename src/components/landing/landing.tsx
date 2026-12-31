import { landingCopy } from "../../lib/copy/landing";
import { demoArt } from "../../lib/demo/art";
import { exampleBuild } from "../../lib/guided/example";
import { projected } from "../../lib/demo/projected";
import type { LandingClaims } from "../../lib/public/landing-claims";
import type { LandingCommander } from "../../lib/public/landing-commanders";
import type { LandingPrecon } from "../../lib/public/landing-precon";
import type { LandingStats } from "../../lib/public/landing-stats";
import { Crowned99 } from "../marks";
import { SIGN_IN_PATH } from "../public/links";
import { Bring } from "./bring";
import { HeroShot, HeroSideCards } from "./hero-phone";
import { Credits } from "./credits";
import { Demo } from "./demo/demo";
import { LaunchListProvider, LaunchPanel, type LaunchAction, type OpenOffer } from "./launch-panel";
import { Friends } from "./friends";
import { Guided } from "./guided";
import { Loop } from "./loop";
import { Lore } from "./lore";
import { Releases } from "./releases";
import { rise } from "./section";
import { SectionNav, type NavId } from "./section-nav";
import { ThemeSwitch } from "./theme-switch";
import { Written } from "./written";

const c = landingCopy;

/** The tracker picture's deck when the demo's fixture is not there. */
const PLAYED = { deckName: "Ashling, the Limitless", commander: { name: "Ashling, the Limitless", artCropUri: "https://cards.scryfall.io/art_crop/front/5/9/5924c01f-2815-4e37-b700-3ba6cc81e0e4.jpg" } };

const NUMBER_KEYS = ["commanders", "commandersWithProse", "precons", "combos", "cards"] as const;

/**
 * The strip's figures, or null when ANY of the five is missing: a gap is drawn around, never a zero, a dash or a strip with
 * a hole in it (`landing-stats.ts` leaves a failed count out). Pure, so a test pins the drop.
 */
export function numbersOf(stats: LandingStats): { key: (typeof NUMBER_KEYS)[number]; value: string }[] | null {
  const out = [];
  for (const key of NUMBER_KEYS) {
    const n = stats[key];
    if (n === undefined) return null;
    out.push({ key, value: n.toLocaleString("en-US") });
  }
  return out;
}

function TopBar({ nav }: { nav: readonly NavId[] }) {
  return (
    <>
    <header className="flex flex-none items-center justify-between border-b border-solid border-b-[color:var(--border)] px-[16px] py-[16px] md:px-[40px] lg:sticky lg:top-0 lg:z-30 lg:h-[69px] lg:bg-[color:var(--bg)] lg:py-0">
      <span className="flex items-center gap-[10px] md:gap-[12px]">
        <span aria-hidden="true" className="flex h-[34px] w-[34px] flex-none items-center justify-center">
          <Crowned99 variant="rail-62" className="max-h-[34px] w-auto" />
        </span>
        <span className="font-mono text-[11px] uppercase tracking-[0.32em] text-[color:var(--accent-text)] md:tracking-[0.4em]">
          <span className="md:hidden">{c.topBar.wordmarkPhone}</span>
          <span className="max-md:hidden">{c.topBar.wordmark}</span>
        </span>
      </span>
      <SectionNav ids={nav} className="max-lg:hidden" />
      <a
        href={SIGN_IN_PATH}
        className="inline-flex min-h-[44px] items-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-raised)] px-[16px] font-sans text-[14px] font-semibold text-[color:var(--fg)] no-underline hover:bg-[color:var(--elevated)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)] md:min-h-[36px]"
      >
        {c.topBar.signIn}
      </a>
    </header>
    <SectionNav ids={nav} className="sticky top-0 z-30 border-b border-solid border-b-[color:var(--border)] bg-[color:var(--bg)] lg:hidden" />
    </>
  );
}

function Hero({ commanders }: { commanders: readonly LandingCommander[] }) {
  const shot = commanders.length > 0;
  return (
    <section
      aria-labelledby="landing-title"
      className={`grid px-[16px] pb-[36px] pt-[34px] md:max-xl:overflow-x-clip md:px-[90px] md:max-lg:grid-cols-[minmax(0,1fr)] lg:max-xl:gap-x-[40px] lg:max-xl:pr-[40px] md:pb-[56px] md:pt-[64px] ${
        shot ? "md:grid-cols-[minmax(0,500px)_minmax(0,1fr)] md:gap-x-[56px]" : "md:grid-cols-[minmax(0,500px)]"
      } bg-[radial-gradient(600px_360px_at_50%_22%,color-mix(in_oklab,var(--accent)_12%,transparent),transparent_70%)] md:bg-[radial-gradient(1000px_520px_at_30%_8%,color-mix(in_oklab,var(--accent)_10%,transparent),transparent_70%)]`}
    >
      <div className="relative md:col-start-1 md:row-start-1 md:self-end md:max-lg:max-w-[500px]">
        <HeroSideCards commanders={commanders} />
        <p className="anim-gentle-in m-0 font-sans text-[15px] italic text-[color:var(--accent-text)] md:text-[17px]" style={rise(0)}>{c.hero.kicker}</p>
        {/* The same four lines in every theme's face, so the page neither jumps on a theme change nor holds an empty line above a
            narrow face's headline. The width is in `em` so one figure serves both sizes; Oil Haze's face is far wider, so it takes
            its own, and a smaller size on phones to stay clear of the side cards. */}
        <h1 id="landing-title" className="anim-gentle-in m-0 mt-[12px] flex min-h-[143px] max-w-[8.06em] flex-col justify-center md:min-h-[4lh] text-balance font-display text-[31px] font-extrabold leading-[1.15] text-[color:var(--fg)] [[data-theme=phyrexia]_&]:max-w-[10.8em] max-md:[[data-theme=phyrexia]_&]:text-[22px] max-md:[[data-theme=phyrexia]_&]:leading-[1.35] md:text-[46px] md:leading-[1.1]" style={rise(1)}>
          {c.hero.title}
        </h1>
        <p className="anim-gentle-in m-0 mt-[14px] text-pretty text-[15.5px] leading-[1.6] text-[color:var(--fg-body)] md:text-[17px]" style={rise(2)}>{c.hero.line}</p>
        <div className="anim-gentle-in" style={rise(3)}>
          <LaunchPanel />
        </div>
      </div>
      {shot && (
        <div className="anim-gentle-in md:col-start-2 md:row-span-2 md:row-start-1 md:self-center md:max-lg:col-start-1 md:max-lg:row-span-1 md:max-lg:row-start-3 md:max-lg:mt-[44px]" style={rise(2)}>
          <HeroShot
            commanders={commanders}
            className="md:max-xl:mx-auto lg:max-[1200px]:[zoom:0.62] min-[1200px]:max-xl:[zoom:0.8]"
          />
        </div>
      )}
      <div className="md:col-start-1 md:row-start-2 md:self-start">
        <ThemeSwitch />
      </div>
    </section>
  );
}

function Numbers({ figures }: { figures: NonNullable<ReturnType<typeof numbersOf>> }) {
  return (
    <section
      aria-label={c.numbers.regionLabel}
      data-testid="landing-numbers"
      className="grid grid-cols-2 gap-x-[14px] gap-y-[18px] border-t border-solid border-t-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[16px] py-[26px] md:max-lg:grid-cols-3 lg:grid-cols-5 md:gap-[20px] md:px-[90px] md:py-[30px]"
    >
      {figures.map(({ key, value }, i) => (
        <div key={key} className={`anim-gentle-in flex flex-col gap-[4px] ${i === figures.length - 1 ? "max-md:col-span-2" : ""}`} style={rise(i)}>
          <b className="font-mono text-[24px] font-semibold tracking-[-0.01em] text-[color:var(--fg)] md:text-[30px]">{value}</b>
          <span className="text-[12.5px] leading-[1.4] text-[color:var(--fg-muted)]">{c.numbers[key]}</span>
        </div>
      ))}
    </section>
  );
}

function Close() {
  return (
    <section
      aria-labelledby="landing-close"
      className="border-y border-solid border-y-[color:var(--border-strong)] bg-[color:var(--surface-sunken)] px-[16px] pb-[40px] pt-[44px] text-center md:px-[90px] md:pb-[64px] md:pt-[70px]"
    >
      <h2 id="landing-close" className="m-0 mx-auto max-w-[560px] text-balance font-display text-[24px] font-bold leading-[1.2] text-[color:var(--fg)] md:text-[32px]">{c.close.title}</h2>
      <div className="mx-auto max-w-[560px]">
        <LaunchPanel />
      </div>
    </section>
  );
}

/**
 * The signed-out landing (public landing PRs 4a and 4b): top bar with the section links, hero with the launch panel, theme switch and the hero
 * phone, the numbers strip, how it works, the Guided build, Friends, Lore, Set releases, Bring your collection, Written for real, free versus credits (with What credits cost and the tooltips), the
 * close. The data credit follows in the Fan Content notice (`landing-credit.tsx`). Lore and Set releases stand before they are out, tagged Coming soon. Try it follows Bring your collection (drawn only when the exported fixture is there) and leaves no gap when it is not. The shipped Fan Content notice follows from the shell, so none is
 * drawn here. Every part is one component at both widths; the phone and the desktop differ in layout only, never in content or
 * order. All data comes in as props, read by `app/landing-entry.tsx`.
 */
export function Landing({ stats, commanders, launchAction, precon, claims, open = null }: { stats: LandingStats; commanders: readonly LandingCommander[]; launchAction: LaunchAction; precon: LandingPrecon | null; claims: LandingClaims; open?: OpenOffer | null }) {
  const figures = numbersOf(stats);
  // Server-side: only the start and end cards' art crosses to the client; the fixture itself loads when Start is pressed.
  const demo = projected();
  // The Guided build rides Upgrade this precon's switch, as its credits row does.
  const guided = claims.upgrade !== null ? exampleBuild : null;
  // The life tracker is the demo's last step, however many the switches leave in.
  const demoSteps = landingCopy.demo.steps.length + (guided ? 1 : 0) + (demo?.upgrade && claims.upgrade ? 1 : 0);
  const nav: NavId[] = [...(guided ? ["guided" as const] : []), "friends", "lore", "releases", ...(demo ? ["demo" as const] : []), "credits"];
  return (
    <LaunchListProvider action={launchAction} open={open}>
      <main data-testid="landing" className="flex flex-1 flex-col bg-[color:var(--bg)] text-[color:var(--fg)]">
        <TopBar nav={nav} />
        <Hero commanders={commanders} />
        {figures && <Numbers figures={figures} />}
        <Loop />
        {guided && <Guided run={guided.run} deckName={guided.deckName} welcome={claims.welcome} suggestedTwo={claims.suggestedTwo} />}
        <Friends demoStep={demo ? demoSteps - 1 : null} played={demo?.decks.played ?? PLAYED} />
        <Lore />
        <Releases />
        <Bring />
        {demo && <Demo art={demoArt(demo)} publicPages={claims.publicPages} upgrade={demo.upgrade ? claims.upgrade : null} guided={guided && { deckName: guided.deckName, budgetCents: guided.run.budgetCents }} />}
        <Written commanders={commanders} precon={precon} wordCount={stats.commandersWithProse} publicPages={claims.publicPages} />
        <Credits claims={claims} />
        <Close />
      </main>
    </LaunchListProvider>
  );
}
