"use client";

import { useEffect } from "react";
import { markPostSeen } from "../../app/new/actions";
import { captureClientError } from "../../lib/sentry/capture-client";
import { closePost } from "./closed-posts";

/** On a post's page: having opened it answers Home's card, however the reader got here. A write that fails leaves the card up. */
export function PostSeen({ slug }: { slug: string }) {
  useEffect(() => {
    const undo = closePost(slug);
    void markPostSeen(slug).catch((error: unknown) => {
      undo();
      captureClientError("feature-post-seen", error);
    });
  }, [slug]);
  return null;
}
