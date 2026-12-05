// The playable R2 build of the life tracker for Hugh's review: a scenario picker, then the real PlaySurface with the proposal.
import * as React from "react";
import { createRoot } from "react-dom/client";
import { PlaySurface } from "@/components/tracker/play-surface";
import * as F from "./fix.mjs";

type Scenario = { id: string; title: string; line: string; seats: string[]; layout: { phone: string; tablet: string }; log: string | null };
const SCENARIOS: Scenario[] = [
  { id: "four", title: "4 players, mid-game", line: "The Wise Mothman has given everyone rad. Your rad has milled back to 0, so its chip waits, dimmed.", seats: ["you", "colin", "peter", "max"], layout: { phone: "phone-4-sides", tablet: "tablet-4" }, log: "rad0" },
  { id: "six", title: "6 players, mid-game", line: "Smaller panels: your chips fold into +3. Tap it, then tap a row.", seats: ["you", "colin", "peter", "max", "dee", "sam"], layout: { phone: "phone-6-sides", tablet: "tablet-6" }, log: "rad0" },
  { id: "two", title: "2 players, mid-game", line: "Big panels, so the chips and ±N are at their largest.", seats: ["you", "colin"], layout: { phone: "phone-2", tablet: "tablet-2" }, log: "rad" },
  { id: "setup", title: "New game", line: "Start from setup to try the Turns row, Track or Off.", seats: ["you", "colin", "peter", "max"], layout: { phone: "phone-4-sides", tablet: "tablet-4" }, log: null },
];
const KEY = "the99.tracker.t1";
const tablet = () => Math.min(screen.width, screen.height) >= 600;

function load(s: Scenario) {
  const seats = s.seats.map((k) => (F.SEATS as any)[k]);
  try {
    localStorage.removeItem(KEY);
    localStorage.setItem("the99.trackerGuide.seen", "1");
    if (s.log) {
      const others = seats.filter((x: any) => x.seat !== 0).map((x: any) => x.seat);
      const game = {
        config: { tableId: "t1", startingLife: 40, seats: seats.map((x: any) => ({ seat: x.seat, commanders: 1 })), first: 1, layout: tablet() ? s.layout.tablet : s.layout.phone, startedAt: Date.now() - 41 * 60000, snapshot: { players: seats, roster: "r" } },
        log: (F as any)[s.log](others),
      };
      localStorage.setItem(KEY, JSON.stringify({ v: 1, game, expiresAt: Date.now() + 6 * 3_600_000 }));
    }
  } catch {
    // storage refused: the tracker opens on setup
  }
  return seats;
}

const TRY = [
  "Tap a counter chip: a − n + stepper opens on that panel. A tap anywhere off it only closes it.",
  "Tap +N, then a row: counters open the same stepper (+N turns into its ✕); damage and tax open the sheet.",
  "Tap + and − a few times: gains show by +, losses by −, and both stay put as the total drops past 10.",
  "Step rad to 0: the chip stays, dimmed and last, ready for the next one.",
  "Open your sheet › Counters: Rad and Poison have +1 everyone and +1 opponents.",
  "Menu (⋯) › Track turns switches End turn and the round off and on. The round comes and goes at once; the Menu stays put.",
  "Open your sheet › Damage and hold + on a commander: it runs up by one and stops at 21.",
  "Menu › Back to the table returns to this list.",
];

function Picker({ onPick }: { onPick: (s: Scenario) => void }) {
  return (
    <main className="mx-auto flex w-full max-w-[520px] flex-col gap-5 px-5 py-8 text-[color:var(--fg)]">
      <div>
        <h1 className="m-0 font-display text-[26px] font-bold">Life tracker, playtest R2</h1>
        <p className="mt-2 text-[14.5px] leading-[1.5] text-[color:var(--fg-body)]">
          The real tracker with this round's proposal built in. It opens as {tablet() ? "a tablet (this screen is 600 px or more on its short side)" : "a phone"}; open it on a phone or an iPad to see each.
        </p>
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {SCENARIOS.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onPick(s)} className="flex min-h-[64px] w-full flex-col items-start gap-0.5 rounded-[12px] bg-[color:var(--surface)] px-4 py-3 text-left shadow-[inset_0_0_0_1px_var(--border-strong)] active:scale-[.99]">
              <span className="text-[16px] font-semibold">{s.title}</span>
              <span className="text-[13px] leading-[1.45] text-[color:var(--fg-muted)]">{s.line}</span>
            </button>
          </li>
        ))}
      </ul>
      <section className="rounded-[12px] px-4 py-3 shadow-[inset_0_0_0_1px_var(--border)]">
        <h2 className="m-0 text-[14px] font-semibold">Things to try</h2>
        <ul className="mt-2 flex flex-col gap-1.5 pl-4 text-[13.5px] leading-[1.45] text-[color:var(--fg-body)]">
          {TRY.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <p className="mt-3 text-[12.5px] text-[color:var(--fg-muted)]">Sample players and art. Nothing is saved anywhere but this browser; dice show a plain result here.</p>
      </section>
    </main>
  );
}

function App() {
  const [play, setPlay] = React.useState<{ s: Scenario; seats: any[]; n: number } | null>(null);
  React.useEffect(() => {
    const on = () => { if (!location.hash.startsWith("#play")) setPlay(null); };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  if (!play) return <Picker onPick={(s) => { const seats = load(s); location.hash = "#play-" + s.id; setPlay({ s, seats, n: Date.now() }); }} />;
  return (
    <div data-full-screen="" className="flex w-full flex-1 flex-col" style={{ height: "100dvh" }}>
      <PlaySurface key={play.n} tableId="t1" roster="r" expiresAt={Date.now() + 6 * 3_600_000} seats={play.seats} backHref="#home" logHref={null} podName="Thursday night" />
    </div>
  );
}
if (location.hash.startsWith("#play")) history.replaceState(null, "", location.pathname);
createRoot(document.getElementById("root")!).render(<App />);
