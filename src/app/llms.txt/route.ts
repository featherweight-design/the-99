import { resolveFlags } from "../../lib/flags/snapshot";
import { publicLandingEnabled, publicPagesEnabled } from "../../lib/public/flag";
import { llmsText } from "../../lib/landing/llms";
import { preconUpgradeEnabled } from "../../lib/precons/upgrade/flag";
import { openSignUpEnabled } from "../../lib/sign-up/flag";
import { siteOrigin } from "../../lib/public/site-origin";

/** `/llms.txt` (`lib/landing/llms.ts`). It repeats the landing's words and links the sitemap, so it is a 404 while either is off. */
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const flags = await resolveFlags(null);
  if (!publicLandingEnabled(flags) || !publicPagesEnabled(flags)) return new Response("Not found", { status: 404 });
  const origin = (siteOrigin() ?? new URL(request.url)).origin;
  return new Response(llmsText(origin, preconUpgradeEnabled(flags), openSignUpEnabled(flags)), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=0, s-maxage=300" },
  });
}
