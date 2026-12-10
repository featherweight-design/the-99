import { useSyncExternalStore } from "react";
const g = window as any;
g.__nav ??= { path: g.FIX?.path ?? "/collection", subs: new Set<() => void>() };
export function setPath(p: string) { g.__nav.path = p; g.__nav.subs.forEach((f: () => void) => f()); }
g.__setPath = setPath;
const sub = (f: () => void) => { g.__nav.subs.add(f); return () => g.__nav.subs.delete(f); };
export const usePathname = () => useSyncExternalStore(sub, () => g.__nav.path);
const router = { replace() {}, push(h: string) { g.__go ? g.__go(h) : setPath(h); }, refresh() {}, prefetch() {}, back() {}, forward() {} };
export const useRouter = () => router;
export const useSearchParams = () => new URLSearchParams(g.FIX?.search ?? "");
export const useSelectedLayoutSegment = () => null; export const useSelectedLayoutSegments = () => [];
export const useParams = () => ({});
export const redirect = () => {}; export const notFound = () => {};
export const unstable_rethrow = () => {}; export const permanentRedirect = () => {};
