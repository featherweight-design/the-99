// The public deck read's one lookup, rendered against the real query builder: the token alone finds the deck.
import { expect, it } from "vitest";
import { tokenDeckQuery } from "./public-deck";

it("tokenDeckQuery finds the deck by its token alone", () => {
  const q = tokenDeckQuery("Ab3_-Zz09xYq").toSQL();
  expect(q.sql).toBe('select "id", "user_id" from "decks" where "decks"."public_token" = $1');
  expect(q.params).toEqual(["Ab3_-Zz09xYq"]);
});
