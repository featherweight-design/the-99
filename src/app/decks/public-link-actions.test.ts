// Share a link's action (public deck link L3, L5): shape checks before any write, the reader's switch on a select only
// (a deselect always lands), and each write outcome mapped to the menu's refusal.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ requireUserId: vi.fn(), revalidatePath: vi.fn(), requestFlags: vi.fn(), setDeckPublicToken: vi.fn() }));
vi.mock("../../lib/auth", () => ({ requireUserId: m.requireUserId }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: m.requestFlags }));
vi.mock("../../lib/decks/public-link", () => ({ setDeckPublicToken: m.setDeckPublicToken }));

import { setDeckPublicLinkAction } from "./public-link-actions";

const DECK = "11111111-1111-4111-8111-111111111111";
const T = "Ab3_-Zz09xYq";

beforeEach(() => {
  vi.clearAllMocks();
  m.requireUserId.mockResolvedValue("user_me");
  m.requestFlags.mockResolvedValue({ PUBLIC_DECK_LINKS_ENABLED: "true" });
  m.setDeckPublicToken.mockResolvedValue("ok");
});

describe("setDeckPublicLinkAction", () => {
  it("refuses a malformed deck id or token before any write", async () => {
    for (const [id, token] of [["nope", T], [DECK, "short"], [DECK, 12], [DECK, undefined], [DECK, "../../etc/pass"]] as const) {
      expect(await setDeckPublicLinkAction(id, token)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(m.setDeckPublicToken).not.toHaveBeenCalled();
  });

  it("selects, and revalidates both pages that draw the mark", async () => {
    expect(await setDeckPublicLinkAction(DECK, T)).toEqual({ ok: true });
    expect(m.setDeckPublicToken).toHaveBeenCalledWith("user_me", DECK, T);
    expect(m.revalidatePath).toHaveBeenCalledWith(`/decks/${DECK}`);
    expect(m.revalidatePath).toHaveBeenCalledWith("/decks");
  });

  it("refuses a select with the switch off, but a deselect still lands", async () => {
    m.requestFlags.mockResolvedValue({});
    expect(await setDeckPublicLinkAction(DECK, T)).toEqual({ ok: false, reason: "off" });
    expect(m.setDeckPublicToken).not.toHaveBeenCalled();
    expect(await setDeckPublicLinkAction(DECK, null)).toEqual({ ok: true });
    expect(m.setDeckPublicToken).toHaveBeenCalledWith("user_me", DECK, null);
  });

  it("maps missing to invalid and taken to taken, revalidating nothing", async () => {
    m.setDeckPublicToken.mockResolvedValue("missing");
    expect(await setDeckPublicLinkAction(DECK, T)).toEqual({ ok: false, reason: "invalid" });
    m.setDeckPublicToken.mockResolvedValue("taken");
    expect(await setDeckPublicLinkAction(DECK, T)).toEqual({ ok: false, reason: "taken" });
    expect(m.revalidatePath).not.toHaveBeenCalled();
  });
});
