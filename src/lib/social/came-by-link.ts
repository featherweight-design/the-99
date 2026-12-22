import { sql, type SQL } from "drizzle-orm";

/** Whether an account asked through a friend link within a day of being made: how a sign-up from one is told apart. A fragment for Admin's counts, naming nobody. */
export const cameByFriendLink = (userId: SQL, madeAt: SQL): SQL =>
  sql`exists (select 1 from friend_requests fr where fr.requester_user_id = ${userId} and fr.via = 'link' and fr.created_at < ${madeAt} + interval '1 day')`;
