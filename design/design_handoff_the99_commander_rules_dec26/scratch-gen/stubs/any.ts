const f: any = new Proxy(function () {}, { get: (_t, k) => (k === "then" ? undefined : f), apply: () => undefined });
export default f;
export const saveTrackerGameAction = async () => ({ ok: true });
export const undoTrackerGameAction = async () => ({ result: "undone" });
