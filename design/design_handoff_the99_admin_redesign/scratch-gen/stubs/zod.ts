const f: any = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : f), apply: () => f, construct: () => f });
export const z = f; export default f; export const createHash = f;
