// /preview/screens/<screen>?state=&sign-up=open: one screen the app really draws, in one state, from sample data. The real
// components, held still by `PreviewStage`, so the words the copy editor finds are the ones players read.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { drawScreen } from "../../../../components/preview/draw-screen";
import { PreviewBar } from "../../../../components/preview/preview-bar";
import { adminMetadata, requireAdmin } from "../../../../lib/admin/access";
import { previewScreensCopy } from "../../../../lib/copy/preview-screens";
import { differsOnceOpen, isDrawn, momentOf, stateOf } from "../../../../lib/preview/screens";

type Props = { params: Promise<{ screen: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const generateMetadata = (): Promise<Metadata> =>
  adminMetadata<Metadata>({ title: previewScreensCopy.title, robots: { index: false, follow: false } });

export default async function PreviewScreenPage({ params, searchParams }: Props) {
  await requireAdmin();
  const { screen } = await params;
  if (!isDrawn(screen)) notFound();
  const query = await searchParams;
  const state = stateOf(screen, query.state);
  const open = differsOnceOpen(screen) && query["sign-up"] === "open";
  const moment = momentOf(screen, state);
  return (
    <>
      <PreviewBar screen={screen} state={state} open={open} />
      {/* Keyed, so each state is a fresh screen: the flows read what they open on once. */}
      <div key={`${moment}:${open}`} className="flex min-w-0 flex-1 flex-col">
        {drawScreen(moment, open)}
      </div>
    </>
  );
}
