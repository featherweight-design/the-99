import { OgDeckImage } from "../../../components/public/og-deck-image";
import { publicDeckPreview } from "../../../components/public/deck-preview";
import { inlineImage, OG_IMAGE_TYPE, serveLivePreview } from "../../../lib/og/serve";
import { loadPublicDeck } from "../../../lib/social/public-deck";

/**
 * The public deck page's link-preview image (public deck link L10): the commander page's image with the deck in place.
 * Drawn per request from the same live read and never stored (`serveLivePreview`), so an ended link's image 404s with its
 * page. Never the owner's name.
 */
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = OG_IMAGE_TYPE;

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const deck = await loadPublicDeck(token);
  if (!deck) return new Response(null, { status: 404 });
  const preview = publicDeckPreview(deck);
  return serveLivePreview({
    label: "public deck image",
    draw: async (withArt) => {
      if (!withArt || !preview.artCropUri) return <OgDeckImage deck={{ ...preview, artCropUri: null }} />;
      return <OgDeckImage deck={{ ...preview, artCropUri: await inlineImage(preview.artCropUri) }} />;
    },
  });
}
