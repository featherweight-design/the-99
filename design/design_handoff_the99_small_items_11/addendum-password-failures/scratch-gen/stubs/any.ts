const f: any = new Proxy(function () {}, { get: () => f, apply: () => undefined });
export default f; export const isClerkAPIResponseError = () => false; export const useRouter = () => ({ push() {}, replace() {} }); export const usePathname = () => "/sign-up"; export const useSearchParams = () => new URLSearchParams(); export const redirect = () => {};
