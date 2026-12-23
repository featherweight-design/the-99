import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { friendLinkCopy } from "../../lib/copy/friend-links";
import { named } from "../../lib/person-name/mint";

vi.mock("@clerk/nextjs", () => ({ SignInButton: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../app/friend/[token]/actions", () => ({ joinFromLinkAction: vi.fn(), sendLinkRequestAction: vi.fn(), withdrawLinkRequestAction: vi.fn() }));
vi.mock("../ui/hydrated-art", () => ({ FadingImg: () => null, useHydrated: () => true }));

import { LinkLandingSignedOut } from "./link-landing";

const c = friendLinkCopy.landing;
const owner = { publicId: "pub-ren", displayName: named("Ren"), commander: null };

describe("a friend link, signed out, once anyone can make an account", () => {
  it.each([false, true])("Join leads to sign-up and back to this link, whatever invites its owner has (out: %s)", (outOfInvites) => {
    render(<LinkLandingSignedOut token="tok" owner={owner} outOfInvites={outOfInvites} open />);
    expect(screen.getByRole("link", { name: c.join }).getAttribute("href")).toBe("/sign-up?redirect_url=%2Ffriend%2Ftok");
    expect(screen.getByText(c.joinFineOpen)).toBeTruthy();
    expect(screen.queryByText(/invites/)).toBeNull();
  });
});
