// Shared rig: app(id, dev, path, main, opts) writes dz/frames/<PFX>-<id>.html + frames.json entries.
import { renderToString } from "react-dom/server";
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import type { ReactNode } from "react";
import { NavRail, TabBar, MobileHeader } from "../src/components/shell/nav";
import { CardDetailProvider } from "../src/components/cards/card-detail-provider";
const OUT = process.env.PFX ?? "a";
mkdirSync("dz/frames", { recursive: true });
const G = globalThis as any; G.__EAGER = true;
const ONLY = process.argv[2];
const FJ = "dz/frames.json";
const frames: any[] = existsSync(FJ) ? JSON.parse(readFileSync(FJ, "utf8")) : [];
function push(f: any) { const i = frames.findIndex((x) => x.id === f.id); if (i >= 0) frames[i] = f; else frames.push(f); writeFileSync(FJ, JSON.stringify(frames, null, 1)); }
export function app(id: string, dev: "phone" | "desk", path: string, main: () => ReactNode, opts: { vh?: number; bare?: boolean; theme?: string } = {}) {
  if (ONLY && !id.includes(ONLY)) return;
  let html: string;
  try {
    if (opts.bare) html = renderToString(<>{main()}</>);
    else {
      G.__PATH = path; G.__AV = { initials: "WC", art: null };
      const badges = { friends: 0, friendsWaiting: 0, friendsAt: new Date().toISOString() } as any;
      const door: any = { adminDoor: false, adminEnv: null, credits: null };
      html = renderToString(
        <CardDetailProvider fetchCard={async () => null}>
          <div className="flex min-h-dvh flex-1">
            <NavRail locked={false} openLock={null as any} theme="amonkhet" {...door} friendsMoment={false} badges={badges} />
            <div className="flex min-w-0 flex-1 flex-col pb-[var(--tabbar-h)] md:pb-0">
              <MobileHeader theme="amonkhet" {...door} />
              <main className="relative flex min-w-0 flex-1 flex-col">{main()}</main>
            </div>
            <TabBar locked={false} openLock={null as any} friendsMoment={false} badges={badges} />
          </div>
        </CardDetailProvider>);
    }
  } catch (e: any) { console.error("FAIL", id, e?.message?.slice(0, 400)); return; }
  writeFileSync(`dz/frames/${OUT}-${id}.html`, html);
  push({ id: `${OUT}-${id}`, dev, vh: opts.vh, theme: opts.theme });
}
