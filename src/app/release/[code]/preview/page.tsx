// /release/[code]/preview: the admin preview (Set release R17, readiness C7). Admins only, everyone else (signed out
// included) the app's 404; noindex. Works for any code in the records whatever RELEASE_ENABLED and the date say, so
// each release is checked on staging before it goes out. `?stage=` pins the day the page is drawn for. Reads the
// admin's own decks and collection; writes nothing and is never cached. *Play the takeover* replays the release-day
// takeover over the page without touching the admin's seen state.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminMetadata, requireAdmin } from "../../../../lib/admin/access";
import { requestFlags } from "../../../../lib/flags/request";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import { storePreferenceEnabled } from "../../../../lib/stores/flag";
import { releaseByCode } from "../../../../lib/releases/records";
import { longDate, loadReleaseFriends, loadReleasePage } from "../../../../lib/releases/page";
import { parsePreviewStage, previewAsOf } from "../../../../lib/releases/preview";
import { loadTakeoverView } from "../../../../lib/releases/takeover";
import { StoreProvider } from "../../../../components/stores/store-provider";
import { ReleasePage } from "../../../../components/release/release-page";
import { ReleasePreviewBar } from "../../../../components/release/release-preview-bar";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ robots: { index: false, follow: false } });

export default async function ReleasePreviewRoute({ params, searchParams }: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ stage?: string | string[] }>;
}) {
  const { userId } = await requireAdmin();
  const record = releaseByCode((await params).code);
  if (!record) notFound();
  const stage = parsePreviewStage((await searchParams).stage);
  const asOf = previewAsOf(record, stage);
  const env = await requestFlags(userId);
  const store = await readerStoreForPage(userId, env);
  const view = await loadReleasePage(userId, record, asOf, store, env);
  if (!view) notFound();
  const [friends, takeover] = await Promise.all([loadReleaseFriends(userId, view.oracleIds), loadTakeoverView(userId, record)]);
  return (
    <main>
      <StoreProvider store={store} canChange={storePreferenceEnabled(env)}>
        <ReleasePage
          view={view}
          friends={friends}
          preview={<ReleasePreviewBar code={record.code} stage={stage} asOf={longDate(asOf.toISOString().slice(0, 10))} takeover={takeover} />}
        />
      </StoreProvider>
    </main>
  );
}
