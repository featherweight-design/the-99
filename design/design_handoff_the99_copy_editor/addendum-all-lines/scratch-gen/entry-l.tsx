import * as React from "react";
import { createRoot } from "react-dom/client";
import { CopyEditorProvider, CopyEditorDoor } from "@/components/copy-editor/provider";
import { PrivacyOrPage } from "./stubs/page-l";
createRoot(document.getElementById("root")!).render(<CopyEditorProvider>
  <header data-shell-nav className="sticky top-0 z-40 flex h-[56px] items-center justify-end bg-[color:var(--surface)] px-4 md:hidden"><CopyEditorDoor /></header>
  <PrivacyOrPage />
</CopyEditorProvider>);
