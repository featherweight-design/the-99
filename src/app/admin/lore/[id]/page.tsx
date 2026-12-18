import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LoreEditor } from "../../../../components/admin/lore-editor";
import { adminMetadata, requireAdmin } from "../../../../lib/admin/access";
import { loadLoreEditor } from "../../../../lib/admin/lore-read";
import { loreAdminCopy } from "../../../../lib/copy/admin-lore";

type Props = { params: Promise<{ id: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: loreAdminCopy.tab });

/** `/admin/lore/<id>`, one piece's editor (addendum M4–M8). The gate comes before the id is checked; an unknown id is the 404. */
export default async function AdminLorePiecePage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const page = await loadLoreEditor(id, new Date());
  if (!page) notFound();
  // Keyed on the piece and its state: Schedule, Unschedule and going out remount the editor on the stored piece. A plain
  // Save keeps the key; the editor then follows the stored values itself (`save()` in lore-editor.tsx).
  return <LoreEditor key={`${page.piece.id}:${page.piece.state}`} page={page} />;
}
