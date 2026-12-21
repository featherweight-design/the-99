import type { Metadata } from "next";
import { AdminSubSwitch } from "../../../components/admin/admin-sub-switch";
import { PEOPLE_VIEWS } from "../../../lib/admin/places";
import { AccountsList } from "../../../components/admin/accounts-list";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { adminCopy } from "../../../lib/copy/admin";
import { loadAccountsList } from "../../../lib/admin/account-page";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: adminCopy.tabs.accounts });

/** `/admin/accounts`, the fourth tab (admin STATES A1 to A3; plan 9b). */
export default async function AdminAccountsPage() {
  const { userId, env } = await requireAdmin();
  const list = await loadAccountsList();
  return (
    <>
      {/* Admin redesign B6: Accounts, Groups and Invites under People's switch. */}
      <AdminSubSwitch label={adminCopy.peopleViews.label} views={PEOPLE_VIEWS} current="accounts" />
      <AccountsList rows={list.rows} clerk={list.clerk} month={list.month} env={env} viewerId={userId} />
    </>
  );
}
