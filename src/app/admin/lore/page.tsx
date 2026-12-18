import type { Metadata } from "next";
import { LoreList } from "../../../components/admin/lore-list";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { loadLoreList } from "../../../lib/admin/lore-read";
import { loreAdminCopy } from "../../../lib/copy/admin-lore";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: loreAdminCopy.tab });

/** `/admin/lore`, the Lore tab (Admin › Lore addendum M1–M3): Coming up by Monday, Out, Arcs and Wizards story posts. */
export default async function AdminLorePage() {
  await requireAdmin();
  const page = await loadLoreList(new Date());
  return <LoreList page={page} />;
}
