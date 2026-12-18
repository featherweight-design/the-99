import * as React from "react";
import { createRoot } from "react-dom/client";
import { OgDeckImage } from "@/components/public/og-deck-image";
import { publicDeckCopy } from "@/lib/copy/public-deck";
const FIX: any = (window as any).FIX;
const d = { name: "Zimone's Prime Time", commanders: "Zimone, Infinite Analyst", count: 100, identity: "Simic", colorIdentity: ["G", "U"], artCropUri: "http://app.local/art/a-zimone.jpg" };
function Preview() {
  // A chat app's unfurl of the link: the image, then the title and description the page's metadata gives.
  return (
    <div style={{ padding: 40, background: "#0d0b09", minHeight: "100vh" }}>
      <div style={{ width: 480, borderRadius: 14, overflow: "hidden", background: "#26221d", fontFamily: "PlexSans, sans-serif" }}>
        <div style={{ width: 480, height: 252, overflow: "hidden" }}><div style={{ transform: "scale(0.4)", transformOrigin: "0 0" }}><OgDeckImage deck={d} /></div></div>
        <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={{ fontSize: 12, color: "#9a9088" }}>the99.app</span>
          <span style={{ fontSize: 15, fontWeight: 600, color: "#efe7dd" }}>{publicDeckCopy.linkPreview.title(d.name)}</span>
          <span style={{ fontSize: 13.5, color: "#c9bfb4" }}>{publicDeckCopy.linkPreview.description(d.commanders, d.count, d.identity)}</span>
        </div>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(FIX.full ? <OgDeckImage deck={d} /> : <Preview />);
