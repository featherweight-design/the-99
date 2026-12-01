import { renderToString } from "react-dom/server";
import { writeFileSync, mkdirSync } from "node:fs";
import type { ReactNode } from "react";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
import { readFileSync, existsSync } from "node:fs";
const OUT = process.env.PFX ?? "a";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any; G.__EAGER = true;
const frames: any[] = [];
const ONLY = process.argv[2];
export function app(id: string, dev: "phone" | "desk", path: string, main: () => ReactNode, opts: { vh?: number; bare?: boolean } = {}) {
  if (ONLY && !id.includes(ONLY)) return;
  if (opts.bare) {
    writeFileSync(`dz/frames/${OUT}-${id}.html`, renderToString(<>{main()}</>));
    frames.push({ id: `${OUT}-${id}`, dev, vh: opts.vh });
    return;
  }
  G.__PATH = path; G.__AV = { initials: "WC", art: null };
  const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
  const door: any = { adminDoor: false, adminEnv: null, credits: null };
  writeFileSync(`dz/frames/${OUT}-${id}.html`, renderToString(
    <CardDetailProvider fetchCard={async () => null}>
      <div className="flex min-h-dvh flex-1">
        <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
        <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
          <MobileHeader theme="amonkhet" {...door} />
          <main className="relative flex min-w-0 flex-1 flex-col">{main()}</main>
        </div>
        <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
      </div>
    </CardDetailProvider>,
  ));
  frames.push({ id: `${OUT}-${id}`, dev, vh: opts.vh });
}

export function done() {
  const prev = existsSync("dz/frames.json") ? JSON.parse(readFileSync("dz/frames.json", "utf8")) : [];
  const ids = new Set(frames.map((f) => f.id));
  writeFileSync("dz/frames.json", JSON.stringify([...prev.filter((f: any) => !ids.has(f.id)), ...frames], null, 1));
  console.log(frames.length, "frames");
}
