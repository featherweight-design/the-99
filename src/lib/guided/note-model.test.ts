import { beforeEach, describe, expect, it, vi } from "vitest";

import { formatTag } from "../decks/notes-body";
import { PLAYER_TEXT_CLOSE, PLAYER_TEXT_OPEN, PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";
import { CREATURE_TYPES } from "../strategy/creature-types.generated";

const h = vi.hoisted(() => ({ allowance: {} as Record<string, unknown> }));
vi.mock("../model/allowance", () => ({ readAllowance: vi.fn(async () => h.allowance) }));
vi.mock("../model/client", () => ({ callModel: vi.fn() }));

import { noteCallAllowed, noteThemes, type NoteCall } from "./note-model";
import { NOTE_MODEL, noteSystem } from "./note-prompt";
import { NOTE_TYPES_MAX } from "./note-themes";

const usage = { inputTokens: 900, outputTokens: 40, cacheReadTokens: 0, cacheWriteTokens: 0 };
const answers = (...types: string[]): NoteCall => vi.fn(async () => ({ ok: true as const, value: { types }, usage }));
const ID = "00000000-0000-4000-8000-000000000001";

describe("noteThemes", () => {
  it("keeps only catalog names from the model's reply, in order, once each", async () => {
    const out = await noteThemes("a deck of sharks and made-up things", { allowed: true, call: answers("Shark", "Not A Type", "Shark", "Elf") });
    expect(out.types).toEqual(["Shark", "Elf"]);
    expect(out.source).toBe("model");
    expect(out.types.every((t) => (CREATURE_TYPES as readonly string[]).includes(t))).toBe(true);
  });

  it("keeps at most NOTE_TYPES_MAX types", async () => {
    const out = await noteThemes("lots of themes", { allowed: true, call: answers("Elf", "Dragon", "Shark", "Goblin") });
    expect(out.types).toEqual(["Elf", "Dragon", "Shark", "Goblin"].slice(0, NOTE_TYPES_MAX));
  });

  it("reads the lookup when the reply holds only names outside the catalog", async () => {
    const out = await noteThemes("I want a shark deck", { allowed: true, call: answers("Sharkish", "Fishy") });
    expect(out).toMatchObject({ types: ["Shark"], source: "lookup" });
    // The call was paid for, so its usage still rides along to be billed.
    expect(out.billed).toMatchObject({ model: NOTE_MODEL, usage, step: "note_themes" });
  });

  it("trusts an empty reply: the note names no creature theme", async () => {
    const out = await noteThemes("I want a shark deck", { allowed: true, call: answers() });
    expect(out).toMatchObject({ types: [], source: "model" });
  });

  it("reads the lookup, and bills the usage, when the call fails", async () => {
    const call: NoteCall = vi.fn(async () => ({ ok: false as const, errorClass: "timeout" as const, usage }));
    const out = await noteThemes("elves please", { allowed: true, call });
    expect(out).toMatchObject({ types: ["Elf"], source: "lookup" });
    expect(out.billed).toMatchObject({ step: "note_themes", usage });
  });

  it("reads the lookup, billing nothing, when the call fails with no response", async () => {
    const call: NoteCall = vi.fn(async () => ({ ok: false as const, errorClass: "timeout" as const }));
    const out = await noteThemes("elves please", { allowed: true, call });
    expect(out).toMatchObject({ types: ["Elf"], source: "lookup" });
    expect(out.billed).toBeUndefined();
  });

  it("reads the lookup when the call throws", async () => {
    const call: NoteCall = vi.fn(async () => { throw new Error("network"); });
    expect(await noteThemes("elves please", { allowed: true, call })).toEqual({ types: ["Elf"], source: "lookup" });
  });

  it("makes no call, and reads the lookup, when not allowed", async () => {
    const call = answers("Dragon");
    expect(await noteThemes("elves please", { allowed: false, call })).toEqual({ types: ["Elf"], source: "lookup" });
    expect(call).not.toHaveBeenCalled();
  });

  it("makes no call for a note with no typed words", async () => {
    const call = answers("Dragon");
    for (const note of ["", "   ", formatTag(ID, "Shark Typhoon")]) {
      expect(await noteThemes(note, { allowed: true, call })).toEqual({ types: [], source: "lookup" });
    }
    expect(call).not.toHaveBeenCalled();
  });

  it("sends the typed words through playerText and a system prompt carrying the rule, never a tag's card name", async () => {
    const call = answers("Shark");
    await noteThemes(`more like ${formatTag(ID, "Shark Typhoon")} but with sharks`, { allowed: true, call });
    const req = (call as ReturnType<typeof vi.fn>).mock.calls[0][0] as { system: string; user: string };
    expect(req.user).toContain(PLAYER_TEXT_OPEN);
    expect(req.user).toContain(PLAYER_TEXT_CLOSE);
    expect(req.user).toContain("but with sharks");
    expect(req.user).not.toContain("Typhoon");
    expect(req.user).not.toContain(ID);
    expect(req.system).toBe(noteSystem());
    expect(req.system).toContain(PLAYER_TEXT_SYSTEM_RULE);
  });
});

describe("noteCallAllowed", () => {
  const room = { paused: false, ownerShare: false, used: 0, limit: 1, lots: [], balance: 5 };
  beforeEach(() => { h.allowance = room; });

  it("is false when the model-call switch is off, without reading the allowance", async () => {
    expect(await noteCallAllowed("u", { MODEL_CALLS_ENABLED: "off" } as unknown as NodeJS.ProcessEnv, new Date())).toBe(false);
    expect(await noteCallAllowed("u", { MODEL_CALLS_ENABLED: "false" } as unknown as NodeJS.ProcessEnv, new Date())).toBe(false);
  });

  it("is false when the app is paused or the owner's share is spent", async () => {
    h.allowance = { ...room, paused: true };
    expect(await noteCallAllowed("u", {} as NodeJS.ProcessEnv, new Date())).toBe(false);
    h.allowance = { ...room, ownerShare: true };
    expect(await noteCallAllowed("u", {} as NodeJS.ProcessEnv, new Date())).toBe(false);
  });
});
