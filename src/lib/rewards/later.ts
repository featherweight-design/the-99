import { after } from "next/server";
import { reportSurvived } from "../sentry/survived";
import { tablePeople, tradePeople } from "../social/reward-facts";
import { grantRewards, markCardScannedWrite } from "./grant";

/**
 * The reward check behind a press that can earn one, after its response: the press never waits on it, and a check that
 * fails is reported and never fails the press. The next check grants what this one missed.
 */
function later(work: () => Promise<unknown>): void {
  after(async () => {
    try {
      await work();
    } catch (error) {
      reportSurvived("rewards.grant", error);
    }
  });
}

export const checkRewardsLater = (userId: string): void => later(() => grantRewards(userId));

/** A confirmed trade: the second confirm finishes it for both people, so both are checked. */
export const checkTradeRewardsLater = (viewerId: string, tradeId: string): void =>
  later(async () => {
    for (const id of await tradePeople(viewerId, tradeId)) await grantRewards(id);
  });

/** A tracked game saved to a table: everyone seated played it, so everyone is checked while the result still stands. */
export const checkTableRewardsLater = (viewerId: string, tableId: string): void =>
  later(async () => {
    for (const id of await tablePeople(viewerId, tableId)) await grantRewards(id);
  });

/** A save holding a scanned card: the scan is remembered whatever the switch says, then the check. */
export const noteScanLater = (userId: string): void =>
  later(async () => {
    await markCardScannedWrite(userId);
    await grantRewards(userId);
  });
