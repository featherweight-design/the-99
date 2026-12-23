import { sql } from "drizzle-orm";

import { db } from "../../db";
import { guidedBuilds } from "../../db/schema";

/** Whether the reader has ever started a Guided build on a deck they still have, whatever became of it. Apart so a test can render its SQL. */
export function guidedTriedSql(userId: string) {
  return sql`select exists (select 1 from ${guidedBuilds} g where g.user_id = ${userId}) as tried`;
}

/** The New deck moment's condition (final refresh M1). A run's write moves the reader's stamp (`user_data_touch`), so a cached list can hold it. */
export async function guidedTried(userId: string): Promise<boolean> {
  const result = await db.execute<{ tried: boolean }>(guidedTriedSql(userId));
  return result.rows[0]?.tried === true;
}
