// Collection export (collection export handoff R5): Export in Collection's desktop head (Update · Export · Add cards),
// or on the phone the ⋯ at the end of Cards' toolbar and its Export collection row, opens the Export collection dialog,
// the deck Export dialog's chrome (`exportDialogCopy`). Reviewed with /copy-review (see the PR).
const n = (v: number) => v.toLocaleString("en-US");
const cards = (v: number) => `${n(v)} ${v === 1 ? "card" : "cards"}`;
const tokens = (v: number) => `${n(v)} ${v === 1 ? "token" : "tokens"}`;
/** "2,431 cards and 46 tokens", "12 cards", "3 tokens". */
export const holdings = (c: number, t: number) => (c > 0 && t > 0 ? `We read the 412 commanders your constraints would allow and weighed the 40 that matched most closely. You have no deck yet, so these recommendations are based solely on your constraints.` : c > 0 ? cards(c) : tokens(t));

export const collectionExportCopy = {
  /** The desktop head's buttons: the deck header's Update · Export, "collection" dropped for room. */
  headUpdate: "Update",
  headExport: "Export",
  headExportAria: "Export your collection",
  /** The phone Cards toolbar's File chip (update home R2): its label, and its name for a screen reader. */
  menuLabel: "File",
  menuAria: "File: update or export your collection",
  /** The phone sheet's head, and under it what the collection holds. */
  menuHead: "Your collection",
  menuSub: (c: number, t: number) => holdings(c, t),
  /** The sheet's rows: the upload's own door, then this one. */
  update: "Update collection",
  row: "Export collection",
  title: "Export collection",
  sub: "CSV · cards and tokens",
  closeAria: "Close export dialog",
  /** The body's line over the column box. The file reads back in Replace mode only: Add and Sync would count it twice. */
  line: (c: number, t: number) => `${holdings(c, t)}. Upload the file again with Update collection, in Replace mode.`,
  /** Filters or a search are on in Cards: the file is not the filtered list. */
  whole: "Your filters don’t change the file. It holds your whole collection.",
  columns: "Columns",
  /** The Type column, said in words under the box. */
  typeNote: "Type says Card or Token on every row. An upload ignores it.",
  download: "Download CSV",
  /** Beside the press once it has waited 2 s. */
  slow: "Still working on your file.",
  /** On the answer; names the file so it can be found in Downloads. */
  saved: (file: string) => `Saved ${file} to your downloads.`,
  /** After a save, when the file left some tokens out. */
  skippedTokens: (count: number) => (count === 1 ? "1 token could not be exported." : `${n(count)} tokens could not be exported.`),
  /** Pressed in the dialog, so the refusal is a line in it. */
  refused: "We couldn’t make your file. Try again.",
  fileName: (isoDay: string) => `the-99-collection-${isoDay}.csv`,
} as const;
