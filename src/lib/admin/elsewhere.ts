import type { AdminGlyph, Tone } from "../../components/admin/admin-icons";

// Today's Elsewhere links (admin redesign A4, B4): the dashboards that live outside the app, in one file rather than
// env vars, since they are the owner's own bookmarks and never secret. Each opens in a new tab.

export type OutLink = { icon: AdminGlyph; label: string; meta: string; href: string };
export type OutGroup = { title: string; tone: Tone; links: OutLink[] };

export const SENTRY_ORG_URL = "https://fw-design.sentry.io";
export const FWD_COSTS_REPO_URL = "https://github.com/featherweight-design/fwd-costs";

/** A month's fwd-costs report on GitHub (`reports/YYYY-MM.md`, committed each Monday). */
export const fwdCostsReportUrl = (month: string) => `${FWD_COSTS_REPO_URL}/blob/main/reports/${month}.md`;

/** Sentry's issue search for a problem report's digest (the error chip on Feedback). */
export const sentryDigestUrl = (digest: string) => `${SENTRY_ORG_URL}/issues/?query=${encodeURIComponent(`digest:${digest}`)}`;

/**
 * Where the error chip goes (A6): the report's own Sentry event when the error screen caught one (an event id in issue
 * search opens that event), else the digest search; null with neither.
 */
export function sentryIssueUrl({ eventId, digest }: { eventId: string | null; digest: string | null }): string | null {
  if (eventId && /^[0-9a-f]{32}$/i.test(eventId)) return `${SENTRY_ORG_URL}/issues/?query=${eventId}`;
  return digest ? sentryDigestUrl(digest) : null;
}

export function elsewhereGroups(month: { param: string; name: string }): OutGroup[] {
  return [
    {
      title: "Sentry",
      tone: "danger",
      links: [
        { icon: "bug", label: "The 99: errors", meta: "production", href: `${SENTRY_ORG_URL}/dashboard/10854307/` },
        { icon: "gauge", label: "The 99: performance", meta: "production", href: `${SENTRY_ORG_URL}/dashboard/10854309/` },
        { icon: "issues", label: "Issues", meta: "unresolved, the-99", href: `${SENTRY_ORG_URL}/projects/the-99/` },
        { icon: "bell", label: "Alerts", meta: "new issue, regression, spike", href: `${SENTRY_ORG_URL}/alerts/rules/` },
      ],
    },
    {
      title: "PostHog",
      tone: "warning",
      links: [
        { icon: "cursor", label: "Core actions", meta: "weekly readers", href: "https://us.posthog.com/project/697531/dashboard/2410038" },
        { icon: "features", label: "Feature use", meta: "weekly, by feature", href: "https://us.posthog.com/project/697531/dashboard/2547229" },
        { icon: "funnel", label: "Funnels", meta: "where readers get to", href: "https://us.posthog.com/project/697531/dashboard/2410039" },
        { icon: "newcomer", label: "Newcomers", meta: "poster to first action", href: "https://us.posthog.com/project/697531/dashboard/2394091" },
        { icon: "loop", label: "Retention", meta: "weekly, eight weeks", href: "https://us.posthog.com/project/697531/dashboard/2410040" },
      ],
    },
    {
      title: "Costs across apps",
      tone: "fact",
      links: [
        { icon: "receipt", label: "fwd-costs", meta: `${month.name} report`, href: fwdCostsReportUrl(month.param) },
        { icon: "cap", label: "Anthropic limits", meta: "console, spend alerts", href: "https://console.anthropic.com/settings/limits" },
      ],
    },
  ];
}
