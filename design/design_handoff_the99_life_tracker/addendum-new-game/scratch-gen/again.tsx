import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Result } from "../src/components/tracker/result";
import { WhoSheet } from "../src/components/tracker/who-sheet";
import { replay } from "../src/lib/tracker/engine";
import { friends, initial, mine, seats } from "./fx";
const W = window as any; const t = Date.now();
const life = (seat: number) => ({ t: "life", seat, delta: -40 });
const state = replay({ config: { tableId: "x", startingLife: 40, seats: [1, 2, 3, 4].map((seat) => ({ seat, commanders: 1 })), first: 1, layout: "phone-4-sides", turns: false, startedAt: t - 48 * 60000 }, log: [life(4), life(3), life(2)] as any } as any);
const no = () => {};
function App() {
  const [open, setOpen] = useState(false);
  return <main className="relative flex min-h-dvh flex-1 flex-col">
    <Result state={state} seats={seats()} podName={null} startedAt={t - 48 * 60000} endedAt={t} saved="saved" logHref="/x" backHref="/" tablet={innerWidth >= 600} closed={null} closesAt={null} undo={null} logged={null} onNewGame={no} backLabel="Back to Home" logSub="Opens your deck’s Games tab with this game filled in." onRematch={() => setOpen(true)} />
    {open ? <WhoSheet rematch locked={!!(window as any).__HELD} decks={mine} start={null} friends={(window as any).__HELD ? friends.map((f) => ({ ...f, held: f.decks[0], decks: [] })) : friends} initial={initial} onClose={() => setOpen(false)} onDone={async () => "done"} /> : null}
  </main>;
}
createRoot(document.getElementById("root")!).render(<App />);
