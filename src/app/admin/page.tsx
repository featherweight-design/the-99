import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TodayView } from "../../components/admin/today-view";
import { adminMetadata, requireAdmin } from "../../lib/admin/access";
import { loadToday } from "../../lib/admin/today";
import { adminCopy } from "../../lib/copy/admin";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: adminCopy.places.today.title });

/**
 * `/admin` is Today (admin redesign A1): what needs the owner, this month's money, the newest feedback, the flags
 * changed lately and the dashboards elsewhere. Costs moved to `/admin/money`; an old `/admin?month=` link lands there.
 */
export default async function AdminTodayPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  await requireAdmin();
  const month = (await searchParams).month;
  if (month) redirect(`/admin/money?month=${encodeURIComponent(Array.isArray(month) ? month[0] : month)}`);
  return <TodayView d={await loadToday()} />;
}
