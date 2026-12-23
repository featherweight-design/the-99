"use client";
// Holds a real screen still for the admin's preview (`/preview/screens`): presses, submits, drops and keys are stopped before
// the screen's own handlers see them, so nothing it draws can write, send or leave. Not `inert`: the copy editor skips inert
// text, and its own press listener sits on `window`, ahead of these.
import type { ReactNode, SyntheticEvent } from "react";

const stop = (e: SyntheticEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

export function PreviewStage({ children }: { children: ReactNode }) {
  return (
    <div
      data-preview-stage=""
      className="flex min-w-0 flex-1 flex-col"
      onClickCapture={stop}
      onSubmitCapture={stop}
      onDropCapture={stop}
      onChangeCapture={stop}
      onKeyDownCapture={(e) => {
        // Tab still moves through the screen, so its focus rings can be seen.
        if (e.key !== "Tab") stop(e);
      }}
    >
      {children}
    </div>
  );
}
