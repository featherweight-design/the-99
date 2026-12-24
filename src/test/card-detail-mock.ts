/**
 * For a test that mocks the card-detail module by hand: adds the split hooks (`useCardDetailActions`,
 * `useCardDetailSelect` and their `IfAny` forms) a surface reads, derived from the mock's own `useCardDetail` /
 * `useCardDetailIfAny`, so one stub drives both. The derived hooks always win, over any the mock spread in from the real
 * module (which would read a provider the test never mounts) and over any it names itself: a mock that needs its own
 * split hooks does not use this helper. A mock with no `useCardDetailIfAny` derives the `IfAny` forms from `useCardDetail`,
 * so they never return null and throw wherever it throws.
 *
 *   vi.mock("../cards/card-detail-provider", async () => (await import("../../test/card-detail-mock")).withSplitHooks({
 *     useCardDetail: () => ({ open }),
 *   }));
 */
type State = { openOracleId: string | null; pendingOracleId: string | null; sessionActive: boolean; revealing: boolean };
type Whole = () => Record<string, unknown> | null;
const IDLE: State = { openOracleId: null, pendingOracleId: null, sessionActive: false, revealing: false };

export function withSplitHooks<T extends Record<string, unknown>>(mod: T): T & Record<string, unknown> {
  const whole = (mod.useCardDetail ?? mod.useCardDetailIfAny) as Whole | undefined;
  const ifAny = (mod.useCardDetailIfAny ?? mod.useCardDetail) as Whole | undefined;
  const stateOf = (value: Record<string, unknown> | null) => ({ ...IDLE, ...value }) as State;
  return {
    // Plain data a surface maps its rows with; a mock that spreads the real module keeps the real one.
    toSibling: (c: { oracleId: string; name: string; imageUri?: string | null }) => ({ oracleId: c.oracleId, name: c.name, imageUri: c.imageUri ?? null }),
    ...mod,
    ...(whole
      ? {
          useCardDetailActions: whole,
          useCardDetailSelect: <V>(select: (s: State) => V) => select(stateOf(whole())),
        }
      : {}),
    ...(ifAny
      ? {
          useCardDetailActionsIfAny: ifAny,
          useCardDetailSelectIfAny: <V>(select: (s: State) => V, fallback: V) => {
            const value = ifAny();
            return value ? select(stateOf(value)) : fallback;
          },
        }
      : {}),
  };
}
