import type { Metadata } from "next";
import { DeletedGroupToast } from "../../../components/admin/deleted-group-toast";
import { LoreList } from "../../../components/admin/lore-list";
import { deletedParam } from "../../../lib/admin/groups-rule";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { loadLoreList } from "../../../lib/admin/lore-read";
import { loreAdminCopy } from "../../../lib/copy/admin-lore";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: loreAdminCopy.tab });

/** `/admin/lore`, the Lore tab (Admin › Lore addendum M1–M3): Coming up by Monday, Out, Arcs and Wizards story posts. */
type Props = { searchParams: Promise<{ out?: string | string[]; deleted?: string | string[] }> };

export default async function AdminLorePage({ searchParams }: Props) {
  await requireAdmin();
  const { out, deleted } = await searchParams;
  const page = await loadLoreList(new Date(), out === "all");
  return (
    <>
      <LoreList page={page} />
      {/* A deleted draft's toast (readiness clarification 9). */}
      <DeletedGroupToast name={deletedParam(deleted)} title={loreAdminCopy.deleted} kind="lore-deleted" />
    </>
  );
}
