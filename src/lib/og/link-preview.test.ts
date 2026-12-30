// @vitest-environment node
import { statSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { landingCopy } from "../copy/landing";
import { defaultLinkPreview, HOME_PICTURE, linkPreview } from "./link-preview";

const image = (preview: ReturnType<typeof linkPreview>) => (preview.openGraph!.images as { url: string; width: number; height: number }[])[0];

describe("what a pasted link shows", () => {
  it("carries the title, the tag line and a picture", () => {
    const { openGraph, twitter } = linkPreview({ title: "Hello" });
    expect(openGraph).toMatchObject({ title: "Hello", description: landingCopy.meta.description });
    expect(twitter).toMatchObject({ card: "summary_large_image", title: "Hello" });
  });

  it("leaves the words to each page in the app-wide default, so a page's own description is what unfurls", () => {
    for (const block of [defaultLinkPreview.openGraph, defaultLinkPreview.twitter]) {
      expect(block).not.toHaveProperty("title");
      expect(block).not.toHaveProperty("description");
      expect(block).toMatchObject({ images: [HOME_PICTURE] });
    }
  });

  it("points at files of the size it says, under WhatsApp's 600 KB", async () => {
    for (const picture of ["home", "invite"] as const) {
      const { url, width, height } = image(linkPreview({ title: "Hello", picture }));
      const file = join(process.cwd(), "public", url);
      expect(await sharp(file).metadata()).toMatchObject({ format: "jpeg", width, height });
      expect(statSync(file).size).toBeLessThan(600_000);
    }
  });
});
