const R: any = { push() {}, replace() {}, prefetch() {}, back() {}, forward() {}, refresh() {} };
export const useRouter = () => R; export const usePathname = () => (globalThis as any).__PATH ?? "/friends"; export const useSearchParams = () => new URLSearchParams(); export const notFound = () => { throw new Error("nf"); }; export const redirect = notFound; export const useParams = () => ({});
