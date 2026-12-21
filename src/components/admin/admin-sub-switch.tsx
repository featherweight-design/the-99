"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SegmentedSwitch } from "../ui/segmented-switch";

// The switch under Money's and People's tabs (admin redesign B5, B6): the app's segmented switch in its compact size,
// sharing the width on a phone. Each segment is a page; a press draws the segment chosen at once (`drawn`) and its busy
// edge while the page loads (a navigation: edge only, no waiting word).

export type SubView<T extends string> = { value: T; label: string; href: string; count?: number };

export function AdminSubSwitch<T extends string>({ label, views, current }: { label: string; views: readonly SubView<T>[]; current: T }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [next, setNext] = useState<T | null>(null);
  const drawn = pending && next ? next : current;
  return (
    <div className="px-[16px] pt-[14px] md:px-[28px] md:pt-[20px]">
      <SegmentedSwitch<T>
        kind="tabs"
        size="compact"
        fill
        ariaLabel={label}
        value={current}
        drawn={drawn}
        data={{ "data-testid": "admin-sub-switch" }}
        segments={views.map((v) => ({
          value: v.value,
          label: v.label,
          busy: pending && next === v.value,
          ...(v.count ? { count: <span className="ml-[6px] font-mono text-[11px] text-[color:var(--accent-text)]">{v.count}</span> } : {}),
        }))}
        onChange={(v) => {
          const view = views.find((x) => x.value === v);
          if (!view) return;
          setNext(v);
          start(() => router.push(view.href));
        }}
      />
    </div>
  );
}
