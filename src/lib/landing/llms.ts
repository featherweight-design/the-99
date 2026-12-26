import { landingCopy } from "../copy/landing";
import { openSignUpCopy } from "../copy/open-sign-up";
import { publicPagesCopy } from "../copy/public-pages";
import { UPGRADE_UNITS } from "../precons/upgrade/constants";
import { listedTools } from "./tools";

/**
 * `/llms.txt`: what The 99 is, in plain text, for an AI agent reading the site (llmstxt.org's layout: a title, a quoted
 * summary, then sections of links). Every sentence about the app comes from the landing's and the public pages' copy
 * modules, so a copy edit there reaches this file too. Google says it ignores the file, and no AI
 * company documents reading it; it costs nothing and helps an agent that is handed the address.
 */
export function llmsText(origin: string, upgrade: boolean, open = false): string {
  const { hero, loop, credits, launch, meta } = landingCopy;
  // The landing's own list and order. No cost is written here, so the units only sort it.
  const tools = listedTools(upgrade ? { units: UPGRADE_UNITS } : null);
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
    ...tools.map((t) => `- ${t.name}: ${t.tip}`),
    "",
    `## ${open ? openSignUpCopy.panel.title : launch.regionLabel}`,
    "",
    open ? openSignUpCopy.anyone : launch.body,
    "",
    "## Pages",
    "",
    `- [The 99](${origin}/): ${meta.title}`,
    `- [Commander and card pages](${origin}/sitemap.xml): ${landingCopy.written.leadCommanders}`,
    "",
  ].join("\n");
}
