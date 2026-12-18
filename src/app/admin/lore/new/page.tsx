import type { Metadata } from "next";
import { LoreEditor } from "../../../../components/admin/lore-editor";
import { adminMetadata, requireAdmin } from "../../../../lib/admin/access";
import { loadLoreEditor } from "../../../../lib/admin/lore-read";
import { loreAdminCopy } from "../../../../lib/copy/admin-lore";

type Props = { searchParams: Promise<{ arc?: string | string[]; week?: string | string[] }> };

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: loreAdminCopy.newTitle });

/** `/admin/lore/new`, a new piece (addendum M4). Write it on an empty week passes `?arc=&week=` to place it there. */
export default async function AdminNewLorePiecePage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const arc = typeof params.arc === "string" ? params.arc : "";
  const week = typeof params.week === "string" ? Number.parseInt(params.week, 10) : NaN;
  const page = await loadLoreEditor(null, new Date(), arc && Number.isInteger(week) ? { arcId: arc, week } : undefined);
  return <LoreEditor page={page!} />;
}
