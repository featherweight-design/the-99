// The app's own emails on the admin's preview screens: the builders' real html, drawn in the page (not a frame, whose words the copy
// editor cannot read), with the lines a reader meets outside the picture above and below it. Clerk's two are set in Clerk, not here.
import type { ReactNode } from "react";
import { codeEmailCopy, inviteEmailCopy, launchEmailCopy } from "../../lib/copy/emails";
import { previewScreensCopy } from "../../lib/copy/preview-screens";
import { codeEmailParts } from "../../lib/email/code-mail";
import { inviteEmailParts } from "../../lib/email/invite-mail";
import { launchEmailParts, type LaunchSource } from "../../lib/email/launch-mail";
import { INK } from "../../lib/email/shell";
import { reportMailBody } from "../../lib/feedback/report-mail";
import type { ParsedReport } from "../../lib/feedback/report-rule";
import { CODE_TTL_MS } from "../../lib/invites/rules";
import { PREVIEW_FRIEND } from "../../lib/social/preview-people";
import { InviteHand } from "../email/invite-hand-image";

const copy = previewScreensCopy.email;
const ORIGIN = "https://the-99.dev";
const SAMPLE = `${ORIGIN}/preview-sample`;
const CODE = "482913";
const DAYS = 7;
const COMMANDER = "Zimone, Mystery Unraveler";
/** Zimone’s art crop, as the app's own demo cards draw it. */
const ART = "https://cards.scryfall.io/art_crop/front/3/0/30f23588-5064-48d9-a271-039df757f8d2.jpg";

/** The shell's own phone rules (`renderShell`), scoped to the drawn email: its `<head>` is not drawn. */
const PHONE_RULES = `@media (max-width:620px){[data-email] .pad{padding-left:24px!important;padding-right:24px!important}[data-email] .gut{padding-left:12px!important;padding-right:12px!important}[data-email] .h1{font-size:26px!important}[data-email] .fbox{padding:22px 18px 20px!important}}`;

/** The document's body, with its pictures read from this site, so a preview shows this version's. */
function bodyOf(html: string): string {
  const from = html.indexOf(">", html.indexOf("<body")) + 1;
  return (
    html.slice(from, html.lastIndexOf("</body>")).replaceAll(`src="${ORIGIN}/`, 'src="/')
      // A kicker's words share their text with its two diamonds, which the copy editor cannot match to a line. Alone they can be.
      .replace(/(&#9670;&nbsp;&nbsp;)([^<]+?)(&nbsp;&nbsp;&#9670;)/g, "$1<span>$2</span>$3")
  );
}

function Lines({ title, lines }: { title: string; lines: readonly string[] }) {
  return (
    <section className="flex flex-col gap-[8px]">
      <h2 className="m-0 font-mono text-[10.5px] font-normal uppercase tracking-[0.12em] text-[color:var(--fg-faint)]">{title}</h2>
      {lines.map((line) => <p key={line} className="m-0 text-[13.5px] leading-[1.55] text-[color:var(--fg-body)] [overflow-wrap:anywhere]">{line}</p>)}
    </section>
  );
}

/** `text`: what the plain-text version says in its own words; `alts`: what stands in for a picture that is not loaded. */
function Email({ mail, inbox, text, alts, children }: { mail: { subject: string; html: string }; inbox: string; text: readonly string[]; alts: readonly string[]; children?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-[18px] px-[16px] py-[20px] md:py-[28px]">
      <Lines title={copy.inbox} lines={[mail.subject, inbox]} />
      <style>{PHONE_RULES}</style>
      <div data-email="" className="overflow-hidden rounded-[12px] border border-solid border-[color:var(--border)]" dangerouslySetInnerHTML={{ __html: bodyOf(mail.html) }} />
      {children}
      {text.length > 0 && <Lines title={copy.text} lines={text} />}
      {alts.length > 0 && <Lines title={copy.alts} lines={alts} />}
    </div>
  );
}

const minutes = Math.round(CODE_TTL_MS / 60_000);

export function CodeEmail() {
  return <Email mail={codeEmailParts(CODE, ORIGIN)} inbox={codeEmailCopy.preheader(minutes)} text={[codeEmailCopy.textLead]} alts={[]} />;
}

export function InviteEmail({ state }: { state: "named" | "noName" | "picture" }) {
  const c = inviteEmailCopy;
  if (state === "picture") {
    // The hand is a 560x540 picture drawn at half that in the email; larger here, so its words can be read and pressed.
    return (
      <div className="flex flex-1 items-center justify-center overflow-hidden py-[24px]" style={{ background: INK }}>
        {/* The real picture is pixels; here its name is page text, so it takes the mark every name on a page does. */}
        <div className="ph-no-capture max-md:[zoom:0.65]"><InviteHand face={{ name: PREVIEW_FRIEND.displayName, commanderName: COMMANDER, art: ART }} /></div>
      </div>
    );
  }
  const senderName = state === "named" ? "Sam" : null;
  const mail = inviteEmailParts({ to: "you@example.com", senderName, url: SAMPLE, days: DAYS, origin: ORIGIN, handUrl: null, commanderName: null });
  return (
    <Email
      mail={mail}
      inbox={senderName ? c.preheader(senderName, DAYS) : c.anon.preheader(DAYS)}
      text={[c.textLinkLabel]}
      alts={senderName ? [c.heroAlt(senderName, COMMANDER), c.heroPlainAlt] : [c.heroPlainAlt]}
    />
  );
}

export function LaunchEmail({ state }: { state: LaunchSource }) {
  const c = launchEmailCopy;
  return (
    <Email
      mail={launchEmailParts({ origin: ORIGIN, source: state, unsubscribeUrl: SAMPLE })}
      inbox={c.preheader}
      text={[c.textLead, c.textLinkLabel, ...c.features.flatMap((f) => ("textBody" in f ? [f.textBody] : [])), c.textUnsubscribe]}
      alts={[c.fanAlt, ...c.features.map((f) => f.alt)]}
    />
  );
}

const REPORT: ParsedReport = { ...copy.report, page: "/decks", source: "report", digest: null, sentryEventId: null };

/** The report the app mails to its owner, from the lines its real builder writes. Each label is its own element, so the editor finds it. */
export function ReportEmail() {
  const mail = reportMailBody(REPORT, "iPhone, Safari", REPORT.source);
  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-[18px] px-[16px] py-[20px] md:py-[28px]">
      <Lines title={copy.inbox} lines={[mail.subject, reportMailBody({ ...REPORT, page: null }, null, REPORT.source).subject]} />
      <div className="flex flex-col gap-[14px] rounded-[12px] border border-solid border-[color:var(--border)] p-[18px] text-[14px] leading-[1.5] text-[color:var(--fg)]">
        {mail.text.split("\n\n").map((line) => {
          const at = line.indexOf(": ");
          return <p key={line} className="m-0">{at < 0 ? line : <><span>{line.slice(0, at)}</span>: <span>{line.slice(at + 2)}</span></>}</p>;
        })}
      </div>
    </div>
  );
}
