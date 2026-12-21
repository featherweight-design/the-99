import { adminCopy } from "../copy/admin";
import { monthParam, sameMonth, type MonthKey } from "./costs-rule";

// Money's and People's views (admin redesign A5, B5, B6): which page each switch segment is, and the hrefs that keep
// Money's month as the switch moves between Spend, Revenue and Breakdown.

export const MONEY_VIEWS = ["spend", "revenue", "breakdown"] as const;
export type MoneyView = (typeof MONEY_VIEWS)[number];

export const parseMoneyView = (value: string | undefined): MoneyView =>
  (MONEY_VIEWS as readonly string[]).includes(value ?? "") ? (value as MoneyView) : "spend";

/** `/admin/money`, with `view` past Spend and `month` past the current one. */
export function moneyHref(view: MoneyView, month: MonthKey, current: MonthKey): string {
  const q = new URLSearchParams();
  if (view !== "spend") q.set("view", view);
  if (!sameMonth(month, current)) q.set("month", monthParam(month));
  const qs = q.toString();
  return qs ? `/admin/money?${qs}` : "/admin/money";
}

export function moneyViews(month: MonthKey, current: MonthKey, openDisputes: number) {
  return MONEY_VIEWS.map((v) => ({
    value: v,
    label: adminCopy.moneyViews[v],
    href: moneyHref(v, month, current),
    ...(v === "revenue" && openDisputes > 0 ? { count: openDisputes } : {}),
  }));
}

export type PeopleView = "accounts" | "groups" | "invites";

export const PEOPLE_VIEWS = [
  { value: "accounts", label: adminCopy.peopleViews.accounts, href: "/admin/accounts" },
  { value: "groups", label: adminCopy.peopleViews.groups, href: "/admin/groups" },
  { value: "invites", label: adminCopy.peopleViews.invites, href: "/admin/invites" },
] as const satisfies readonly { value: PeopleView; label: string; href: string }[];
