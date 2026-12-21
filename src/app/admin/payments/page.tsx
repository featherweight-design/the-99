import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin/access";

/** `/admin/payments` is Money › Revenue now (admin redesign A5); the month carries over. */
export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  await requireAdmin();
  const raw = (await searchParams).month;
  const month = Array.isArray(raw) ? raw[0] : raw;
  redirect(month ? `/admin/money?view=revenue&month=${encodeURIComponent(month)}` : "/admin/money?view=revenue");
}
