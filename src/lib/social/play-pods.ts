// The pods Who's playing offers as one-tap chips (game start handoff, PR 4: "Play as a pod"). A chip seats a pod's
// members at that pod's Rule 0 table, so it carries what a seat ask and a face need and nothing more: public ids, the
// branded names and the commander art a member's own grant allows (`listPods`, which joins the viewer's membership and
// friendships in its statements).
import { listPods } from "./access";
import { SEATS_MAX } from "./client-rules";
import type { ThirdPartyName } from "../person-name";

export type PlayPodMember = { publicId: string; displayName: ThirdPartyName; isYou: boolean; art: string | null };
export type PlayPod = { id: string; name: ThirdPartyName; members: PlayPodMember[] };

/**
 * The viewer's pods a table can be set for: two or more members, none past what `setTable` seats. Members in the
 * pod's own order (owner first, then the viewer, then by name).
 */
export async function playPods(viewerId: string): Promise<PlayPod[]> {
  const pods = await listPods(viewerId);
  return pods
    .filter((p) => p.members.length >= 2 && p.members.length <= SEATS_MAX)
    .map((p) => ({
      id: p.id,
      name: p.name,
      members: p.members.map((m) => ({ publicId: m.publicId, displayName: m.displayName, isYou: m.isYou, art: m.commander?.artCropUri ?? null })),
    }));
}
