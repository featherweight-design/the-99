import { readFileSync } from "node:fs";
import { missingNamedFiles } from "../../../scripts/lib/named-files.mjs";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it } from "vitest";
import { Sheet } from "../../components/ui/sheet";
import { inertExemptProps, useInertWhileOpen, useKeepInert } from "./inert-page";

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

/** A shell the way the app draws it: a rail and a <main> beside each other under <body>. */
function shell() {
  document.body.innerHTML = `<nav id="rail"><button>rail</button></nav><main id="main"><section id="page"><button>page</button></section></main>`;
}
const el = (id: string) => document.getElementById(id)!;
const mountSheet = (open = true) =>
  render(
    <Sheet open={open} onDismiss={() => {}} ariaLabel="Filters" portal>
      <button type="button">inside</button>
    </Sheet>,
    { container: el("page") },
  );

afterEach(() => {
  document.body.innerHTML = "";
});

describe("a modal sheet holds the page behind it", () => {
  it("makes everything beside the sheet's path inert, never the path, and gives it back on close", () => {
    shell();
    const { rerender } = mountSheet();
    expect(el("rail")).toHaveAttribute("inert");
    expect(el("page")).toHaveAttribute("inert");
    expect(el("main")).not.toHaveAttribute("inert");
    expect(document.querySelector('[role="dialog"]')!.closest("[inert]")).toBeNull();
    // Its own scrim is a sibling of the panel and still takes the press that dismisses it.
    expect(document.querySelector('[role="presentation"]')!.closest("[inert]")).toBeNull();
    rerender(
      <Sheet open={false} onDismiss={() => {}} ariaLabel="Filters" portal>
        <button type="button">inside</button>
      </Sheet>,
    );
    expect(el("rail")).not.toHaveAttribute("inert");
    expect(el("page")).not.toHaveAttribute("inert");
  });

  it("covers a node that mounts after it opened, except a modal of its own and an exempt portal", async () => {
    shell();
    mountSheet();
    const toast = document.createElement("div");
    const later = document.createElement("div");
    later.innerHTML = `<div role="dialog" aria-modal="true"><button>card</button></div>`;
    const live = document.createElement("div");
    live.setAttribute("data-inert-exempt", "");
    const region = document.createElement("div");
    region.setAttribute("role", "status");
    const notice = document.createElement("div");
    notice.setAttribute("role", "status");
    notice.innerHTML = `<a href="/x">Open</a>`;
    document.body.append(toast, later, live, region, notice);
    await flush();
    // A live region with a control in it is page chrome, held like the rest.
    expect(notice).toHaveAttribute("inert");
    expect(toast).toHaveAttribute("inert");
    expect(later).not.toHaveAttribute("inert");
    expect(live).not.toHaveAttribute("inert");
    expect(region).not.toHaveAttribute("inert");
  });

  it("leaves what was already inert, and what is exempt, as it found them", () => {
    shell();
    const rail = el("rail");
    rail.setAttribute("inert", "");
    const live = document.createElement("div");
    live.setAttribute("data-inert-exempt", "");
    document.body.append(live);
    const { unmount } = mountSheet();
    expect(live).not.toHaveAttribute("inert");
    unmount();
    expect(rail).toHaveAttribute("inert");
  });

  it("a second sheet over the first holds the first too", () => {
    shell();
    mountSheet();
    const second = document.createElement("div");
    document.body.append(second);
    render(
      <Sheet open onDismiss={() => {}} ariaLabel="More" portal>
        <button type="button">more</button>
      </Sheet>,
      { container: second },
    );
    // The later sheet is on top and live; the first is held beneath it.
    expect(document.querySelector('[role="dialog"][aria-label="More"]')!.closest("[inert]")).toBeNull();
    expect(document.querySelector('[role="dialog"][aria-label="Filters"]')!.closest("[inert]")).not.toBeNull();
  });
});

