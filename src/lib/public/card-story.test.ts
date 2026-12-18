import { describe, expect, it, vi } from "vitest";

// A fake select chain: each awaited query answers with the next queued result. The filters are pinned below by their SQL.
const answers = vi.hoisted(() => ({ queue: [] as unknown[][], calls: 0 }));
vi.mock("../../db", () => {
  const chain = (): Record<string, unknown> => {
    const self: Record<string, unknown> = {};
    for (const k of ["select", "from", "innerJoin", "where", "orderBy"]) self[k] = () => self;
    self.limit = async () => { answers.calls += 1; return answers.queue.shift() ?? []; };
    return self;
  };
  return { db: { select: () => chain() } };
});

import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { cardPieceWhere, readCardStory, SET_STORY_ORDER, setStoryWhere, storyCodes } from "./card-story";

const render = (q: SQL | undefined) => new PgDialect().sqlToQuery(q!);

const NOW = new Date("2027-04-08T15:00:00Z");

describe("readCardStory", () => {
  it("reads nothing about the piece while LORE_ENABLED is off, and draws no box with no rows", async () => {
    answers.queue = [[{ parent: null }], []];
    answers.calls = 0;
    expect(await readCardStory({ oracleId: "o-1", setCode: "sos", loreOn: false, now: NOW })).toBeNull();
    expect(answers.calls).toBe(2);
  });

  it("names the piece's page and Monday, and the set's first matched story post", async () => {
    answers.queue = [
      [{ title: "Rootha is still chasing the moment", slug: "rootha", publishAt: new Date("2027-03-29T13:00:00Z") }],
      [{ parent: "sos" }],
      [{ title: "The Legends of Secrets of Strixhaven", url: "https://magic.wizards.com/x" }],
    ];
    expect(await readCardStory({ oracleId: "o-1", setCode: "soc", loreOn: true, now: NOW })).toEqual({
      lore: { title: "Rootha is still chasing the moment", href: "/lore/rootha", when: "Mar 29" },
      wizards: { title: "The Legends of Secrets of Strixhaven", href: "https://magic.wizards.com/x" },
    });
  });

  it("skips the set's story when the printing has no set to name", async () => {
    answers.queue = [[]];
    answers.calls = 0;
    expect(await readCardStory({ oracleId: "o-1", setCode: null, loreOn: true, now: NOW })).toBeNull();
    expect(answers.calls).toBe(1);
  });

  it("shows a piece only when it is out, for this card's oracle", () => {
    const { sql, params } = render(cardPieceWhere("o-1", NOW));
    expect(sql).toContain(`"lore_pieces"."state" = $1`);
    expect(sql).toContain(`"lore_pieces"."publish_at" <= $2`);
    expect(sql).toContain(`"printings"."oracle_id" = $3`);
    expect(params[0]).toBe("scheduled");
    expect(params[2]).toBe("o-1");
  });

  it("reads matched posts only, for the set and its parent, oldest first", () => {
    expect(storyCodes("soc", "sos")).toEqual(["soc", "sos"]);
    expect(storyCodes("sos", null)).toEqual(["sos"]);
    const { sql, params } = render(setStoryWhere(["soc", "sos"]));
    expect(sql).toContain(`"magic_story_posts"."match" = $1`);
    expect(sql).toContain(`"magic_story_posts"."set_code" in ($2, $3)`);
    expect(params).toEqual(["set", "soc", "sos"]);
    expect(render(SET_STORY_ORDER as unknown as SQL).sql).toContain(`"magic_story_posts"."published_at" asc`);
  });
});
