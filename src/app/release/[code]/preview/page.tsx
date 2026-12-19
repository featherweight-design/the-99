// /release/[code]/preview: the admin preview (Set release R17, readiness C7). Admins only, everyone else (signed out
// included) the app's 404; noindex. Works for any code in the records whatever RELEASE_ENABLED and the date say, so
// each release is checked on staging before it goes out. `?stage=` pins the day the page is drawn for. Reads the
// admin's own decks and collection; writes nothing and is never cached. *Play the takeover* replays the release-day
// takeover over the page without touching the admin's seen state. The Announced stage (addendum R2) has no page: it
// draws the shipped doors a reader meets that day.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { adminMetadata, requireAdmin } from "../../../../lib/admin/access";
import { requestFlags } from "../../../../lib/flags/request";
import { readerStoreForPage } from "../../../../lib/stores/preference";
import { storePreferenceEnabled } from "../../../../lib/stores/flag";
import { releaseByCode } from "../../../../lib/releases/records";
import { longDate, loadReleaseFriends, loadReleasePage } from "../../../../lib/releases/page";
import { loadLorePush } from "../../../../lib/releases/story-push";
import { parsePreviewStage, previewAsOf } from "../../../../lib/releases/preview";
import { loadTakeoverView } from "../../../../lib/releases/takeover";
import { StoreProvider } from "../../../../components/stores/store-provider";
import { ReleasePage } from "../../../../components/release/release-page";
import { ReleasePreviewBar } from "../../../../components/release/release-preview-bar";
import { ReleaseAnnouncedPreview } from "../../../../components/release/release-announced-preview";
import { loadAnnouncedPreview } from "../../../../lib/releases/announced-preview";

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
  const asOfDay = asOf.toISOString().slice(0, 10);
  // Announced (addendum R2, A4): no release page before the street date, so the doors a reader meets that day.
  if (stage === "announced") {
    const announced = await loadAnnouncedPreview(userId, record, asOf, env, store);
    return (
      <main>
        <ReleaseAnnouncedPreview
          bar={<ReleasePreviewBar code={record.code} stage={stage} asOf={longDate(asOfDay)} />}
          view={announced}
          today={asOfDay}
          now={asOf.toISOString()}
          opens={longDate(record.streetDate)}
        />
      </main>
    );
  }
  const view = await loadReleasePage(userId, record, asOf, store, env);
  if (!view) notFound();
  const [friends, takeover, push] = await Promise.all([
    loadReleaseFriends(userId, view.oracleIds), loadTakeoverView(userId, record), view.story.lead ? loadLorePush(userId, env) : Promise.resolve(null),
  ]);
  return (
    <main>
      <StoreProvider store={store} canChange={storePreferenceEnabled(env)}>
        <ReleasePage
          view={view}
          friends={friends}
          push={push}
          preview={<ReleasePreviewBar code={record.code} stage={stage} asOf={longDate(asOfDay)} takeover={takeover} />}
        />
      </StoreProvider>
    </main>
  );
}
