import { render, screen } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { describe, expect, it, vi } from "vitest";
import { NavPill } from "./nav-pill";
import { TabBar } from "./nav";

let pathname = "/decks";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@clerk/nextjs", () => ({ useUser: () => ({ user: null }), useClerk: () => ({ signOut: vi.fn() }) }));

const pill = () => document.querySelector<HTMLElement>("[data-nav-pill]")!;

function Bar({ target }: { target: string | null }) {
  const ref = createRef<HTMLElement>();
  return (
    <nav ref={ref as RefObject<HTMLElement>}>
      <NavPill host={ref} target={target} radius="12px" />
      <span data-nav-slot="/decks">Decks</span>
      <span data-nav-slot="/friends">Friends</span>
    </nav>
  );
}

describe("NavPill (shell motion N1-N6)", () => {
  it("is drawn for the slot it names, and hidden for none (N5)", () => {
    const { rerender } = render(<Bar target="/decks" />);
    expect(pill().style.opacity).toBe("1");
    rerender(<Bar target={null} />);
    expect(pill().style.opacity).toBe("0");
  });

  it("first paint has no transition at all (N5: a page load places it)", () => {
    render(<Bar target="/decks" />);
    expect(pill().className).not.toContain("transition-");
  });

  it("slides on translate and size over --motion-quick when the target moves (N2)", () => {
    const { rerender } = render(<Bar target="/decks" />);
    rerender(<Bar target="/friends" />);
    expect(pill().className).toContain("transition-[translate,width,height,opacity]");
    expect(pill().className).toContain("duration-[var(--motion-quick)]");
    expect(pill().className).toContain("ease-[var(--motion-ease-out)]");
    expect(pill().className).toContain("motion-reduce:transition-none");
  });

  it("fades out in place over --motion-exit-quick with no slot, and fades in without sliding (N5)", () => {
    const { rerender } = render(<Bar target="/decks" />);
    rerender(<Bar target={null} />);
    expect(pill().className).toContain("duration-[var(--motion-exit-quick)]");
    expect(pill().className).not.toContain("translate");
    rerender(<Bar target="/friends" />);
    expect(pill().className).toContain("transition-[opacity]");
    expect(pill().className).not.toContain("translate");
  });

  it("is aria-hidden and takes no pointer", () => {
    render(<Bar target="/decks" />);
    expect(pill().getAttribute("aria-hidden")).toBe("true");
    expect(pill().className).toContain("pointer-events-none");
  });
});

describe("TabBar's pill", () => {
  it("unlocked: one pill, and the slot draws no wash of its own (N1)", () => {
    pathname = "/decks";
    render(<TabBar locked={false} />);
    expect(document.querySelectorAll("[data-nav-pill]")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Decks" }).className).not.toContain("accent)_16%");
  });

  it("locked: no pill; the open slot keeps its own wash (N6)", () => {
    pathname = "/";
    render(<TabBar locked />);
    expect(document.querySelector("[data-nav-pill]")).toBeNull();
    expect(screen.getByRole("link", { name: "Home" }).className).toContain("accent)_16%");
  });
});
