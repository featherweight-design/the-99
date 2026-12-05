"use client";
// The table's guests on this device (D10 addendum, G4), read after mount: they exist only in this browser, so the
// server's first draw and the first client render agree on none.

import { useEffect, useState } from "react";
import { readTableGuests, type TableGuest } from "../../lib/tracker/table-guests";

export function useTableGuests(tableId: string): TableGuest[] {
  const [guests, setGuests] = useState<TableGuest[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the guests exist only in the browser, so they are read after mount
    setGuests(readTableGuests(tableId));
  }, [tableId]);
  return guests;
}
