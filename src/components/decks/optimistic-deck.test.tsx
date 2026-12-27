// The reducer's duplicate-oracleId branch, which the builder-level test cannot
// reach: a suggestion row flips to "✓ In deck" after its first add, so the only
// way to add the same card twice before revalidation is from a second surface
// (search). The prediction has to match the server, which increments quantity
// for basics and no-ops for everything else.
import { act, render, screen } from "@testing-library/react";
import { startTransition } from "react";
import { describe, expect, it } from "vitest";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { useOptimisticDeckCards } from "./optimistic-deck";

const solRing: DeckDetailCard = {
  oracleId: "sol-ring", name: "Sol Ring", typeLine: "Artifact",
  cardTypeGroup: "Artifacts", role: "ramp", cmc: 1, owned: false, quantity: 1, auto: false,
  printedName: null, printedSetCode: null, printedCollectorNumber: null,
};
const forest: DeckDetailCard = {
  oracleId: "forest", name: "Forest", typeLine: "Basic Land — Forest",
  cardTypeGroup: "Lands", role: "land", cmc: 0, owned: true, quantity: 1, auto: false,
  printedName: null, printedSetCode: null, printedCollectorNumber: null,
};

type Edit = { add: DeckDetailCard } | { remove: string } | { keep: string } | { sweep: true };

function Harness({ server, edits }: { server: DeckDetailCard[]; edits: Edit[] }) {
  const {
    cards, addOptimisticCard, removeOptimisticCard, keepOptimisticCard, sweepOptimisticAuto,
  } = useOptimisticDeckCards(server);
  return (
    <button
      onClick={() => {
        // Dispatched inside a transition and never resolved, so the overrides
        // stay applied for the assertion.
        startTransition(async () => {
          for (const edit of edits) {
            if ("add" in edit) addOptimisticCard(edit.add);
            else if ("sweep" in edit) sweepOptimisticAuto();
            else if ("keep" in edit) keepOptimisticCard(edit.keep);
            else removeOptimisticCard(edit.remove);
          }
          await new Promise(() => {});
        });
      }}
    >
      {/* A trailing * marks a row the fill still owns, so the keep edit is visible. */}
      {cards.map((c) => `${c.name}:${c.quantity}${c.auto ? "*" : ""}${c.availability ? ` free ${c.availability.free}` : ""}`).join("|") || "empty"}
    </button>
  );
}

async function apply(server: DeckDetailCard[], edits: Edit[]) {
  render(<Harness server={server} edits={edits} />);
  const button = screen.getByRole("button");
  await act(async () => { button.click(); });
  return button.textContent;
}

describe("useOptimisticDeckCards", () => {
  it("appends a card the deck does not hold", async () => {
    expect(await apply([], [{ add: solRing }])).toBe("Sol Ring:1");
  });

  it("leaves a non-basic alone when it is already in the deck", async () => {
    expect(await apply([solRing], [{ add: solRing }])).toBe("Sol Ring:1");
  });

  it("increments a basic land, which may run copies", async () => {
    expect(await apply([forest], [{ add: forest }])).toBe("Forest:2");
  });

  // The server's add claims the stack (it clears `auto`), and the ledger header counts auto copies,
  // so the prediction has to drop the marker too or the header disagrees with the lines until the
  // revalidation lands.
  it("claims an auto stack the player adds a copy to", async () => {
    expect(await apply([{ ...forest, quantity: 30, auto: true }], [{ add: forest }])).toBe("Forest:31");
  });

  it("drops a removed card from the deck-wide list", async () => {
    expect(await apply([solRing, forest], [{ remove: "sol-ring" }])).toBe("Forest:1");
  });

  // "Clear auto" reads the optimistic list, so a keep that only landed on the
  // server would leave the card sweepable — and counted as the fill's — for the
  // whole revalidation window.
  it("clears the fill's claim on a kept card", async () => {
    expect(await apply([{ ...solRing, auto: true }], [{ keep: "sol-ring" }])).toBe("Sol Ring:1");
  });

  it("leaves the list alone when the kept card is not in it", async () => {
    expect(await apply([{ ...solRing, auto: true }], [{ keep: "ghost" }])).toBe("Sol Ring:1*");
  });

  // `clearAutoCards` deletes each auto row whole. A loop of removals would take
  // one copy off the fill's ~37 basics and leave the other 36 on screen for the
  // length of the revalidation.
  it("takes a swept stack out whole rather than decrementing it", async () => {
    const swept = await apply(
      [{ ...forest, auto: true, quantity: 37 }, solRing],
      [{ sweep: true }],
    );
    expect(swept).toBe("Sol Ring:1");
  });

  it("leaves a deck with nothing auto in it untouched", async () => {
    expect(await apply([solRing, forest], [{ sweep: true }])).toBe("Sol Ring:1|Forest:1");
  });

  // `removeCardFromDeck` decrements while more than one copy remains, so a
  // prediction that dropped the stack would read 90 cards until revalidation.
  // Shopping reads the missing copies off `free`, so a ✕ must move it with the count.
  it("moves a partly owned stack's free copies with its count", async () => {
    const nazgul = { ...solRing, oracleId: "nazgul", name: "Nazgûl", owned: true, quantity: 9, availability: { owned: 5, hard: 0, soft: 0, free: -4, claims: [] } };
    expect(await apply([nazgul], [{ remove: "nazgul" }])).toBe("Nazgûl:8 free -3");
  });

  it("decrements a stack rather than dropping it", async () => {
    expect(await apply([{ ...forest, quantity: 9 }], [{ remove: "forest" }])).toBe("Forest:8");
  });
});
