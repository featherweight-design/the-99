import { PublicNotFound } from "../../components/public/not-found";

/** `/lore` and every piece's 404: an unknown or not-yet-out address, and every address while `LORE_ENABLED` is off. */
export default function LoreNotFound() {
  return <PublicNotFound />;
}
