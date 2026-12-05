"use client";
// The table's play surface with the setter's guests seated after the table's own seats (D10 addendum, E3). A guest is
// not on The 99, so the server page cannot know one: they are read from this device after mount, numbered on from the
// table's highest seat (`seatsFrom`'s rule), and play with no deck. Over six seats in all, Start is unavailable as it
// is for an over-full table (G6): the surface gets no seats. Rendered once the read lands, so setup never opens on a
// table that is about to gain seats.

import { useEffect, useState, type ComponentProps } from "react";
import { MAX_SEATS } from "../../lib/tracker/engine";
import type { PlaySeat } from "../../lib/tracker/seat";
import { readTableGuests } from "../../lib/tracker/table-guests";
import { PlaySurface } from "./play-surface";

export function withGuests(seats: readonly PlaySeat[], guests: readonly { name: string }[]): PlaySeat[] | null {
  let next = Math.max(0, ...seats.map((s) => s.seat));
  const all = [
    ...seats,
    ...guests.map((g): PlaySeat => ({ seat: ++next, you: false, name: g.name, art: null, partnerArt: null, commander: "", partner: null, deck: null, guest: true })),
  ];
  return all.length <= MAX_SEATS ? all : null;
}

export function TablePlay(props: ComponentProps<typeof PlaySurface>) {
  const [guests, setGuests] = useState<{ name: string }[] | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the guests exist only in the browser, so they are read after mount
    setGuests(readTableGuests(props.tableId));
  }, [props.tableId]);
  if (guests === null) return null;
  const seats = props.seats && guests.length > 0 ? withGuests(props.seats, guests) : props.seats;
  return <PlaySurface {...props} seats={seats} />;
}
