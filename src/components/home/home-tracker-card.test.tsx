// Home's life tracker card (entry addendum C2 to C4): live while this device holds an unfinished game, idle otherwise,
// hidden under an open Rule 0 table, and drawing nothing until the device read lands.
import { renderToString } from "react-dom/server";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Game } from "../../lib/tracker/engine";
import type { PlaySeat } from "../../lib/tracker/seat";
import { saveGame, playTableId } from "../../lib/tracker/storage";
import { trackerCopy } from "../../lib/copy/tracker";
import { HomeTrackerCard } from "./home-tracker-card";

const marker = "abc123";
const seats: PlaySeat[] = [0, 1].map((seat) => ({ seat, you: seat === 0, name: `P${seat}`, art: null, partnerArt: null, commander: "", partner: null, deck: null }));
const held = (over: boolean): Game => ({
  config: { tableId: playTableId(marker), startingLife: 40, seats: [{ seat: 0, commanders: 1 }, { seat: 1, commanders: 1 }], first: 0, layout: "phone-2", startedAt: Date.now() - 48 * 60_000, snapshot: { players: seats, roster: "" } },
  log: over ? [{ t: "life", seat: 1, delta: -40 }] : [{ t: "life", seat: 1, delta: -1 }],
});
const mount = (show: "live" | "idle", hideIdle = false) => act(async () => void render(<HomeTrackerCard marker={marker} show={show} hideIdle={hideIdle} />));

describe("HomeTrackerCard", () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it("draws the idle card, linking Start to /play?from=home, when no game is held", async () => {
    await mount("idle");
    expect(screen.getByTestId("home-tracker-idle")).toBeTruthy();
    expect(screen.getByTestId("home-tracker-start").getAttribute("href")).toBe("/play?from=home");
    expect(screen.getByText(trackerCopy.entry.homeTitle)).toBeTruthy();
    expect(screen.queryByTestId("home-tracker-live")).toBeNull();
  });

  it("draws the live card with Resume to /play for a game still being played, and not the idle one", async () => {
    saveGame(localStorage, held(false), Date.now() + 3_600_000);
    await mount("live");
    expect(screen.getByTestId("home-tracker-resume").getAttribute("href")).toBe("/play?from=resume");
    await act(async () => { cleanup(); });
    await mount("idle");
    expect(screen.queryByTestId("home-tracker-idle")).toBeNull();
  });

  it("names no round for a game with turns off", async () => {
    const game = held(false);
    saveGame(localStorage, { ...game, config: { ...game.config, turns: false } }, Date.now() + 3_600_000);
    await mount("live");
    expect(screen.getByRole("heading", { name: trackerCopy.table.meta(null, "48 min") })).toBeTruthy();
    expect(screen.getByTestId("home-tracker-live").textContent).not.toContain("Round");
  });

  it("reads a finished game as none: the idle card shows (C3)", async () => {
    saveGame(localStorage, held(true), Date.now() + 3_600_000);
    await mount("live");
    expect(screen.queryByTestId("home-tracker-live")).toBeNull();
    await act(async () => { cleanup(); });
    await mount("idle");
    expect(screen.getByTestId("home-tracker-idle")).toBeTruthy();
  });

  it("holds the idle card's place until the device is read, and not under an open table", () => {
    const html = (hideIdle: boolean) => renderToString(<HomeTrackerCard marker={marker} show="idle" hideIdle={hideIdle} />);
    expect(html(false)).toContain("data-tracker-slot");
    expect(html(false)).not.toContain(trackerCopy.entry.homeTitle);
    expect(html(true)).toBe("");
  });

  it("hides the idle card under an open Rule 0 table (C4)", async () => {
    await mount("idle", true);
    expect(screen.queryByTestId("home-tracker-idle")).toBeNull();
  });
});
