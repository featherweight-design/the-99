// The made-up friend the admin's preview screens name (`/preview/screens`). Here because only the social layer mints a name.
import { named } from "../person-name/mint";
import type { LinkOwner } from "./link-landing";

export const PREVIEW_FRIEND: LinkOwner = { publicId: "preview", displayName: named("Sam"), commander: null };
