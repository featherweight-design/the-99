import type { Metadata } from "next";
import { AdminSubSwitch } from "../../../components/admin/admin-sub-switch";
import { PEOPLE_VIEWS } from "../../../lib/admin/places";
import { SourceLinks } from "../../../components/admin/source-links";
import { FlyerCodes } from "../../../components/admin/flyer-codes";
import { InviteTreeView } from "../../../components/admin/invite-tree";
import { EmailPreviewCard } from "../../../components/admin/email-preview-card";
import { LaunchEmailCard } from "../../../components/admin/launch-email-card";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { readFlyerCodes, readLaunchSent } from "../../../lib/admin/flyers";
import { readSourceLinks } from "../../../lib/admin/source-links";
import { flyersView } from "../../../lib/admin/flyers-rule";
import { loadGroupHeads } from "../../../lib/admin/groups";
import { loadInviteTree } from "../../../lib/admin/invite-tree";
import { adminCopy } from "../../../lib/copy/admin";
import { flyerTrialEnabled } from "../../../lib/flyer/flag";
import { requestFlags } from "../../../lib/flags/request";

// The launch email's Send next N runs here as a Server Action: up to 25 sends, each with an 8s timeout (`launch-rule.ts`).
export const maxDuration = 300;

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: adminCopy.tabs.invites });

/**
 * `/admin/invites`, the sixth tab (invites plan PR 6b; handoff Admin M4): who invited whom, under the Links
 * section (open sign-up) and the Flyer codes section (flyer trial PR 4a), which the trial's switch decides for the admin reading it.
 */
export default async function AdminInvitesPage() {
  const { userId } = await requireAdmin();
  const showFlyers = flyerTrialEnabled(await requestFlags(userId));
  const [tree, flyers, groups, sent, links] = await Promise.all([
    loadInviteTree(),
    showFlyers ? readFlyerCodes(userId) : null,
    showFlyers ? loadGroupHeads() : [],
    readLaunchSent().catch(() => null),
    readSourceLinks(),
  ]);
  return (
    <>
      <AdminSubSwitch label={adminCopy.peopleViews.label} views={PEOPLE_VIEWS} current="invites" />
      <SourceLinks {...links} />
      {flyers && <FlyerCodes view={flyersView(flyers, new Date())} groups={groups.map((g) => ({ id: g.id, name: g.name })).sort((a, b) => a.name.localeCompare(b.name))} />}
      {/* Whatever the flyer switch says: at launch the trial is off and the list is still to be emailed. */}
      {/* The same padded column as the Flyer codes section above and the tree below, with the 12px gap the admin cards use. */}
      <div className="flex flex-col gap-[12px] px-[16px] pt-[16px] md:px-[28px] md:pt-[22px]">
        <LaunchEmailCard sent={sent} />
      </div>
      <InviteTreeView roots={tree.roots} accounts={tree.accounts} invited={tree.invited} waiting={tree.waiting} clerk={tree.clerk} />
      {/* R3: a test tool, last on the page. */}
      <div className="px-[16px] pb-[28px] md:px-[28px]"><EmailPreviewCard /></div>
    </>
  );
}
