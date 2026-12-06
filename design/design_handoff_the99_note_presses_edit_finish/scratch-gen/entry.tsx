import * as React from "react";
import { createRoot } from "react-dom/client";
import { CardDetailProvider } from "@/components/cards/card-detail-provider";
import { DeckNotesPanel } from "@/components/decks/notes/deck-notes-panel";
import { EditCopiesSheet } from "@/components/collection/edit-copies-sheet";
import { deckNotesCopy } from "@/lib/copy/deck-notes";
import type { NoteView } from "@/lib/decks/notes-types";

const FIX: any = (window as any).FIX;
const W = window as any;
// The server: held (never answers), or answers when the spec says (`__answer`), with a refusal or the notes.
let answer: ((r: unknown) => void) | null = null;
W.__answer = () => answer?.(W.__reply);
W.__act = (name: string, args: unknown[]) => {
  if (name === "loadEditSheet") return Promise.resolve(EDIT[FIX.edit ?? "base"]);
  if (name === "setNoteDone") W.__reply = { ok: false, message: args[2] ? deckNotesCopy.row.doneRefused : deckNotesCopy.row.reopenRefused };
  if (name === "deleteNote") W.__reply = { ok: false, message: deckNotesCopy.confirm.refused };
  return new Promise((r) => { answer = r; });
};

const tag = (name: string, held = true) => ({ kind: "tag" as const, oracleId: "o-" + name, name, held, resolved: true, imageUri: null });
const t = (text: string) => ({ kind: "text" as const, text });
const N = (id: string, drawn: NoteView["drawn"], createdAt: string, doneAt: string | null = null): NoteView => ({ id, body: "", drawn, createdAt, doneAt });
const open = [
  N("n1", [t("Try "), tag("Smothering Tithe", false), t(" over Mind Stone")], "2026-12-04T18:00:00Z"),
  N("n2", [t("Cut a land if the curve stays under 3")], "2026-12-02T18:00:00Z"),
  N("n3", [t("Ask the pod whether "), tag("Dockside Extortionist", false), t(" is fine at bracket 3")], "2026-11-28T18:00:00Z"),
  N("n4", [t("Need a second board wipe")], "2026-11-20T18:00:00Z"),
];
const done = [
  N("n5", [t("Swap "), tag("Sol Ring"), t(" for the foil once it arrives")], "2026-11-10T18:00:00Z", "2026-12-01T18:00:00Z"),
  N("n6", [t("Find sleeves for this one")], "2026-11-08T18:00:00Z", "2026-11-25T18:00:00Z"),
];

const art = (k: string) => `http://app.local/art/${k}.jpg`;
const P = (set: string, num: string, img: string, finishes: any[], owned: any = {}) => ({ scryfallId: set + num, setCode: set, setName: null, collectorNumber: num, releasedAt: null, imageUri: art(img), flavorName: null, finishes, owned });
const H = (set: string, num: string, finish: any, quantity: number, condition: string | null = "near_mint") => ({ setCode: set, collectorNumber: num, finish, quantity, condition });
const EDIT: Record<string, unknown> = {
  base: { choices: [P("rix", "130", "ghalta", ["nonfoil", "foil"], { nonfoil: 3 }), P("cmm", "286", "ghalta", ["nonfoil", "foil"], { nonfoil: 1 })], holdings: [H("rix", "130", "nonfoil", 3), H("cmm", "286", "nonfoil", 1)] },
  twin: { choices: [P("rix", "130", "ghalta", ["nonfoil", "foil"], { nonfoil: 3, foil: 1 })], holdings: [H("rix", "130", "nonfoil", 3), H("rix", "130", "foil", 1)] },
};
const card = { oracleId: "00000000-0000-4000-8000-000000000001", name: "Ghalta, Primal Hunger", imageUri: art("ghalta") };

function App() {
  if (FIX.screen === "edit") return <EditCopiesSheet card={card} onClose={() => {}} />;
  return (
    <main className="min-h-screen bg-[color:var(--bg)]">
      <CardDetailProvider fetchCard={async () => null as any}><DeckNotesPanel deckId="00000000-0000-4000-8000-000000000002" notes={{ open, done, readAt: 1 }} deckCards={[]} /></CardDetailProvider>
    </main>
  );
}
document.documentElement.style.setProperty("--rail-w", "220px");
createRoot(document.getElementById("root")!).render(<App />);
