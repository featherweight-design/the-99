"use client";

// The landed delete's toast on Groups (small items 9, item 7; `Groups-Delete` D7, D8): the shared toast, *Deleted
// {group}.* with a bare ✕ and no Undo, since the group's settings went with it. The name arrives as `?deleted=` (no
// admin toast survives a navigation otherwise); the parameter is stripped through `mirrorUrl` once the toast is up,
// so a reload or a Back never shows it twice.

import { useEffect, useRef, useState } from "react";
import { adminCopy } from "../../lib/copy/admin";
import { mirrorUrl } from "../../lib/url/mirror";
import { ToastFrame, useToastClock } from "../collection/edit-toast";

const copy = adminCopy.groups.delete;
export const DELETED_PARAM = "deleted";

/** `title` and `kind` default to the Groups toast; Admin › Lore passes its own for a deleted draft. */
export function DeletedGroupToast({ name, title = copy.toast, kind = "group-deleted" }: { name: string | null; title?: (name: string) => string; kind?: string }) {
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
