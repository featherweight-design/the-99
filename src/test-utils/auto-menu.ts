import { screen } from "@testing-library/react";
import { flushSync } from "react-dom";

/** The `12 auto ▾` trigger, whichever count it shows. */
export const autoTrigger = () => screen.getByRole("button", { name: /^\d+ auto$/ });

/** Opens the auto menu when it is closed and returns the row named `name`. The rows live inside the menu,
 *  so a test that presses one goes through the trigger first, as a reader does. Tests call this inside
 *  their own `act`, and React defers a nested `act`'s updates until the outer one exits, so the open is
 *  committed with `flushSync`: the rows are in the document by the time the query runs. */
export function autoRow(name: string | RegExp): HTMLElement {
  const trigger = autoTrigger();
  if (trigger.getAttribute("aria-expanded") !== "true") {
    flushSync(() => {
      trigger.click();
    });
  }
  return screen.getByRole("button", { name });
}
