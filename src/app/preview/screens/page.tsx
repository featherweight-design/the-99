// /preview/screens: the admin's list of screens that are hard to reach (behind a flag, signed out, empty, shown once, broken),
// each opened with the copy editor working on it. Not in `src/proxy.ts`'s public list: it is for a signed-in admin, and
// anyone else gets the app's 404 (`requireAdmin`).
import type { Metadata } from "next";
import { ScreenList } from "../../../components/preview/screen-list";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { previewScreensCopy } from "../../../lib/copy/preview-screens";

export const generateMetadata = (): Promise<Metadata> =>
  adminMetadata<Metadata>({ title: previewScreensCopy.title, robots: { index: false, follow: false } });

export default async function PreviewScreensPage() {
  await requireAdmin();
  return <ScreenList />;
}
