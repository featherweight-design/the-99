export const useRouter = () => ({ replace() {}, push() {}, refresh() {}, prefetch() {}, back() {} });
export const usePathname = () => (window as any).FIX?.path ?? "/collection";
export const useSearchParams = () => new URLSearchParams((window as any).FIX?.search ?? "");
export const redirect = () => {}; export const notFound = () => {};
export const unstable_rethrow = () => {}; export const useSelectedLayoutSegment = () => null; export const useParams = () => ({ id: "d1" }); export const permanentRedirect = () => {};
