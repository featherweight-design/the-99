import type { Metadata } from "next";
import { AdminSubSwitch } from "../../../components/admin/admin-sub-switch";
import { CostsView } from "../../../components/admin/costs-view";
import { ModelsView } from "../../../components/admin/models-view";
import { PaymentsView } from "../../../components/admin/payments-view";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { listAccounts } from "../../../lib/admin/accounts";
import { loadCosts } from "../../../lib/admin/costs";
import { monthOf, monthStart, parseMonth, shiftMonth } from "../../../lib/admin/costs-rule";
import { adminEnvironment } from "../../../lib/admin/environment";
import { readJobValues } from "../../../lib/admin/github-variables";
import { MODEL_ROWS, rowSpend } from "../../../lib/admin/models";
import { namesFor } from "../../../lib/admin/names";
import { moneyViews, parseMoneyView } from "../../../lib/admin/places";
import { adminCopy } from "../../../lib/copy/admin";
import { loadPaymentsMonth, paymentAttention } from "../../../lib/payments/admin-read";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: adminCopy.places.money.title });

type Params = { month?: string | string[]; view?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * `/admin/money` (admin redesign A5, B5): Spend (Costs' tiles, caps and trend), Revenue (Payments) and Breakdown (Costs'
 * detail, the keys and the background jobs) under one switch. `?view=` picks the view; `?month=YYYY-MM` steps back
 * through UTC months as Costs and Payments did, and the switch keeps it.
 */
export default async function AdminMoneyPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { userId } = await requireAdmin();
  const now = new Date();
  const params = await searchParams;
  const month = parseMonth(one(params.month), now);
  const current = monthOf(now);
  const view = parseMoneyView(one(params.view));
  const attention = await paymentAttention().catch(() => ({ openDisputes: 0, paused: 0 }));
  const sub = <AdminSubSwitch label={adminCopy.moneyViews.label} views={moneyViews(month, current, attention.openDisputes)} current={view} />;

  if (view === "revenue") {
    const [payments, { accounts, clerk }] = await Promise.all([loadPaymentsMonth(monthStart(month), monthStart(shiftMonth(month, 1))), listAccounts()]);
    const ids = [
      ...payments.grants.map((g) => g.userId),
      ...payments.gifts.flatMap((g) => [g.userId, g.actorId]),
      ...payments.disputes.flatMap((d) => (d.userId ? [d.userId] : [])),
      ...payments.blocked.map((b) => b.userId),
    ];
    return (
      <>
        {sub}
        <PaymentsView
          month={month}
          current={current}
          payments={payments}
          names={namesFor(ids, accounts)}
          accounts={accounts.map((a) => ({ id: a.id, name: a.name, email: a.email }))}
          clerk={clerk}
        />
      </>
    );
  }

  const [{ summary, detail }, { accounts }, jobs] = await Promise.all([
    loadCosts(month, now),
    listAccounts(),
    view === "breakdown" ? readJobValues() : Promise.resolve(null),
  ]);
  // Every account the page draws is named masked (Admin R3, C5): the per-account rows.
  const names = namesFor(detail.accounts.map((a) => a.userId), accounts);
  const models =
    view === "breakdown" && jobs ? (
<ModelsView rows={MODEL_ROWS.map((def) => ({ ...def, ...rowSpend(def, detail) }))} jobs={jobs} />
    ) : undefined;
  return (
    <>
      {sub}
      <CostsView
        part={view}
        s={summary}
        detail={detail}
        names={names}
        env={adminEnvironment() ?? undefined}
        month={month}
        current={current}
        viewerId={userId}
        models={models}
      />
    </>
  );
}
