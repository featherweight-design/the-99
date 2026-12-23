import { sql } from "drizzle-orm";
import { db } from "../../db";
import { cameByFriendLink } from "../social/came-by-link";

/** One row's figures. `visits` is a link's alone. */
export type SourceCounts = { signups: number; deck: number; back: number };
export type SourceLinkRow = SourceCounts & { slug: string; name: string; visits: number };
export type SourceOther = "friends" | "stores" | "none";
export type SourceLinksRead = { links: SourceLinkRow[]; others: Record<SourceOther, SourceCounts> };

/**
 * Came back: opened Home this many days or more after the first time. Home's visits are the check-in's (`check_in_state`), so
 * they start once the account has cards or a deck, and are counted only while `FEEDBACK_ENABLED` is on for it.
 */
export const BACK_DAYS = 7;

const ZERO: SourceCounts = { signups: 0, deck: 0, back: 0 };

/**
 * The Links section's read (open sign-up, board Links). SERVER-ONLY, one statement, counts alone. Every account made since links
 * shipped is in exactly one row: its link's; else a store's, when it spent a flyer claim; else a friend's, when an
 * invitation brought it or it asked through a friend link within a day of being made; else No link. Oldest link last.
 */
export async function readSourceLinks(): Promise<SourceLinksRead> {
  const { rows } = await db.execute<{ links: SourceLinkRow[]; others: (SourceCounts & { kind: SourceOther })[] }>(sql`with a as (
      select s.link_id,
        case
          when s.link_id is not null then 'link'
          when exists (select 1 from flyer_claims fc where fc.user_id = s.user_id and fc.state = 'spent') then 'stores'
          when exists (select 1 from invite_edges e where e.invitee_user_id = s.user_id)
            or ${cameByFriendLink(sql`s.user_id`, sql`s.created_at`)} then 'friends'
          else 'none'
        end as kind,
        exists (select 1 from decks d where d.user_id = s.user_id) as deck,
        exists (select 1 from check_in_state c where c.user_id = s.user_id
          and c.last_visit_day - c.first_seen_at::date >= ${BACK_DAYS}::int) as back
      from account_sources s
    ), n as (
      select a.link_id, a.kind, count(*)::int as signups, (count(*) filter (where a.deck))::int as deck, (count(*) filter (where a.back))::int as back
      from a group by a.link_id, a.kind
    )
    select
      coalesce((select json_agg(json_build_object('slug', l.slug, 'name', l.name, 'visits', l.visits,
        'signups', coalesce(n.signups, 0), 'deck', coalesce(n.deck, 0), 'back', coalesce(n.back, 0)
      ) order by l.created_at desc, l.slug) from source_links l left join n on n.link_id = l.id), '[]'::json) as links,
      coalesce((select json_agg(json_build_object('kind', n.kind, 'signups', n.signups, 'deck', n.deck, 'back', n.back))
        from n where n.link_id is null), '[]'::json) as others`);
  const [row] = rows;
  const others: SourceLinksRead["others"] = { friends: ZERO, stores: ZERO, none: ZERO };
  for (const { kind, ...counts } of row.others) others[kind] = counts;
  return { links: row.links, others };
}
