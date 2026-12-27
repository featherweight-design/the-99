import { CostPips } from "../ui/cost-pips";
import { RulesLine } from "./oracle-text";

/** A run of mana symbols in prose: `{X}`, `{2}{U}`, hybrids. `RulesLine` draws the other printed ones (`{T}`). */
const MANA_RUN = /((?:\{(?:\d+|[XYZWUBRGCS]|[WUBRG2](?:\/[WUBRGP])+)\})+)/;

/**
 * Spellbook's prose with its mana symbols drawn as the shipped pips, 13px inline (small items 12,
 * call 5). Text without a symbol is returned as it came.
 */
export function ManaText({ text }: { text: string }) {
  const parts = text.split(MANA_RUN);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="mx-[1px] inline-flex translate-y-[2px] items-center" data-mana-run>
            <CostPips cost={part} size={13} spoken className="inline-flex gap-[2px]" />
          </span>
        ) : (
          <RulesLine key={i} text={part} />
        ),
      )}
    </>
  );
}
