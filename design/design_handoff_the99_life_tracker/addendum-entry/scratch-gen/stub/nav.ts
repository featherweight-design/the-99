const R: any = { push() {}, replace() {}, prefetch() {}, back() {}, forward() {}, refresh() {} };
export const useRouter = () => R; export const usePathname = () => "/play"; export const useSearchParams = () => new URLSearchParams(); export const notFound = () => { throw new Error("nf"); }; export const redirect = notFound; export const useParams = () => ({});
