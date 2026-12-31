// What the trade sheet, its picker and the trade confirm draw while they are read (Hugh, 2026-12-24: a trade opens at the
// press): the trade box's own band, sides and foot, the picker's switch, field and tiles, and the confirm's tiles, as
// shapes at their own sizes (`LoadingShapes`), so nothing moves when they land.
import { DeckBox, DeckBoxFoot, BAND_GROUND, BAND_HEIGHT, BAND_RULE } from "../decks/deck-box";
import { tradeCopy as t } from "../../lib/copy/trades";
import { LineShape, LoadingShapes } from "../ui/loading-shapes";
import { CARD_W, CELL, SIDE_GRID, SIDE_SECTION, SIDE_TAB, SIDE_TABS } from "./trade-tab";

const CARD = "block [aspect-ratio:63/88] [border-radius:4.5%/3.2%] bg-[color:var(--elevated)]";
const SLOT = "[border:1.5px_dashed_var(--border-dashed)] bg-transparent";
/** The cards a side draws at most: two always fit (`slotsIn`), and a longer side is its first and the +N tile. */
const SIDE_MOST = 2;

/** A settled side's tab: its name over its total. The chosen one keeps the tab's own ground and rule. */
function TabShape({ on }: { on: boolean }) {
  return (
    <div className={`${SIDE_TAB} ${on ? "border-b-[color:var(--accent)] bg-[color:color-mix(in_oklab,var(--accent)_16%,transparent)]" : "border-b-transparent"}`}>
      <LineShape w={92} h={11} line={20} />
      <LineShape w={104} h={11} line={23} />
    </div>
  );
}

/** A settled side: every card it holds, at the grid's own size. */
function GridShape({ cards }: { cards: number }) {
  return (
    <div className={SIDE_SECTION}>
      <div className={SIDE_GRID}>
        {Array.from({ length: cards }, (_, i) => <span key={i} className="flex flex-col gap-[5px]"><span className={`${CARD} w-full`} /><LineShape w="78%" h={8} line={15} /><LineShape w="50%" h={7} line={14} className="-mt-[2px]" /></span>)}
      </div>
    </div>
  );
}

function SideShape({ cards }: { cards: number }) {
  const n = Math.min(cards, SIDE_MOST);
  return (
    <div className={CELL}>
      <LineShape w={78} h={8} line={15} />
      <div className="flex gap-[8px] md:gap-[10px]">
        {n === 0 ? <span className={`${CARD} ${CARD_W} ${SLOT}`} /> : Array.from({ length: n }, (_, i) => <span key={i} className={`${CARD} ${CARD_W} flex-none`} />)}
      </div>
      <LineShape w={104} h={13} line={26} className="mt-[2px]" />
    </div>
  );
}

/** The trade box. `theirs` and `yours` are the cards each side is known to hold (a row says); 0 draws a draft's empty slot, and a `draft`'s foot is its one line, with no answer yet. */
export function TradeBoxLoading({ theirs = 1, yours = 1, draft = false, yoursFirst = false }: { theirs?: number; yours?: number; draft?: boolean; yoursFirst?: boolean }) {
  return (
    <LoadingShapes label={t.sheet.loading}>
      <DeckBox className="!mt-0 md:!mt-0" data-testid="trade-box-loading">
        <div className={`flex ${BAND_HEIGHT} items-center px-[14px] md:px-[16px] ${BAND_GROUND} ${BAND_RULE}`}>
          <LineShape w={168} h={12} line={22} />
        </div>
        {draft ? <div className="grid grid-cols-2"><SideShape cards={theirs} /><SideShape cards={yours} /></div> : (
          <>
            <div className={SIDE_TABS}><TabShape on={!yoursFirst} /><TabShape on={yoursFirst} /></div>
            <GridShape cards={yoursFirst ? yours : theirs} />
          </>
        )}
        {/* The store line: two lines on the phone, one from `md`. */}
        <div className="mx-[14px] mb-[12px] md:mx-[16px]">
          <LineShape w="88%" h={8} line={17} className="md:w-[70%]" />
          <LineShape w="16%" h={8} line={17} className="md:hidden" />
        </div>
        <DeckBoxFoot>
          <div className="flex min-h-[44px] items-center gap-[10px]">
            {draft ? <LineShape w={236} h={9} line={20} /> : (
              <>
                <span className="block h-[36px] w-[92px] rounded-[8px] bg-[color:var(--border-strong)]" />
                <span className="block h-[36px] w-[76px] rounded-[8px] [border:1px_solid_var(--border-strong)]" />
              </>
            )}
          </div>
        </DeckBoxFoot>
      </DeckBox>
    </LoadingShapes>
  );
}

/** The picker under the box: the side switch, the search field, the line over the tiles, and two rows of them. */
export function TradePickerLoading() {
  return (
    <LoadingShapes label={t.pick.loading}>
      <div data-testid="trade-picker-loading" className="mt-[18px] flex flex-col">
        {/* The switch fills the phone and hugs its two tabs from `md`. */}
        <span className="flex h-[52px] rounded-[10px] p-[4px] [border:1px_solid_var(--border-strong)] md:h-[34px] md:w-[272px] md:p-[2px]">
          <span className="block flex-1 rounded-[7px] bg-[color:var(--elevated)]" />
          <span className="flex-1" />
        </span>
        <span className="mt-[10px] flex gap-[8px]">
          <span className="block h-[44px] flex-1 rounded-[9px] [border:1px_solid_var(--border-strong)]" />
          <span className="block h-[44px] w-[102px] flex-none rounded-[9px] [border:1px_solid_var(--border-strong)]" />
        </span>
        <LineShape w="54%" h={8} line={17} className="mt-[20px]" />
        <div className="mt-[12px] grid grid-cols-3 gap-x-[8px] gap-y-[12px] md:grid-cols-4 md:gap-x-[12px]">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className={`flex-col ${i > 5 ? "hidden md:flex" : "flex"}`}>
              <span className={`${CARD} w-full`} />
              <span className="mt-[10px] block h-[32px] rounded-[7px] [border:1px_solid_var(--border-strong)] md:h-[28px]" />
            </span>
          ))}
        </div>
      </div>
    </LoadingShapes>
  );
}

/** The trade confirm: one group's head and a row of its tiles, each a card over its name and printing. */
export function TradeConfirmLoading() {
  return (
    <LoadingShapes label={t.confirm.loading}>
      <div data-testid="trade-confirm-loading" className="flex flex-col gap-[10px]">
        <LineShape w={150} h={8} line={15} />
        <div className="grid grid-cols-3 gap-x-[12px] gap-y-[16px] md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className={`min-w-0 flex-col gap-[6px] ${i > 2 ? "hidden md:flex" : "flex"}`}>
              <span className="block aspect-[63/88] w-full max-w-[109px] rounded-[5px] bg-[color:var(--elevated)]" />
              <LineShape w="82%" h={9} line={15} />
              <LineShape w="56%" h={8} line={13} />
            </span>
          ))}
        </div>
      </div>
    </LoadingShapes>
  );
}
