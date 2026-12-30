import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { NewsFrame } from "../../../components/news/news-frame";
import { NewsPostPage } from "../../../components/news/news-page";
import { PostSeen } from "../../../components/news/post-seen";
import { newsEnv } from "../../../lib/news/env";
import { featurePostsEnabled } from "../../../lib/news/flag";
import { livePosts, newsHref, type NewsPost } from "../../../lib/news/posts";
import { loadYours, type Yours } from "../../../lib/news/yours";
import { siteOrigin } from "../../../lib/public/site-origin";
import { observeAnonymousHit } from "../../../lib/rate/anon";
import { reportSurvived } from "../../../lib/sentry/survived";

/** `/new/<slug>`: one big feature's page, public as `/new` is. An address that names no post, or one whose feature is off for this reader, is a 404. */
type Params = { params: Promise<{ slug: string }> };

async function readPost(userId: string | null, slug: string): Promise<NewsPost | null> {
  const env = await newsEnv(userId);
  return featurePostsEnabled(env) ? (livePosts(env).find((p) => p.slug === slug) ?? null) : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const [{ slug }, { userId }] = await Promise.all([params, auth()]);
  const post = await readPost(userId, slug);
  if (!post) return {};
  const { title, hook: description } = post.copy;
  const url = newsHref(post);
  return { metadataBase: siteOrigin(), title, description, alternates: { canonical: url }, openGraph: { title, description, url, type: "article", images: [post.art] }, twitter: { card: "summary_large_image", title, description, images: [post.art] } };
}

/** The reader's decks with strategies waiting. The page stands without them, so a failed read draws none. */
async function yoursFor(userId: string | null, post: NewsPost): Promise<Yours[]> {
  if (!userId || post.id !== "strategies") return [];
  try {
    return await loadYours(userId);
  } catch (error) {
    reportSurvived("news.yours", error);
    return [];
  }
}

export default async function NewsPostRoute({ params }: Params) {
  const [{ slug }, { userId }] = await Promise.all([params, auth()]);
  const post = await readPost(userId, slug);
  if (!post) notFound();
  if (!userId) await observeAnonymousHit(await headers());
  return (
    <NewsFrame signedIn={userId !== null}>
      <NewsPostPage post={post} yours={await yoursFor(userId, post)} />
      {userId && <PostSeen slug={post.slug} />}
    </NewsFrame>
  );
}
