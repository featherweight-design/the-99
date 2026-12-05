import { act, screen } from "@testing-library/react";

/** The `12 auto ▾` trigger, whichever count it shows. */
export const autoTrigger = () => screen.getByRole("button", { name: /^\d+ auto$/ });

/** Opens the auto menu when it is closed and returns the row named `name`. The rows live inside the menu,
 *  so a test that presses one goes through the trigger first, as a reader does. */
export function autoRow(name: string | RegExp): HTMLElement {
  const trigger = autoTrigger();
  if (trigger.getAttribute("aria-expanded") !== "true") {
    act(() => {
      trigger.click();
    });
  }
  return screen.getByRole("button", { name });
}
