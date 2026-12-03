// Proves an ACCEPTED trade commits its cards the way a Yes does (walkthrough 2026-12-03, the trade accepted-state bug):
// the holder's cards on an accepted trade count as committed on the viewer's Spares view and in the trade modal's spares read
// (`loadCommittedCopies`, which the "gone" check also uses), and the viewer's own Wishlist read draws Accepted for a card a
// friend gives them in an accepted trade. Both viewer directions, and every end state of the trade releases the cards.
//
// It WRITES, so it fails closed on its target as `probe:spare-requests` does: `TRADE_ACCEPTED_PROBE_URL` (never
// `DATABASE_URL`) and `TRADE_ACCEPTED_PROBE_BRANCH`, which must equal the `neon.branch_id` the database reports. Staging,
// production and local-dev are refused by id. Its accounts are made-up per-run ids, purged in a finally.
//
//   TRADE_ACCEPTED_PROBE_URL=<scratch branch URL> TRADE_ACCEPTED_PROBE_BRANCH=br-… pnpm probe:trade-accepted-marks

const PROTECTED = new Set(["br-polished-pond-a6e63y0b", "br-noisy-violet-a6vw4ess", "br-patient-hall-a6nbonvo"]);
const BRANCH = process.env.TRADE_ACCEPTED_PROBE_BRANCH;
const url = process.env.TRADE_ACCEPTED_PROBE_URL;
if (!url || !BRANCH) throw new Error("probe:trade-accepted-marks: set TRADE_ACCEPTED_PROBE_URL and TRADE_ACCEPTED_PROBE_BRANCH");
if (PROTECTED.has(BRANCH)) throw new Error(`probe:trade-accepted-marks: ${BRANCH} is staging, production or local-dev; it writes`);
process.env.DATABASE_URL = url;

import { randomUUID } from "node:crypto";

const run = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const V = `probe-ta-v-${run}`; // the viewer
const H = `probe-ta-h-${run}`; // the holder, a friend of the viewer
const T = `probe-ta-t-${run}`; // a third friend of the holder's, never the viewer's

