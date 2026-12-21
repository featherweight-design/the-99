import type { Metadata } from "next";
import { AdminHead } from "../../components/admin/admin-head";
import { adminMetadata, requireAdmin } from "../../lib/admin/access";
import { loadGroupHeads } from "../../lib/admin/groups";
import { loadLoreHeads } from "../../lib/admin/lore-read";
import { adminHeadCounts } from "../../lib/admin/today";
import { arcById } from "../../lib/lore/arcs";
import { isOut, mondayOf } from "../../lib/lore/schedule";
import { shortDay } from "../../lib/lore/view";
import { loreAdminCopy } from "../../lib/copy/admin-lore";

// Gated like the render: a stranger's 404 carries the root's metadata alone, as an unknown path's does.
export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ robots: { index: false, follow: false } });

/**
 * Every admin page: the gate, then the shared head (admin STATES D3). A `flex:1; min-height:0`
 * column inside `ShellMain`, never `100dvh`: the shell already reserves the header and the tab
 * bar (READINESS-audit finding 14). The shell scrolls the document, so nothing here is a
 * fixed-height box above a scrolling one: the head is `sticky` at the top (on a phone only its tab
 * strip stays, the rest scrolling away), and a page's pinned bar (Costs' month bar) is `sticky`
 * directly beneath it, at the `--admin-head-h` the head publishes from the measured height of its
 * pinned part (design table R2 delta `page`, and the head pinning row).
 *
 * The head is a client component keyed off the pathname, so the layout hands it every group's name
 * and description for a group's page to title itself with (one small query), and every Lore piece's title and place. Every group write
 * revalidates `/admin` as a layout, so the names are never stale.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { env } = await requireAdmin();
  // The head's counts (admin redesign B1): Feedback's unread rows and Today's ◆, two small reads that never throw.
  const [groups, lore, counts] = await Promise.all([loadGroupHeads(), loadLoreHeads(), adminHeadCounts()]);
  // A Lore piece's page titles itself with the piece (addendum M4): its title and `arc · Week n of m · Mon {date}` (`out
  // {date}` once it has gone out, as the drawn frame shows).
  const now = new Date();
  const pieces = lore.map((p) => {
    const arc = arcById(p.arcId);
    const day = arc ? shortDay(mondayOf(arc, p.week)) : "";
    return {
      id: p.id,
      title: p.title || loreAdminCopy.untitled,
      meta: arc ? loreAdminCopy.meta(arc.name, p.week, arc.weeks.length, isOut(p, now) ? loreAdminCopy.outOn(day) : `Mon ${day}`) : null,
    };
  });
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <AdminHead env={env} groups={groups} pieces={pieces} counts={counts} />
      {children}
    </div>
  );
}
