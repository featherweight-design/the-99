// /release/[code]: a release's page (Set release R1–R8). Signed in (the proxy's sign-in with a return, C8). The app's 404
// for a code missing from the records, a reader with RELEASE_ENABLED off, or before the release's moment (C9): the
// Announced stage is pending its addendum. The read is cached per reader and day under the reader's tag (C10).

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUserId } from "../../../lib/auth";
import { requestFlags } from "../../../lib/flags/request";
import { cacheForUser } from "../../../lib/cache/user-lists";
import { readerStoreForPage } from "../../../lib/stores/preference";
import { storePreferenceEnabled } from "../../../lib/stores/flag";
import { releaseEnabled } from "../../../lib/releases/flag";
import { releaseByCode, releaseMoment } from "../../../lib/releases/records";
import { loadReleaseFriends, loadReleasePage } from "../../../lib/releases/page";
import { loadLorePush } from "../../../lib/releases/story-push";
import { StoreProvider } from "../../../components/stores/store-provider";
import { ReleasePage } from "../../../components/release/release-page";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const record = releaseByCode((await params).code);
  return { title: record?.name ?? "Release" };
}

export default async function ReleaseRoute({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const record = releaseByCode(code);
  const now = new Date();
  if (!record || !releaseEnabled(env) || now < releaseMoment(record)) notFound();
  const store = await readerStoreForPage(userId, env);
  const day = now.toISOString().slice(0, 10);
  // Ten minutes, not the hour: from day 14 the read takes EDHREC's picks from `edhrec_cache`, whose writes clear no tag
  // (the set page's deck fits, same reason).
  const view = await cacheForUser(userId, ["release-2", record.code, store, day], () => loadReleasePage(userId, record, now, store, env), {
    ceilingSeconds: 600,
  });
  if (!view) notFound();
  // Read per request, apart from the cached page (Lore boost B5): Settings' push writes clear no list tag.
  const [friends, push] = await Promise.all([
    loadReleaseFriends(userId, view.oracleIds),
    view.story.lead ? loadLorePush(userId, env) : Promise.resolve(null),
  ]);
  return (
    <main>
      <StoreProvider store={store} canChange={storePreferenceEnabled(env)}>
        <ReleasePage view={view} friends={friends} push={push} />
      </StoreProvider>
    </main>
  );
}
