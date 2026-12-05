"use client";
// The table's guests on this device (D10 addendum, G4), read after mount: they exist only in this browser, so the
// server's first draw and the first client render agree on none.

import { useEffect, useState } from "react";
import { readTableGuests, TABLE_GUESTS_EVENT, type TableGuest } from "../../lib/tracker/table-guests";

export function useTableGuests(tableId: string): TableGuest[] {
  const [guests, setGuests] = useState<TableGuest[]>([]);
  useEffect(() => {
    const read = () => setGuests(readTableGuests(tableId));
     
    read();
    // A reseat keeps the table id and rewrites the guests: read again when this device writes them.
    window.addEventListener(TABLE_GUESTS_EVENT, read);
    return () => window.removeEventListener(TABLE_GUESTS_EVENT, read);
  }, [tableId]);
  return guests;
}
