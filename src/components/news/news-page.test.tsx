import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../shell/pending-reporter", () => ({ PendingReporter: () => null }));
vi.mock("../shell/pending-track", () => ({ PendingTrack: () => null }));

import { paragraphsOf } from "../../lib/copy-editor/validate";
import { indexRows, matchText } from "../../lib/copy-editor/match";
import { newsCopy } from "../../lib/copy/news";
import { ALL_POSTS } from "../../lib/news/posts";
import { NewsLog } from "./news-log";
import { NewsPostPage } from "./news-page";

const text = (html: string) => {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
};

describe("a feature's page", () => {
  it.each(ALL_POSTS.map((p) => [p.id, p] as const))("%s draws every paragraph on its own, each one a way into the whole piece", (_id, post) => {
    const page = text(renderToStaticMarkup(<NewsPostPage post={post} />));
    const drawn = [...page.querySelectorAll("p")].map((p) => p.textContent);
    const key = `src/lib/copy/news-posts.ts#newsPostsCopy.${post.id}.note`;
    const index = indexRows([{ key, kind: "text", text: post.copy.note, placeholders: [], context: "", readOnly: "" }]);
    for (const p of paragraphsOf(post.copy.note)) {
      expect(drawn).toContain(p);
      expect(matchText(index, p).map((m) => m.row.key)).toEqual([key]);
    }
    for (const p of paragraphsOf(post.copy.went)) expect(drawn).toContain(p);
  });

  it("says where AI is used, and only there", () => {
    for (const post of ALL_POSTS) {
      const page = text(renderToStaticMarkup(<NewsPostPage post={post} />));
      expect(page.querySelectorAll('a[href="/ai"]').length, post.id).toBe(post.ai ? 1 : 0);
    }
  });

  it("points the button at the reader's own commander when a deck has something waiting", () => {
    const post = ALL_POSTS.find((p) => p.id === "strategies")!;
    const page = text(renderToStaticMarkup(<NewsPostPage post={post} yours={[{ deckId: "d", deck: "Fixture", commander: "Zork, the Fixture", art: "https://example.com/a.jpg", count: 2, href: "/commanders/zork" }]} />));
    const button = page.querySelector("header a")!;
    expect(button.getAttribute("href")).toBe("/commanders/zork");
    expect(button.textContent).toBe(newsCopy.seeYours("Zork"));
  });
});

it("lists every post it is handed, the first one large", () => {
  const list = text(renderToStaticMarkup(<NewsLog posts={ALL_POSTS} />));
  expect(list.querySelectorAll("[data-news-tile]").length).toBe(ALL_POSTS.length - 1);
  expect(list.querySelector("section h2")!.textContent).toBe(ALL_POSTS[0].copy.title);
});
