"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "../../../lib/admin/access";
import { makeSourceLink, type MakeLinkResult } from "../../../lib/source-links/store";

/** Makes a source link (open sign-up, board Links). A refusal writes nothing. */
export async function makeLink(name: string, slug: string): Promise<MakeLinkResult> {
  await requireAdmin();
  const result = await makeSourceLink({ name, slug });
  if (result.ok) revalidatePath("/admin/invites");
  return result;
}
