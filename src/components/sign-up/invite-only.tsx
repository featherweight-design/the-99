import { SignInButton } from "@clerk/nextjs";
import { inviteOnlyCopy as copy } from "../../lib/copy/join";
import { INVITE_MAIN, NewcomerColumn } from "../join/newcomer-column";
import { LaunchListProvider, LaunchPanel, type LaunchAction } from "../landing/launch-panel";
import { LegalLinks } from "../legal/legal-links";
import { InviteFan } from "../social/friend-card";
import { PRIMARY_BUTTON } from "../social/friend-landing-buttons";

/** `/sign-up` with no invitation while the app is invite-only (R1). `launchAction` is null while there is no launch list. */
export function InviteOnly({ launchAction }: { launchAction: LaunchAction | null }) {
  return (
    <main className={`${INVITE_MAIN} md:max-lg:gap-[32px]`}>
      <InviteFan word={copy.backWord} />
      <NewcomerColumn
        variant="invite"
        kicker={copy.kicker}
        title={copy.title}
        body={copy.body}
        actions={
          <div className="mt-[22px] flex w-full flex-col md:mt-[20px] md:items-start">
            <SignInButton mode="redirect">
              <button type="button" className={PRIMARY_BUTTON}>{copy.signIn}</button>
            </SignInButton>
            {launchAction ? (
              <LaunchListProvider action={launchAction}>
                <LaunchPanel invitationLine={false} column />
              </LaunchListProvider>
            ) : null}
            <LegalLinks className="mt-[18px]" />
          </div>
        }
        fine={copy.fine}
      />
    </main>
  );
}
