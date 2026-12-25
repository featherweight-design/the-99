/**
 * A press that can earn a credit went through: the shell's message (`RewardHost`) looks soon, on whatever page is open
 * then. Client-side, imports nothing, and does nothing while no host is mounted (the switch is off).
 */
export const EARNED_EVENT = "the99:may-have-earned";
export function mayHaveEarned(): void {
  window.dispatchEvent(new Event(EARNED_EVENT));
}
