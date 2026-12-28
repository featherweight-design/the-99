import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { themesOnLanding } from "../../lib/theme/offered";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE } from "../../lib/theme/themes";
import { ThemeSwitch } from "./theme-switch";
import { themeNames } from "../../lib/copy/themes";

const THEMES = themesOnLanding(null);

afterEach(() => {
  delete document.documentElement.dataset.theme;
  document.cookie = `${THEME_COOKIE}=; path=/; max-age=0`;
});

describe("ThemeSwitch", () => {
  it("draws the ten everyday swatches, no set theme among them, and marks the theme the document wears, named", () => {
    document.documentElement.dataset.theme = "kamigawa";
    render(<ThemeSwitch />);
    expect(screen.getAllByRole("radio")).toHaveLength(10);
    expect(screen.queryByRole("radio", { name: new RegExp(`^${themeNames.nauctis.name}`) })).toBeNull();
    expect(screen.getByRole("radio", { checked: true })).toHaveAttribute("aria-label", "Neon Rain, Kamigawa: Neon Dynasty");
    expect(screen.getByRole("status")).toHaveTextContent(themeNames.kamigawa.name);
  });

  it("gives the tenth place to a set theme the visitor wears, and keeps it there while they try the rest", async () => {
    document.documentElement.dataset.theme = "nauctis";
    render(<ThemeSwitch />);
    const names = () => screen.getAllByRole("radio").map((r) => r.getAttribute("aria-label")!.split(",")[0]);
    expect(names()).toEqual([...THEMES.slice(0, 9).map((t) => t.name), themeNames.nauctis.name]);
    expect(screen.getByRole("radio", { checked: true })).toBe(screen.getAllByRole("radio")[9]);
    act(() => { fireEvent.click(screen.getAllByRole("radio")[0]); });
    await waitFor(() => expect(screen.getByRole("radio", { checked: true })).toBe(screen.getAllByRole("radio")[0]));
    expect(names()[9]).toBe(themeNames.nauctis.name);
  });

  it("a press re-themes the page and writes the shipped cookie, name, path and max age", async () => {
    const writes: string[] = [];
    const set = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!.set!;
    Object.defineProperty(document, "cookie", { configurable: true, get: () => "", set: (v: string) => { writes.push(v); set.call(document, v); } });
    try {
      render(<ThemeSwitch />);
      act(() => { fireEvent.click(screen.getByRole("radio", { name: /^Canopy/ })); });
      expect(document.documentElement.dataset.theme).toBe("ixalan");
      expect(writes.at(-1)).toContain(`${THEME_COOKIE}=ixalan; path=/; max-age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`);
      // The ring follows the document through a MutationObserver, which reports after the click's own turn.
      await waitFor(() => expect(screen.getByRole("radio", { checked: true })).toHaveAttribute("aria-label", expect.stringContaining("Canopy")));
    } finally {
      delete (document as unknown as { cookie?: string }).cookie;
    }
  });

  it("arrow keys move and choose, wrapping", () => {
    document.documentElement.dataset.theme = THEMES[THEMES.length - 1].key;
    render(<ThemeSwitch />);
    act(() => { fireEvent.keyDown(screen.getByRole("radio", { checked: true }), { key: "ArrowRight" }); });
    expect(document.documentElement.dataset.theme).toBe(THEMES[0].key);
  });

  it("Home and End go to the first and last theme", () => {
    document.documentElement.dataset.theme = THEMES[2].key;
    render(<ThemeSwitch />);
    act(() => { fireEvent.keyDown(screen.getByRole("radio", { checked: true }), { key: "End" }); });
    expect(document.documentElement.dataset.theme).toBe(THEMES[THEMES.length - 1].key);
    act(() => { fireEvent.keyDown(screen.getByRole("radio", { checked: true }), { key: "Home" }); });
    expect(document.documentElement.dataset.theme).toBe(THEMES[0].key);
  });

  it("hydrates with no ring and no name, so a server render never shows a wrong theme ringed", () => {
    document.documentElement.dataset.theme = "kamigawa";
    const html = renderToString(<ThemeSwitch />);
    expect(html).not.toContain('aria-checked="true"');
  });
});
