import { landingCopy } from "../copy/landing";
import { publicPagesCopy } from "../copy/public-pages";

/**
 * `/llms.txt`: what The 99 is, in plain text, for an AI agent reading the site (llmstxt.org's layout: a title, a quoted
 * summary, then sections of links). Every sentence about the app is one the landing or the public pages already show, taken
 * from their copy modules, so this file cannot say something the site does not. Google says it ignores the file, and no AI
 * company documents reading it; it costs nothing and helps an agent that is handed the address.
 */
export function llmsText(origin: string): string {
  const { hero, loop, credits, launch, meta } = landingCopy;
  return [
    "# The 99",
    "",
    `> ${meta.description}`,
    "",
    publicPagesCopy.signedOut.body,
    "",
    hero.line,
    "",
    `## ${loop.eyebrow}`,
    "",
    ...loop.steps.map((s) => `- ${s.title}: ${s.line}`),
    "",
    `## ${credits.free.title}`,
    "",
    ...credits.free.items.map((item) => `- ${item}`),
    "",
    `## ${credits.paid.title}`,
    "",
    ...landingCopy.tools.map((t) => `- ${t.name}: ${t.tip}`),
    "",
    `## ${launch.regionLabel}`,
    "",
    launch.body,
    "",
    "## Pages",
    "",
    `- [The 99](${origin}/): ${meta.title}`,
    `- [Commander and card pages](${origin}/sitemap.xml): ${landingCopy.written.leadCommanders}`,
    "",
  ].join("\n");
}