describe("the portals documented as live under a sheet carry the exempt marker", () => {
  it("is a direct-child marker (the props spread it)", () => {
    expect(inertExemptProps).toEqual({ "data-inert-exempt": "" });
  });
  it("the help button carries it on the button itself (the lifted copy is a body child)", () => {
    expect(readFileSync("src/components/help/help-root.tsx", "utf8")).toMatch(/data-help-button=\{place\}[^\n]*\n[^\n]*\n\s*\{\.\.\.inertExemptProps\}/);
  });
  const PORTAL_FILES = [
    "src/components/shell/account-menu.tsx",
    "src/components/settings/push-how-sheet.tsx",
    "src/components/pwa/ios-install-sheet.tsx",
  ];
  it("names files that exist", () => {
    expect(missingNamedFiles("inert-page", "the help button and PORTAL_FILES", ["src/components/help/help-root.tsx", ...PORTAL_FILES])).toEqual([]);
  });
  it.each(PORTAL_FILES)("%s spreads inertExemptProps on the root of its createPortal", (file) => {
    expect(readFileSync(file, "utf8")).toMatch(/createPortal\(\s*<div \{\.\.\.inertExemptProps\} className="contents">/);
  });
});

describe("useInertWhileOpen: a modal that is not a Sheet", () => {
  function Dialog({ open }: { open: boolean }) {
    const ref = useInertWhileOpen(open);
    return (
      <div ref={ref}>
        <div id="scrim" />
        <div role="dialog" aria-modal="true"><button type="button">inside</button></div>
      </div>
    );
  }

  it("holds the page beside its wrapper, leaves the wrapper (scrim included) live, and gives it back when closed", () => {
    shell();
    const { rerender } = render(<Dialog open />, { container: el("page") });
    expect(el("rail")).toHaveAttribute("inert");
    expect(el("scrim").closest("[inert]")).toBeNull();
    expect(document.querySelector('[role="dialog"]')!.closest("[inert]")).toBeNull();
    rerender(<Dialog open={false} />);
    expect(el("rail")).not.toHaveAttribute("inert");
  });

  it("overlapping modals: the first to close does not give the page back under the second", () => {
    shell();
    // Two roots, not one container twice: a second render into the same container replaces the first.
    const slot = () => el("page").appendChild(document.createElement("div"));
    const first = render(<Dialog open />, { container: slot() });
    const second = render(<Dialog open />, { container: slot() });
    expect(el("rail")).toHaveAttribute("inert");
    first.unmount();
    expect(el("rail")).toHaveAttribute("inert");
    second.unmount();
    expect(el("rail")).not.toHaveAttribute("inert");
  });
});

describe("a modal keyed per item keeps the page held between items", () => {
  function Page({ children }: { children?: ReactNode }) {
    const ref = useInertWhileOpen(true, { paged: true });
    return <div ref={ref}><div role="dialog" aria-modal="true"><button id="inside" type="button">inside</button>{children}</div></div>;
  }
  /** A window opened inside the paged modal (the copy chooser): it holds the rest of that modal while it is up. */
  function Inner() {
    const ref = useInertWhileOpen(true);
    return <div ref={ref}><button type="button">pick</button></div>;
  }
  function Pager({ id, inner = false }: { id: string | null; inner?: boolean }) {
    useKeepInert(id !== null);
    return id === null ? null : <Page key={id}>{inner ? <Inner /> : null}</Page>;
  }
  /** Every change of `inert` on the rail, as the browser would restyle it. */
  const watchRail = () => {
    const seen = new MutationObserver(() => {});
    seen.observe(el("rail"), { attributes: true, attributeFilter: ["inert"] });
    return seen;
  };

  it("never hands the page back on a page, and does on the close", () => {
    shell();
    const { rerender } = render(<Pager id="a" />, { container: el("page") });
    expect(el("rail")).toHaveAttribute("inert");
    const seen = watchRail();
    rerender(<Pager id="b" />);
    rerender(<Pager id="c" />);
    expect(seen.takeRecords()).toHaveLength(0);
    expect(el("rail")).toHaveAttribute("inert");
    rerender(<Pager id={null} />);
    expect(el("rail")).not.toHaveAttribute("inert");
  });

  it("gives back an element the next modal does not hold", () => {
    shell();
    // The second modal is drawn inside the rail the first one held, so the rail is on its path and has to come back.
    function Mover({ inRail }: { inRail: boolean }) {
      useKeepInert(true);
      return inRail ? createPortal(<Page key="b" />, el("rail")) : <Page key="a" />;
    }
    const { rerender } = render(<Mover inRail={false} />, { container: el("page") });
    expect(el("rail")).toHaveAttribute("inert");
    rerender(<Mover inRail />);
    expect(el("rail")).not.toHaveAttribute("inert");
    expect(el("main")).toHaveAttribute("inert");
  });

  it("gives the open modal back at once when a window inside it closes", () => {
    shell();
    const { rerender } = render(<Pager id="a" inner />, { container: el("page") });
    expect(el("inside")).toHaveAttribute("inert");
    rerender(<Pager id="a" />);
    expect(el("inside")).not.toHaveAttribute("inert");
    expect(el("rail")).toHaveAttribute("inert");
  });

  it("a page unmounted whole gives everything back", () => {
    shell();
    const { unmount } = render(<Pager id="a" />, { container: el("page") });
    unmount();
    expect(el("rail")).not.toHaveAttribute("inert");
  });
});
