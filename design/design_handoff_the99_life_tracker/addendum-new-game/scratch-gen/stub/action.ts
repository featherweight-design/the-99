const f: any = new Proxy(async () => null, { get: (_t, k) => (k === "then" ? undefined : f), apply: async () => null });
export default f;
export const markSeatNoticeSeenAction = async () => {}; export const markTableSeen = async () => {}; export const swapSeatDeckAction = async () => ({ ok: true });
export const closeTableAction = async () => ({ ok: true }); export const loadTableSetupAction = async () => null; export const reseatTableAction = async () => ({ ok: true });
export const gameLoggedAction = async () => null; export const setFriendsTableAction = async () => ({ ok: true, tableId: "t" }); export const setTableAction = async () => ({ ok: true, tableId: "t" }); export const loadFriendsTableAction = async () => null;
