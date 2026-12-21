import { redirect } from "next/navigation";
import { requireAdmin } from "../../../lib/admin/access";

/** `/admin/models` folded into Money › Breakdown (admin redesign C3, D5). */
export default async function AdminModelsPage() {
  await requireAdmin();
  redirect("/admin/money?view=breakdown");
}
