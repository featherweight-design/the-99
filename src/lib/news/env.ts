import { requestFlags } from "../flags/request";
import { resolveFlags } from "../flags/snapshot";

/** The switches `/new` is decided from: the reader's own, or the app-wide ones for a stranger. */
export const newsEnv = (userId: string | null | undefined): Promise<NodeJS.ProcessEnv> => (userId ? requestFlags(userId) : resolveFlags(null));
