import type { Metadata } from "next";

import { TryAgain } from "../../components/pwa/try-again";
import { pwaCopy } from "../../lib/copy/pwa";
import { DiamondRule } from "../../components/ui/diamond-rule";

// The page the service worker shows when a page load finds no network (`public/sw.js`). Public in
// `src/proxy.ts`, and the worker fetches it with no credentials, so the copy it keeps is the
// signed-out render: no shell, no reader, nothing that is anyone's data.
export const metadata: Metadata = { title: pwaCopy.offline.documentTitle };

const copy = pwaCopy.offline.page;

export default function OfflinePage() {
  return (
    // Collection refresh P2: the 404 and error notice's shape (centered, the display heading at 21/24, the body at 13.5/15),
    // with ZeroState's diamond mark and the eyebrow as a mono line under it. 16px gutter.
    <main className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col items-center justify-center px-[16px] py-[40px] text-center">
      <DiamondRule />
      <span className="mt-[14px] font-mono text-[11px] uppercase tracking-[0.06em] text-[color:var(--accent-text)]">{copy.eyebrow}</span>
      <h1 className="m-0 mt-[6px] font-display text-[21px] font-bold text-[color:var(--fg)] md:text-[24px]">{copy.title}</h1>
      <p className="m-0 mt-[10px] max-w-[380px] text-[13.5px] leading-[1.6] text-[color:var(--fg-body)] md:text-[15px]">{copy.sub}</p>
      <div className="mt-[24px]">
        <TryAgain label={copy.retry} />
      </div>
    </main>
  );
}
