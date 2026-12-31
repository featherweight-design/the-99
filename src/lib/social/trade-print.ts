import type { Finish } from "../collection/key";

/** One printing of a card, in a finish, as a side of a trade holds it. */
export type TradePrint = {
  key: string; setCode: string; setName: string; number: string; finish: Finish; imageUri: string | null; cents: number | null;
  /** The reader's own deck this copy is set aside for. Never sent for a friend's card. */
  deck?: string;
  /** Any printing at all (a card coming in): the finishes it is made in. Absent for a copy someone holds, whose finish is known. */
  finishes?: readonly Finish[];
  /** With `finishes`: the figure in each. */
  finishCents?: Partial<Record<Finish, number | null>>;
};
