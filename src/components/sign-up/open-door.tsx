// A door that no longer opens (a dead invitation), once anyone can make an account: making one is the way on, and Sign in is
// there for a reader who already did.

import Link from "next/link";
import { joinCopy } from "../../lib/copy/join";
import { openSignUpCopy as copy } from "../../lib/copy/open-sign-up";
import { FORM, NewcomerColumn } from "../join/newcomer-column";
import { press, quietPress } from "../join/join-parts";
import { PendingReporter } from "../shell/pending-reporter";
import { FriendCard } from "../social/friend-card";
import { SignUpLink } from "./sign-up-link";

export function OpenDoor({ title, body }: { title: string; body: string }) {
  return (
    <>
      <FriendCard face={null} up={false} compact word={joinCopy.cardType} />
      <NewcomerColumn
        variant="join"
        title={title}
        body={body}
        balance
        actions={
          <div className={FORM}>
            <SignUpLink className={press()}>{copy.make}</SignUpLink>
            <Link href="/sign-in" className={quietPress()}>{copy.signIn}<PendingReporter href="/sign-in" /></Link>
          </div>
        }
      />
    </>
  );
}
