"use client";

import { useEffect } from "react";
import { watchFocusedFields } from "./field-in-view";

/** Mounted once in the root layout: keeps a focused text field visible in any dialog's scroller (field-in-view.ts). */
export function FieldInView() {
  useEffect(() => watchFocusedFields(), []);
  return null;
}
