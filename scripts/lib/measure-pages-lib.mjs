// The list and the pure halves of `scripts/measure-pages.mjs`.
import { median } from "./measure-decks-lib.mjs";

/** What the log calls it, and its address. The log is public, so a label is a route pattern or a number, never a name. */
export const PAGES = [
  ["Home", "/"],
  ["Decks", "/decks"],
  ["Decks: Stats", "/decks?view=stats"],
  ["Decks: Precons", "/decks/precons"],
  ["New deck", "/decks/new"],
  ["Import a deck", "/decks/import"],
  ["Shopping", "/decks/shopping"],
  ["Collection", "/collection"],
  ["Collection: Sets", "/collection/sets"],
  ["Collection: Wishlist", "/collection/wishlist"],
  ["Collection: History", "/collection/history"],
  ["Collection: Proxies", "/collection/proxies"],
  ["Update collection", "/collection/replace"],
  ["Commanders", "/commanders"],
  ["Commanders: Discover", "/commanders/discover"],
  ["Commanders: Help me choose", "/commanders/choose"],
  ["Commanders: Hidden", "/commanders/hidden"],
  ["Friends", "/friends"],
  ["Friends: Requests", "/friends/requests"],
  ["Play", "/play"],
  ["Credits", "/credits"],
  ["Settings", "/settings"],
  ["What's new", "/announcements"],
  ["About", "/about"],
  ["Rules: brackets and bans", "/rules?tab=changes"],
  ["Lore", "/lore"],
  ["Report a problem", "/report"],
  ["Public card page", "/card/sol-ring-6ad8011d3471"],
  ["Public commander page", "/commander/atraxa-praetors-voice-7e6b9b59cd68"],
];

/** Pages whose address only a list can give: the first `take` addresses on `from` matching `like`, sorted so a run opens what the last one did. */
export const LINKED = [
  { label: "Deck", from: "/decks", like: String.raw`^/decks/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`, take: 3 },
  { label: "Set", from: "/collection/sets", like: String.raw`^/collection/sets/[^/]+$`, take: 3 },
  { label: "Commander", from: "/commanders", like: String.raw`^/commanders/(?!discover$|choose$|hidden$)[^/]+$`, take: 3 },
  { label: "Precon", from: "/decks/precons", like: String.raw`^/decks/precons/[^/]+$`, take: 2 },
];

/** Presses on a link: where the reader is, and the link's address or the `LINKED` pattern it matches. */
export const PRESSES = [
  { label: "Home to Decks", from: "/", to: "/decks" },
  { label: "Home to Collection", from: "/", to: "/collection" },
  { label: "Home to Commanders", from: "/", to: "/commanders" },
  { label: "Home to Friends", from: "/", to: "/friends" },
  { label: "Decks to Home", from: "/decks", to: "/" },
  { label: "Decks to a deck", from: "/decks", linked: "Deck" },
  { label: "Collection to Sets", from: "/collection", to: "/collection/sets" },
  { label: "Collection to Wishlist", from: "/collection", to: "/collection/wishlist" },
  { label: "Sets to a set", from: "/collection/sets", linked: "Set" },
  { label: "Commanders to Discover", from: "/commanders", to: "/commanders/discover" },
  { label: "Commanders to a commander", from: "/commanders", linked: "Commander" },
];

/**
 * Runs in every page from its first moment. `window.__drawnAt` is the first frame where `<main>` holds words and no loading
 * screen. `window.__arm(path)` times one press instead: `at` its pointerdown, `lit` the first frame that answers it (the
 * pressed link pending or marked current, the overlay, or the new page), `drew` the first frame holding the new page.
 */
export function watch() {
  const drawn = () => {
    const main = document.querySelector("main");
    return main && !main.querySelector('[data-loading-screen], [role="status"][class*="min-h-[420px]"]')
      && !document.querySelector('[data-testid="pending-overlay"]:not([data-leaving])')
      && main.innerText.trim().length > 40;
  };
  const load = () => {
    if (drawn()) window.__drawnAt = performance.now();
    else requestAnimationFrame(load);
  };
  requestAnimationFrame(load);
  window.__arm = (path) => {
    const press = { at: null, lit: null, drew: null };
    window.__press = press;
    addEventListener("pointerdown", () => { press.at ??= performance.now(); }, { capture: true, once: true });
    const tick = () => {
      if (press.at !== null) {
        const there = location.pathname === path;
        // A tab lights at the press, before its page has loaded.
        const lit = [...document.querySelectorAll('a[aria-current="page"]')].some((a) => a.pathname === path);
        if (there || lit || document.querySelector('[data-pending], [data-testid="pending-overlay"]')) press.lit ??= performance.now();
        if (there && drawn()) {
          press.drew = performance.now();
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
}

const ms = (v) => (v == null ? "-" : String(Math.round(v)));

/** One row per entry, slowest first by its later loads: the first load of the run, the later ones' medians, and their worst. */
export function rows(entries, keys) {
  const later = (e, k) => e.loads.slice(1).map((l) => l[k]);
  const last = keys.at(-1);
  return [...entries]
    .sort((a, b) => (median(later(b, last)) ?? -1) - (median(later(a, last)) ?? -1))
    .map((e) => `| ${e.label} | ${ms(e.loads[0]?.[last])} | ${keys.map((k) => ms(median(later(e, k)))).join(" | ")} | ${e.loads.length > 1 ? ms(Math.max(...later(e, last))) : "-"} |`);
}

export function table(entries, keys, heads) {
  return [`| | First: ${heads.at(-1)} | ${heads.map((h) => `Later: ${h}`).join(" | ")} | Worst later |`, `|${"---|".repeat(keys.length + 3)}`, ...rows(entries, keys)].join("\n");
}
