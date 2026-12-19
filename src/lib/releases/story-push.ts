// The story block's push line (Lore boost B5): whether this reader's Card of the week push is on and reaches a device.
// Read on every request, outside the page's cache (as the friends' spares): Settings' push writes clear no list tag.

import { eq } from "drizzle-orm";
import { db } from "../../db";
import { pushSubscriptions } from "../../db/schema";
import { effectiveKinds } from "../feed/prefs";
import { pushAvailable } from "../push/available";
import { readPushPrefs } from "../push/prefs";
import { captureServerError } from "../sentry/capture";

/**
 * True: the `lore` push is on and the reader has a device. False: off, or no device (the line offers Settings). Null:
 * push cannot work here at all, so the line names the next Monday and offers nothing. A failed read reads as false.
 */
export async function loadLorePush(userId: string, env: NodeJS.ProcessEnv): Promise<boolean | null> {
  if (!pushAvailable(env)) return null;
  try {
    const [prefs, devices] = await Promise.all([
      readPushPrefs(userId),
      db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).limit(1),
    ]);
    return devices.length > 0 && effectiveKinds(prefs).includes("lore");
  } catch (error) {
    captureServerError("release-story-push", error);
    return false;
  }
}
