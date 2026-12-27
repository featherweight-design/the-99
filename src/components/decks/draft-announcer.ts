// §Surfaces 2 §Surfaces 3 — the one live region the draft surfaces speak
// through, hoisted out of React's tree and onto the document.
//
// Both of this page's writes end by removing the thing that made them: a pull
// refreshes its row out of existence, and a commit navigates away entirely. A
// region rendered inside either control would be unmounted — possibly before a
// screen reader had read the sentence it had just been handed — so the nearest
// host that outlives the write is the document itself.
//
// Created empty on mount and filled later, never created with its text already
// in it: a region that appears in the same paint as its message is not announced
// at all.

export const DRAFT_ANNOUNCER_ID = "draft-announcer";

/**
 * The hash a successful commit lands on the deck page with, and that page's cue
 * to put focus on the version line it just created.
 *
 * A commit navigates, and a navigation leaves focus on the document body: a
 * keyboard or screen-reader user who committed from the sheet would be dropped at
 * the top of a page with no indication which of its lines is the answer. The live
 * region above says the version was cut; this says where it is. The line takes
 * focus once and the hash is cleared on the way, so a reload or a back-forward
 * return does not re-fire a receipt for a commit minutes old.
 */
export const COMMIT_RECEIPT_HASH = "#committed";

/**
 * The same receipt for a discard made from the review page.
 *
 * A discard from that page navigates for the same reason a commit does — the
 * page exists to show changes and there are none left — so it strands focus in
 * the same place, and after the more destructive of the two acts. The version
 * line is again the answer: it names the list the deck is on now, which is
 * exactly what the draft stopped being.
 *
 * A separate hash rather than one shared "receipt" value so that a future
 * difference between the two landings does not need one taken apart first.
 */
export const DISCARD_RECEIPT_HASH = "#discarded";

export function draftAnnouncer(): HTMLElement {
  const existing = document.getElementById(DRAFT_ANNOUNCER_ID);
  if (existing) return existing;
  const region = document.createElement("div");
  region.id = DRAFT_ANNOUNCER_ID;
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  region.setAttribute("aria-atomic", "true");
  region.className = "sr-only";
  document.body.appendChild(region);
  return region;
}

/**
 * The deck's own name, where focus lands once the draft is gone.
 *
 * Everything the discard question draws — both answers, the surface holding them — is
 * removed by the revalidation that follows a discard, and a reader standing on a
 * removed button is dropped at the top of the document. The name is the one thing
 * certain to still be there. A deck discarded before its first commit has no version
 * line either, so the deck page lands here for `DISCARD_RECEIPT_HASH`.
 *
 * Reached through the DOM because it belongs to the spine, well above the
 * question, and both widths render one: the hidden heading cannot take focus, so
 * the visible one is picked where the browser can say which that is.
 */
export function focusDeckName(): void {
  const headings = Array.from(document.querySelectorAll<HTMLElement>("h1"));
  // Both widths render a name and one of them is `display: none`, so a browser
  // without `checkVisibility` is asked the question layout can answer instead:
  // a hidden ancestor leaves an element with no offset parent. Defaulting to
  // `true` there would pick whichever heading comes first in the document and
  // drop the reader on an invisible target.
  const name = headings.find((h) => (
    typeof h.checkVisibility === "function" ? h.checkVisibility() : h.offsetParent !== null
  )) ?? headings[0];
  if (!name) return;
  // The name is deliberately not a control — renaming is the pencil beside it —
  // so it is lent focusability for this one move rather than given a permanent
  // tab stop nobody asked for.
  if (!name.hasAttribute("tabindex")) name.setAttribute("tabindex", "-1");
  name.focus({ preventScroll: true });
}
