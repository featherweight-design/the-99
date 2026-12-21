import type { Metadata } from "next";
import { FeedbackList } from "../../../components/admin/feedback-list";
import { adminMetadata, requireAdmin } from "../../../lib/admin/access";
import { readFeedback } from "../../../lib/admin/feedback";
import { parseFeedbackAccount, parseFeedbackFilter } from "../../../lib/admin/feedback-rule";
import { namesFor } from "../../../lib/admin/names";
import { listAccounts } from "../../../lib/admin/accounts";
import { adminCopy, feedbackAdminCopy } from "../../../lib/copy/admin";
import { feedbackEnabled } from "../../../lib/feedback/flag";
import { requestFlags } from "../../../lib/flags/request";

export const generateMetadata = (): Promise<Metadata> => adminMetadata<Metadata>({ title: adminCopy.tabs.feedback });

/**
 * `/admin/feedback` (flyer trial, admin Feedback PR B; board 11; admin redesign A6). `?filter=` is all (open), problem,
 * check_in or done; `?account=` narrows every pill to one account's rows (the account page's *Open in Feedback ›*).
 * With the feedback switch off for the admin reading it, one plain line and no read. Opening the tab marks nothing read.
 */
export default async function AdminFeedbackPage({ searchParams }: { searchParams: Promise<{ filter?: string | string[]; account?: string | string[] }> }) {
  const { userId } = await requireAdmin();
  if (!feedbackEnabled(await requestFlags(userId))) {
    return <p className="m-0 px-[16px] pt-[18px] text-pretty text-[13px] leading-[1.6] text-[color:var(--fg-muted)] md:px-[28px]">{feedbackAdminCopy.off}</p>;
  }
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const filter = parseFeedbackFilter(one(params.filter));
  const account = parseFeedbackAccount(one(params.account));
  const [read, accountName] = await Promise.all([
    readFeedback({ filter, account }),
    account ? listAccounts().then(({ accounts }) => namesFor([account], accounts)[account] ?? null) : Promise.resolve(null),
  ]);
  return (
    <FeedbackList
      key={`${filter}:${account ?? ""}`}
      filter={filter}
      account={account ? { id: account, name: accountName } : null}
      read={read}
      nowMs={new Date().getTime()}
    />
  );
}
