"use client";
// The preview screens whose components take handlers or open over the page, which the server page cannot hand them. The
// handlers do nothing: `PreviewStage` stops the presses that would call them. The two dialogs keep their own
// presses, which save and send nothing, and open again once closed.
import { useState, type ReactNode } from "react";
import { momentsCopy } from "../../lib/copy/moments";
import { previewScreensCopy } from "../../lib/copy/preview-screens";
import type { InstallBrowser } from "../../lib/pwa/install-detect";
import { NoResults } from "../collection/no-results";
import { DiscoveryEmpty } from "../commanders/discovery-empty";
import { FilteredEmpty, FreeEmpty, OwnedSearchEmpty } from "../commanders/filtered-empty";
import { ByFriendEmpty } from "../decks/cart/cart-by-friend";
import { NewDeckButton } from "../decks/new-deck-button";
import { ShelfEmpty, UnfiledEmpty } from "../decks/shelf-empty";
import { CheckInForm } from "../feedback/check-in-form";
import { MomentBubble } from "../moments/moment-bubble";
import { IosInstallSheet } from "../pwa/ios-install-sheet";
import { SetIndexView } from "../sets/set-index-view";
import { ErrorNotice } from "../shell/error-notice";
import { FriendsView } from "../social/friends-view";
import { GhostButton } from "../ui/button";
import { useHydrated } from "../ui/hydrated-art";

const nothing = () => {};
const noSets = async () => [];
/** A digest marks a server error, which was reported where it happened: the notice then sends Sentry nothing. */
const SAMPLE_ERROR = Object.assign(new Error("preview"), { digest: "3141592653" });

export const HeldFolder = () => <ShelfEmpty name="Tokens and tribes" onAllDecks={nothing} />;
export const HeldUnfiled = () => <UnfiledEmpty decks={12} folders={3} onAllDecks={nothing} />;
export const HeldFilters = () => <FilteredEmpty nearest={{ name: "Krenko, Mob Boss", control: "Color", rows: 14, kind: "color" }} onDrop={nothing} onClearAll={nothing} />;
export const HeldSearch = () => <OwnedSearchEmpty query="krenko" total={212} onClearSearch={nothing} />;
export const HeldFree = () => <FreeEmpty onShowAll={nothing} />;
export const HeldDiscoverSearch = () => <DiscoveryEmpty query="krenko" total={340} onClearSearch={nothing} />;
export const HeldNoCards = () => <NoResults query="lightning" colors={["U"]} totalCount={1840} onClearAll={nothing} onKeepSearch={nothing} />;
export const HeldByFriend = ({ kind }: { kind: "none" | "noFriends" | "failed" }) => <ByFriendEmpty kind={kind} lines={23} onRetry={nothing} />;
export const HeldSets = () => <SetIndexView sets={[]} cardCount={0} onSearch={noSets} />;
export const HeldCrash = ({ boundary }: { boundary: "page" | "root" }) => <ErrorNotice boundary={boundary} error={SAMPLE_ERROR} retry={nothing} />;
export const HeldFriends = ({ nowMs }: { nowMs: number }) => (
  <FriendsView profile={{ publicId: "preview", displayName: "You", commander: null }} friends={[]} links={[]} accepted={null} origin={null} nowMs={nowMs} maxLinks={5} />
);

/** The one-time note on the Decks page's New deck, held up: its anchor is the button the page draws. */
export function HeldGuidedNote() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <div ref={(row) => setAnchor(row?.querySelector<HTMLElement>("a, button") ?? null)} className="mx-auto flex w-full max-w-[358px] pt-[40px] md:w-fit">
      <NewDeckButton />
      {anchor && <MomentBubble id="guided-note" anchor={anchor} copy={momentsCopy.guidedBuild} onDismiss={nothing} />}
    </div>
  );
}

function Dialog({ children }: { children: (close: () => void) => ReactNode }) {
  const [up, setUp] = useState(true);
  // Both dialogs are portalled into `document.body`, which the server's render does not have.
  const hydrated = useHydrated();
  return (
    <div className="flex flex-1 items-center justify-center p-[40px]">
      <GhostButton onClick={() => setUp(true)}>{previewScreensCopy.openAgain}</GhostButton>
      {hydrated && up && children(() => setUp(false))}
    </div>
  );
}

export const InstallPreview = ({ browser }: { browser: InstallBrowser }) => <Dialog>{(close) => <IosInstallSheet browser={browser} onClose={close} />}</Dialog>;
export const CheckInPreview = () => <Dialog>{(close) => <CheckInForm preview onClose={close} />}</Dialog>;
