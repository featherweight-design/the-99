import { PublicNotFound } from "../../../components/public/not-found";

/**
 * The public deck page's 404 (public deck link L5): a token no deck holds, a link its owner ended and the owner's switch
 * off all draw the public not-found, the same as a typo, never the app's, which offers `View decks` behind sign-in.
 */
export default function PublicDeckNotFound() {
  return <PublicNotFound />;
}