let failed = 0;
const check = (label: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` (${detail})` : ""}`);
  if (!ok) failed++;
};

async function main() {
  const { db } = await import("../src/db");
  const { sql } = await import("drizzle-orm");
  const { rows: who } = await db.execute<{ b: string | null }>(sql`select current_setting('neon.branch_id', true) as b`);
  if (who[0]?.b !== BRANCH) throw new Error(`probe:trade-accepted-marks: database reports ${who[0]?.b}, not ${BRANCH}; nothing written`);
  console.log(`target ${BRANCH}, viewer ${V}, holder ${H}, third ${T}`);

  const friends = await import("../src/lib/social/friends");
  const { shareSparesWithFriend, loadFriendSpareList, loadCommittedCopies } = await import("../src/lib/social/spares");
  const { loadOfferMarks } = await import("../src/lib/social/spare-offers");
  const { applyCollectionChange } = await import("../src/lib/collection/write");
  const { purgeAccount } = await import("../src/lib/account/purge");

  const printingOf = async (card: string) => {
    const { rows } = await db.execute<{ set_code: string; collector_number: string; scryfall_id: string }>(sql`
      select p.set_code, p.collector_number, p.scryfall_id from printings p where p.oracle_id = ${card} order by p.scryfall_id limit 1`);
    if (!rows[0]) throw new Error(`no printing of ${card}`);
    return { oracleId: card, setCode: rows[0].set_code, collectorNumber: rows[0].collector_number, scryfallId: rows[0].scryfall_id,
      finish: "nonfoil" as const, condition: null, quantity: 1 };
  };
  const add = async (u: string, cardIds: string[]) => {
    const items = await Promise.all(cardIds.map(printingOf));
    const result = await applyCollectionChange(u, { kind: "add", items }, { id: randomUUID() });
    if (result.status !== "applied") throw new Error(`add refused: ${result.status}`);
  };
  const befriend = async (a: string, b: string) => {
    const inv = await friends.createInvite(a);
    if (!inv.ok) throw new Error("createInvite refused");
    await friends.redeemInvite(b, inv.token);
  };
  // One trade row, round 1, `giver` giving `card` to `taker`; the status is whatever the case sets.
  const makeTrade = async (giver: string, taker: string, card: string, status: string) => {
    const id = randomUUID();
    await db.execute(sql`insert into trades (id, proposer_user_id, recipient_user_id, status, offered_by_user_id, round)
      values (${id}, ${giver}, ${taker}, 'open', ${giver}, 1)`);
    await db.execute(sql`insert into trade_rounds (trade_id, round) values (${id}, 1)`);
    await db.execute(sql`insert into trade_cards (trade_id, round, side, oracle_id) values (${id}, 1, 'proposer', ${card})`);
    await setStatus(id, status);
    return id;
  };
  // Every column the table's checks tie to the status moves with it (answered, ended, marked).
  const setStatus = (id: string, status: string) => db.execute(sql`update trades set status = ${status},
      answered_at = case when ${status} in ('accepted', 'traded', 'declined') then now() else null end,
      ended_at = case when ${status} in ('declined', 'withdrawn', 'rescinded') then now() else null end,
      ended_by_user_id = case when ${status} in ('declined', 'withdrawn', 'rescinded') then proposer_user_id else null end,
      proposer_marked_at = case when ${status} = 'traded' then now() else null end,
      recipient_marked_at = case when ${status} = 'traded' then now() else null end
    where id = ${id}`);

  try {
    const { rows: picked } = await db.execute<{ oracle_id: string }>(sql`
      select c.oracle_id from cards c where exists (select 1 from printings p where p.oracle_id = c.oracle_id)
      order by c.oracle_id limit 4 offset 1500`);
    if (picked.length < 4) throw new Error("fewer than four cards with a printing on this branch");
    const [X, Y, Z] = picked.map((r) => r.oracle_id);

    const v = await friends.ensureProfile(V, "Vic");
    const h = await friends.ensureProfile(H, "Hal");
    await friends.ensureProfile(T, "Tess");
    await befriend(V, H);
    await befriend(H, T);
    if (!(await shareSparesWithFriend(H, v.publicId, true))) throw new Error("shareSparesWithFriend(H→V) refused");
    if (!(await shareSparesWithFriend(V, h.publicId, true))) throw new Error("shareSparesWithFriend(V→H) refused");
    await add(H, [X, Z]);
    await add(V, [Y]);

    const committedOn = async (viewer: string, holder: string, card: string) => (await loadCommittedCopies(viewer, holder))[card] ?? 0;
    const listOf = async (viewer: string, friendPublic: string) => (await loadFriendSpareList(viewer, friendPublic, false));
    const cardOf = (list: Awaited<ReturnType<typeof listOf>>, card: string) => list?.lines.find((c) => c.oracleId === card);

    check("baseline: nothing committed", (await committedOn(V, H, X)) === 0 && (await committedOn(H, V, Y)) === 0);

    // Direction 1: the holder gives a card to a THIRD friend. The viewer sees it committed, never to whom.
    const toThird = await makeTrade(H, T, X, "accepted");
    check("accepted trade to a third friend: the viewer's modal read counts it", (await committedOn(V, H, X)) === 1, `${await committedOn(V, H, X)}`);
    const l1 = await listOf(V, h.publicId);
    check("... the viewer's Spares view draws it committed, none of it for the viewer", cardOf(l1, X)?.committed === 1 && cardOf(l1, X)?.committedToReader === 0,
      JSON.stringify(cardOf(l1, X)));
    check("... and the viewer's Wishlist draws no mark for a trade that is not theirs", !(await loadOfferMarks(V, h.publicId, [X])).has(X));
    const payload = JSON.stringify(l1);
    check("... no third-party id in the payload", !payload.includes(T) && !payload.includes("Tess"));

    // Every end state releases the card, and an open trade holds nothing yet.
    for (const status of ["open", "rescinded", "declined", "withdrawn", "traded", "expired"]) {
      await setStatus(toThird, status);
      check(`a ${status} trade holds nothing`, (await committedOn(V, H, X)) === 0, `${await committedOn(V, H, X)}`);
    }
    await setStatus(toThird, "accepted");
    check("... accepted again, it holds the card again", (await committedOn(V, H, X)) === 1);
    await setStatus(toThird, "traded");

    // Direction 2: the holder gives a card to the VIEWER. Committed to the viewer on the Spares view; the Wishlist mark is the
    // GIVER's (the viewer is the holder in `loadOfferMarks`), so the receiving viewer draws none.
    const toViewer = await makeTrade(H, V, Z, "accepted");
    const l2 = await listOf(V, h.publicId);
    check("accepted trade to the viewer: Spares view draws it committed to the viewer", cardOf(l2, Z)?.committed === 1 && cardOf(l2, Z)?.committedToReader === 1,
      JSON.stringify(cardOf(l2, Z)));
    check("... the receiver's own Wishlist read draws no mark for it", !(await loadOfferMarks(V, h.publicId, [Z])).has(Z));
    for (const status of ["open", "rescinded", "declined", "withdrawn", "traded", "expired"]) {
      await setStatus(toViewer, status);
      check(`a ${status} trade to the viewer holds nothing`, (await committedOn(V, H, Z)) === 0);
    }

    // Direction 3: the viewer is the one giving. The friend's view of the viewer's spares counts it (the modal's other side).
    const fromViewer = await makeTrade(V, H, Y, "accepted");
    check("accepted trade from the viewer: the friend's read counts the viewer's card committed", (await committedOn(H, V, Y)) === 1);
    const l3 = await listOf(H, v.publicId);
    check("... and draws it committed to the friend", cardOf(l3, Y)?.committed === 1 && cardOf(l3, Y)?.committedToReader === 1, JSON.stringify(cardOf(l3, Y)));
    const gives = await loadOfferMarks(V, h.publicId, [Y]);
    check("... and the giver's Wishlist read draws Accepted with no request to answer", gives.get(Y)?.mark === "accepted" && gives.get(Y)?.requestId === null, JSON.stringify(gives.get(Y)));
    for (const status of ["open", "rescinded", "declined", "withdrawn", "traded", "expired"]) {
      await setStatus(fromViewer, status);
      const m = await loadOfferMarks(V, h.publicId, [Y]);
      check(`a ${status} trade from the viewer: released, no mark`, (await committedOn(H, V, Y)) === 0 && !m.has(Y));
    }

    // An unfriended pair holds nothing (the viewer's friendship to the holder gates the read).
    await db.execute(sql`delete from friend_links where user_id = ${V} and friend_user_id = ${H}`);
    await setStatus(toThird, "accepted");
    check("the viewer without a friendship to the holder reads nothing", (await committedOn(V, H, X)) === 0, `${await committedOn(V, H, X)}`);
  } finally {
    for (const u of [V, H, T]) {
      try {
        await purgeAccount(u, { stripe: () => null });
      } catch (e) {
        console.error(`cleanup: purge of ${u} failed`, e);
      }
    }
    const { rows: left } = await db.execute<{ n: number }>(sql`
      select (select count(*) from trades where proposer_user_id in (${V}, ${H}, ${T}) or recipient_user_id in (${V}, ${H}, ${T}))
        + (select count(*) from collection_items where user_id in (${V}, ${H}, ${T}))
        + (select count(*) from social_profiles where user_id in (${V}, ${H}, ${T}))
        + (select count(*) from friend_links where user_id in (${V}, ${H}, ${T}) or friend_user_id in (${V}, ${H}, ${T})) as n`);
    check("cleanup: every row this run wrote is gone", Number(left[0]?.n ?? -1) === 0, `${left[0]?.n} rows remain`);
  }
}

main()
  .then(() => {
    console.log(failed === 0 ? "\nprobe:trade-accepted-marks: all checks passed" : `\nprobe:trade-accepted-marks: ${failed} check(s) FAILED`);
    process.exit(failed === 0 ? 0 : 1);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
