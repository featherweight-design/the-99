"use client";

// The landed delete's toast on Groups (small items 9, item 7; `Groups-Delete` D7, D8): the shared toast, *Deleted
// {group}.* with a bare ✕ and no Undo, since the group's settings went with it. The name arrives as `?deleted=` (no
// admin toast survives a navigation otherwise); the parameter is stripped through `mirrorUrl` once the toast is up,
// so a reload or a Back never shows it twice.

import { useEffect, useRef, useState } from "react";
import { adminCopy } from "../../lib/copy/admin";
import { loreAdminCopy } from "../../lib/copy/admin-lore";
import { mirrorUrl } from "../../lib/url/mirror";
import { ToastFrame, useToastClock } from "../collection/edit-toast";

const copy = adminCopy.groups.delete;
export const DELETED_PARAM = "deleted";

// Which list's toast this is. A name, not the title function itself: the pages that mount this are Server
// Components, and a function can't cross into a Client Component as a prop (Admin › Lore crashed on it).
const VARIANTS = {
  group: { title: copy.toast, kind: "group-deleted" },
  lore: { title: loreAdminCopy.deleted, kind: "lore-deleted" },
} satisfies Record<string, { title: (name: string) => string; kind: string }>;

/** Groups by default; Admin › Lore passes `variant="lore"` for a deleted draft. */
export function DeletedGroupToast({ name, variant = "group" }: { name: string | null; variant?: keyof typeof VARIANTS }) {
  const { title, kind } = VARIANTS[variant];
  const [shown, setShown] = useState(name);
  // A later delete on a Groups page that stayed mounted brings a new name: show that one (React's
  // adjust-state-while-rendering pattern, no effect round trip).
  const [prev, setPrev] = useState(name);
  if (name !== prev) {
    setPrev(name);
    if (name !== null) setShown(name);
  }
  useEffect(() => {
    if (name === null) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(DELETED_PARAM)) return;
    url.searchParams.delete(DELETED_PARAM);
    mirrorUrl(url);
  }, [name]);
  if (shown === null) return null;
  return <Toast key={shown} name={shown} title={title} kind={kind} onDone={() => setShown(null)} />;
}

function Toast({ name, title, kind, onDone }: { name: string; title: (name: string) => string; kind: string; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState(false);
  const [focus, setFocus] = useState(false);
  useToastClock(ref, !hover && !focus, onDone);
  return (
    <ToastFrame
      onDismiss={onDone}
      frameRef={ref}
      role="status"
      placement="center"
      kind={kind}
      onHold={(k, on) => (k === "hover" ? setHover : setFocus)(on)}
      title={title(name)}
    />
  );
}
