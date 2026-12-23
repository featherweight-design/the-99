import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ userId: null as string | null, landing: "true" as string | undefined, open: undefined as string | undefined }));
class Redirect extends Error {
  constructor(readonly to: string, readonly permanent = false) {
    super(`${permanent ? "308" : "307"} ${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Redirect(to); },
  permanentRedirect: (to: string) => { throw new Redirect(to, true); },
}));
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: m.userId }) }));
vi.mock("@clerk/nextjs", () => ({ SignInButton: () => null }));
vi.mock("../../components/sign-up/sign-up-flow", () => ({ SignUpFlow: () => null }));
vi.mock("../../components/sign-up/open-sign-up-flow", () => ({ OpenSignUpFlow: () => null }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "the-99.dev" }) }));
// The switch is decided with no account, from the app-wide answer (`resolveFlags(null)`).
vi.mock("../../lib/flags/snapshot", () => ({ resolveFlags: async () => ({ PUBLIC_LANDING_ENABLED: m.landing, OPEN_SIGN_UP_ENABLED: m.open }) }));

import { OpenSignUpFlow } from "../../components/sign-up/open-sign-up-flow";
import { InviteOnly } from "../../components/sign-up/invite-only";
import { SignUpFlow } from "../../components/sign-up/sign-up-flow";
import { FLYER_MAIN, INVITE_MAIN } from "../../components/join/newcomer-column";
import { LaunchListProvider } from "../../components/landing/launch-panel";
import SignUpPage, { generateMetadata } from "./page";

type Props = { ticket: string | null; googleMissing: boolean };
type Query = Record<string, string | string[]>;
type Page = ReactElement<{ className: string; children: ReactElement<Props> }>;
const visit = async (query: Query = {}) => (await SignUpPage({ searchParams: Promise.resolve(query) })) as Page;
const props = async (query: Query) => (await visit(query)).props.children.props;
const robots = async (query: Query) => (await generateMetadata({ searchParams: Promise.resolve(query) })).robots;

/** The invite-only page as `InviteOnly` draws it, from the props the page hands it. */
const inviteOnly = async (query: Query = {}) => {
  const page = await visit(query);
  expect(page.type).toBe(InviteOnly);
  return InviteOnly(page.props as unknown as Parameters<typeof InviteOnly>[0]) as Page;
};

/** The launch panels in the no-invitation page's actions column. */
const launchPanels = (page: Page) => {
  const column = (page.props.children as unknown as ReactElement[]).find((c) => c && typeof c === "object" && "actions" in (c.props as object));
  const actions = (column!.props as { actions: ReactElement<{ children: unknown[] }> }).actions;
  return actions.props.children.filter((c) => (c as ReactElement | null)?.type === LaunchListProvider);
};

beforeEach(() => {
  m.userId = null;
  m.landing = "true";
  m.open = undefined;
});

describe("/sign-up", () => {
  it("sends a reader already signed in Home, with a ticket or without", async () => {
    m.userId = "user_1";
    await expect(visit({ __clerk_ticket: "tkt_1" })).rejects.toThrow(new Redirect("/"));
    await expect(visit({ google: "missing" })).rejects.toThrow(new Redirect("/"));
    await expect(visit()).rejects.toThrow(new Redirect("/"));
  });

  it("draws the sign-up with Clerk's own __clerk_ticket, the name its accept link hands back, or the link's ticket", async () => {
    const page = await visit({ __clerk_ticket: "tkt_1" });
    expect(page.props.className).toBe(FLYER_MAIN);
    expect(page.props.children.type).toBe(SignUpFlow);
    expect(page.props.children.props).toEqual({ ticket: "tkt_1", googleMissing: false, open: false });
    expect(page.props.children.key).toBe("tkt_1");
    expect((await props({ ticket: "tkt_2" })).ticket).toBe("tkt_2");
    expect((await props({ ticket: " tkt_3 " })).ticket).toBe("tkt_3");
  });

  it("?google=missing draws Q6 with no ticket, whatever else the address carries", async () => {
    const page = await visit({ google: "missing" });
    expect(page.props.children.type).toBe(SignUpFlow);
    expect(page.props.children.key).toBe("google");
    expect(page.props.children.props).toEqual({ ticket: null, googleMissing: true, open: false });
    expect(await props({ google: "missing", ticket: "tkt_1" })).toEqual({ ticket: null, googleMissing: true, open: false });
  });

  // A render, never a redirect: a redirect to /sign-up from here would send the reader to itself.
  it.each<Query>([{}, { ticket: "" }, { __clerk_ticket: "  " }, { ticket: ["a", "b"] }, { google: "other" }])(
    "with no ticket (%j) is the invite-only page (R1), drawn here",
    async (query) => {
      const page = await inviteOnly(query);
      expect(page.type).toBe("main");
      expect(page.props.className).toBe(INVITE_MAIN);
    },
  );

  it("with no ticket, draws the landing's launch panel while the public landing is on, and none while it is off", async () => {
    const on = launchPanels(await inviteOnly()) as ReactElement<{ children: ReactElement<{ invitationLine?: boolean }> }>[];
    expect(on).toHaveLength(1);
    const [provider] = on;
    // The page's own fine print already says what to do with an invitation, so the panel drops its own.
    expect(provider.props.children.props.invitationLine).toBe(false);
    m.landing = undefined;
    expect(launchPanels(await inviteOnly())).toHaveLength(0);
  });

  it("keeps the sign-up out of search, and leaves R1 its own metadata", async () => {
    expect(await robots({ __clerk_ticket: "tkt_1" })).toEqual({ index: false, follow: false });
    expect(await robots({ google: "missing" })).toEqual({ index: false, follow: false });
    expect(await robots({ google: "failed" })).toEqual({ index: false, follow: false });
    expect(await robots({ redirect_url: "/decks" })).toEqual({ index: false, follow: false });
    expect(await robots({})).toBeUndefined();
    expect(await robots({ ticket: "" })).toBeUndefined();
  });
});

describe("/sign-up with open sign-up on", () => {
  beforeEach(() => {
    m.open = "true";
  });

  it("draws the open sign-up for an address with no ticket, landing only on this site", async () => {
    const page = await visit();
    expect(page.props.children.type).toBe(OpenSignUpFlow);
    expect(page.props.children.props).toEqual({ landing: "/", google: null });
    expect(await props({ redirect_url: "/friend/abc" })).toEqual({ landing: "/friend/abc", google: null });
    expect(await props({ redirect_url: "https://evil.example/x" })).toEqual({ landing: "/", google: null });
  });

  it("takes Google's ways back itself", async () => {
    expect(await props({ google: "missing" })).toEqual({ landing: "/", google: "missing" });
    expect(await props({ google: "failed" })).toEqual({ landing: "/", google: "failed" });
  });

  it("still takes an invitation's ticket, and a dead one leads to the open sign-up", async () => {
    const page = await visit({ __clerk_ticket: "tkt_1" });
    expect(page.props.children.type).toBe(SignUpFlow);
    expect(page.props.children.props).toEqual({ ticket: "tkt_1", googleMissing: false, open: true });
  });

  it("sends a reader already signed in where the address was headed", async () => {
    m.userId = "user_1";
    await expect(visit({ redirect_url: "/friend/abc" })).rejects.toThrow(new Redirect("/friend/abc"));
  });
});
