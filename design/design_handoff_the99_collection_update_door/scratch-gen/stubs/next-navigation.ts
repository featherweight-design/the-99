export const useRouter = () => ({ replace() {}, push() {}, refresh() {}, prefetch() {}, back() {} });
export const usePathname = () => (window as any).FIX?.path ?? "/collection";
export const useSearchParams = () => new URLSearchParams();
export const redirect = () => {}; export const notFound = () => {};
