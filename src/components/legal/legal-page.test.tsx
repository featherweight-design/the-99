// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { LegalPage } from "./legal-page";
import { aiUseDoc } from "../../lib/copy/legal/ai-use";
import { privacyDoc } from "../../lib/copy/legal/privacy";
import { termsDoc } from "../../lib/copy/legal/terms";
import { creditsPageCopy } from "../../lib/copy/credits-page";
import { legalCopy } from "../../lib/copy/legal/shared";

afterEach(cleanup);
const LEGAL_EMAIL = creditsPageCopy.supportEmail;

describe.each([["privacy", privacyDoc], ["terms", termsDoc], ["ai", aiUseDoc]] as const)("LegalPage · %s", (_name, doc) => {
  it("is one article with one h1 and the dated mono line, and brings no landmark of its own", () => {
    render(<LegalPage doc={doc} />);
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(doc.title);
    expect(screen.getByText(legalCopy.lastUpdated(doc.updated))).toBeTruthy();
    expect(document.querySelector("main")).toBeNull();
    expect(document.querySelector("footer[data-fan-content-notice]")).toBeNull();
  });

  it("lists every section in `On this page`, each anchor resolving to a heading of that section", () => {
    render(<LegalPage doc={doc} />);
    const nav = screen.getByRole("navigation", { name: legalCopy.onThisPage });
    const links = within(nav).getAllByRole("link");
    expect(links.map((a) => a.querySelector("[data-toc-title]")!.textContent)).toEqual(doc.sections.map((s) => s.title));
    for (const [i, a] of links.entries()) {
      const id = a.getAttribute("href")!.slice(1);
      expect(id).toBe(doc.sections[i].id);
      const target = document.getElementById(id)!;
      expect(target.tagName).toBe("H2");
      expect(target.textContent).toBe(doc.sections[i].title);
    }
    expect(new Set(doc.sections.map((s) => s.id)).size).toBe(doc.sections.length);
  });

  it("draws the support address as one mailto link wherever the text names it", () => {
    render(<LegalPage doc={doc} />);
    const mails = screen.getAllByRole("link", { name: LEGAL_EMAIL });
    expect(mails.length).toBeGreaterThan(0);
    for (const a of mails) expect(a.getAttribute("href")).toBe(`mailto:${LEGAL_EMAIL}`);
    expect(document.body.textContent).not.toContain("{email}");
  });

  it("is never fixed or sticky except the contents column from md", () => {
    render(<LegalPage doc={doc} />);
    const bad = [...document.querySelectorAll("*")].filter((e) => /(^|\s)(fixed|absolute)(\s|$)/.test(e.getAttribute("class") ?? "") && e.tagName !== "SPAN");
    expect(bad).toEqual([]);
  });
});

describe("/ai", () => {
  it("draws the icon it explains as a picture, not a control", () => {
    render(<LegalPage doc={aiUseDoc} />);
    expect(screen.getByRole("img", { name: legalCopy.aiMark })).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.body.textContent).not.toMatch(/\{\w+\}/);
  });

  it("leads with where AI is not used, each item in the box", () => {
    render(<LegalPage doc={aiUseDoc} />);
    expect(aiUseDoc.sections[0].id).toBe("never");
    const box = document.querySelector<HTMLElement>("[data-legal-stand]")!;
    const block = aiUseDoc.sections[0].blocks[0];
    if (block.kind !== "stand") throw new Error("the first section has lost its box");
    expect(within(box).getByText(block.line)).toBeTruthy();
    expect(within(box).getAllByRole("listitem").map((li) => li.textContent)).toEqual(block.items.map((item) => `${item.lead}${item.text}`));
  });
});

describe("LegalToc: the section in view", () => {
  it("marks the last heading whose top has passed the reading line, and follows a scroll", () => {
    const tops = new Map<string, number>();
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = function () {
      return { top: tops.get(this.id) ?? 5000 } as DOMRect;
    };
    try {
      render(<LegalPage doc={termsDoc} />);
      const current = () => screen.getByRole("navigation", { name: legalCopy.onThisPage }).querySelector("[aria-current]")!.getAttribute("href");
      expect(current()).toBe(`#${termsDoc.sections[0].id}`);
      tops.set(termsDoc.sections[0].id, -400);
      tops.set(termsDoc.sections[1].id, 120);
      act(() => { window.dispatchEvent(new Event("scroll")); });
      expect(current()).toBe(`#${termsDoc.sections[1].id}`);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
    }
  });

  it("marks the last section at the foot of the page, where it cannot reach the line", () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    HTMLElement.prototype.getBoundingClientRect = () => ({ top: 5000 }) as DOMRect;
    const scrollHeight = Object.getOwnPropertyDescriptor(Element.prototype, "scrollHeight");
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 3000 });
    Object.defineProperty(window, "scrollY", { configurable: true, value: 2200 });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 });
    try {
      render(<LegalPage doc={termsDoc} />);
      act(() => { window.dispatchEvent(new Event("scroll")); });
      const last = termsDoc.sections[termsDoc.sections.length - 1].id;
      expect(screen.getByRole("navigation", { name: legalCopy.onThisPage }).querySelector("[aria-current]")!.getAttribute("href")).toBe(`#${last}`);
    } finally {
      HTMLElement.prototype.getBoundingClientRect = original;
      if (scrollHeight) Object.defineProperty(Element.prototype, "scrollHeight", scrollHeight);
      Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    }
  });
});
