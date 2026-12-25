// "How this deck wins" for the admin's preview screens: a plan as the Overview would write it, and a player's note.
import type { WinPlan } from "../how-deck-wins/plan";
import type { SampleCard } from "./sample-cards";

const card = (name: SampleCard) => ({ oracleId: name, name });

export const SAMPLE_PLAN: WinPlan = {
  text: "Play extra lands every turn, then turn each one into a bigger board than anyone can block.",
  parts: [
    { label: "Play more lands", cards: [card("Cultivate"), card("Growth Spiral")] },
    { label: "Get paid for them", cards: [card("Tireless Provisioner")] },
    { label: "Finish the game", cards: [card("Avenger of Zendikar")] },
  ],
};
export const SAMPLE_NOTE = "The lands matter more than the creatures.";
