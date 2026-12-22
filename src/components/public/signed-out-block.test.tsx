import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { landingCopy } from "../../lib/copy/landing";
import { openSignUpCopy } from "../../lib/copy/open-sign-up";
import { publicPagesCopy } from "../../lib/copy/public-pages";
import type { LaunchAction } from "../landing/launch-panel";
import { JOIN_ANCHOR } from "./links";
import { PublicShell } from "./page-shell";
import { SignedOutBlock } from "./signed-out-block";

const c = publicPagesCopy.signedOut;
const launch = landingCopy.launch;
const action = vi.fn<LaunchAction>();
const block = () => within(screen.getByRole("region", { name: c.regionLabel }));

beforeEach(() => {
  action.mockReset();
  action.mockResolvedValue({ ok: true });
});

describe("the signed-out block once anyone can make an account (J4)", () => {
  it.each([["with", action], ["without", null]])("leads to sign-up %s a launch list, and says nothing of an invitation", (_, launchAction) => {
    render(<SignedOutBlock launchAction={launchAction} open={{ welcome: 15 }} />);
    expect(block().getByRole("link", { name: openSignUpCopy.panel.press }).getAttribute("href")).toBe("/sign-up");
    expect(block().getByText(openSignUpCopy.panel.fine)).toBeTruthy();
    expect(block().queryByLabelText(launch.emailLabel)).toBeNull();
    expect(block().queryByText(new RegExp(c.inviteOnly))).toBeNull();
    expect(block().queryByText(c.fine)).toBeNull();
  });
});

describe("the signed-out block with a launch list", () => {
  it("offers the email form, then See how it works and Sign in as plain links", () => {
    render(<SignedOutBlock launchAction={action} />);
    expect(block().getByText(c.untilLaunch)).toBeTruthy();
    expect(block().getByLabelText(launch.emailLabel)).toBeTruthy();
    expect(block().getByRole("button", { name: launch.press })).toBeTruthy();
    // A native submit before hydration must not carry the address into the URL.
    expect(block().getByLabelText(launch.emailLabel).hasAttribute("name")).toBe(false);
    expect(block().getByRole("link", { name: new RegExp(c.tour) }).getAttribute("href")).toBe("/");
    expect(block().getByRole("link", { name: c.signIn }).getAttribute("href")).toBe("/sign-in");
    expect(block().queryByText(new RegExp(c.inviteOnly))).toBeNull();
  });

  it("saves the address through the action it was handed, and answers in the form's place with both links kept", async () => {
    render(<SignedOutBlock launchAction={action} />);
    fireEvent.change(block().getByLabelText(launch.emailLabel), { target: { value: "sam@example.com" } });
    fireEvent.click(block().getByRole("button", { name: launch.press }));
    expect(await screen.findByText(launch.sentTitle)).toBeTruthy();
    expect(action).toHaveBeenCalledWith("sam@example.com");
    expect(block().queryByRole("button", { name: launch.press })).toBeNull();
    expect(block().queryByText(c.untilLaunch)).toBeNull();
    expect(block().getAllByRole("link")).toHaveLength(2);
  });

  it("keeps the words typed and says why under the field when the list refuses", async () => {
    action.mockResolvedValue({ ok: false, reason: "throttled" });
    render(<SignedOutBlock launchAction={action} />);
    const field = block().getByLabelText(launch.emailLabel);
    fireEvent.change(field, { target: { value: "sam@example.com" } });
    fireEvent.click(block().getByRole("button", { name: launch.press }));
    const line = await block().findByRole("alert");
    expect(field.getAttribute("aria-describedby")).toBe(line.closest("[id]")!.id);
    expect((field as HTMLInputElement).value).toBe("sam@example.com");
  });
});

describe("the signed-out block with no launch list", () => {
  it("says the way in is a friend, with Sign in alone: no field and no link to a landing that is not served", () => {
    render(<SignedOutBlock launchAction={null} />);
    expect(block().getByText(new RegExp(c.inviteOnly))).toBeTruthy();
    expect(block().queryByRole("textbox")).toBeNull();
    expect(block().queryByRole("button")).toBeNull();
    expect(block().getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/sign-in"]);
  });
});

describe("Join in the public top bar", () => {
  it("jumps to the block on the same page", () => {
    const { container } = render(<PublicShell testId="public-page" left={null} right={null} launchAction={null} />);
    expect(screen.getByTestId("public-join").getAttribute("href")).toBe(`#${JOIN_ANCHOR}`);
    expect(container.querySelector(`#${JOIN_ANCHOR}`)).toBe(screen.getByTestId("public-signed-out"));
  });
});
