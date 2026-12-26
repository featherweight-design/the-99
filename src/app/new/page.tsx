import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { NewsFrame } from "../../components/news/news-frame";
import { NewsLog } from "../../components/news/news-log";
import { newsCopy } from "../../lib/copy/news";
import { newsEnv } from "../../lib/news/env";
import { featurePostsEnabled } from "../../lib/news/flag";
import { livePosts } from "../../lib/news/posts";
import { siteOrigin } from "../../lib/public/site-origin";
import { observeAnonymousHit } from "../../lib/rate/anon";

/**
 * `/new`: every big feature with a page of its own, newest first. Public in `src/proxy.ts`; a signed-in reader's own switches decide it, a
 * stranger's are the app-wide ones. Off, or with no post on, a 404.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { userId } = await auth();
  if (!featurePostsEnabled(await newsEnv(userId))) return {};
  return { metadataBase: siteOrigin(), title: newsCopy.name, description: newsCopy.lead, alternates: { canonical: "/new" } };
}

export default async function NewsLogRoute() {
  const { userId } = await auth();
  const env = await newsEnv(userId);
  const posts = featurePostsEnabled(env) ? livePosts(env) : [];
  if (posts.length === 0) notFound();
  if (!userId) await observeAnonymousHit(await headers());
  return <NewsFrame signedIn={userId !== null}><NewsLog posts={posts} /></NewsFrame>;
}
