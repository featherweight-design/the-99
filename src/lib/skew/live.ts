import { deploymentsDiffer } from "./skew";

type Live = { deploymentId?: string | null; hotfix?: number };

/**
 * Whether Vercel still answers this tab from its own deployment. Asked of the server rather than worked out from a
 * clock: the window counts from when the deployment was created, which the tab does not know. The header is the one
 * Next puts on its own requests, so this request is routed the way a refresh would be. Throws when the server
 * cannot be reached or answers with an error, which says nothing about which build serves the tab.
 */
export async function stillServed(deploymentId: string | null, signal?: AbortSignal): Promise<boolean> {
  const res = await fetch("/api/live", {
    cache: "no-store",
    signal,
    headers: deploymentId ? { "x-deployment-id": deploymentId } : {},
  });
  if (!res.ok) throw new Error(`/api/live answered ${res.status}`);
  return !deploymentsDiffer(deploymentId, ((await res.json()) as Live).deploymentId);
}

/** The live build's hotfix level, or null when the answer is not ours (a gateway page). No header: the latest build answers. */
export async function liveHotfix(): Promise<{ level: unknown } | null> {
  const res = await fetch("/api/live", { cache: "no-store" });
  if (!res.ok) return null;
  return { level: ((await res.json()) as Live).hotfix };
}
