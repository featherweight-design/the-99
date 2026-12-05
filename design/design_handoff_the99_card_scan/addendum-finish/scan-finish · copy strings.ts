// scan-finish · copy strings.ts. R4 DRAFT for /copy-review. Target: src/lib/copy/collection-edit.ts (collectionEditCopy.add).

export const scanFinishCopy = {
  /** F3: the Foil ▾ panel's title (phone sheet) and accessible name. finish = add.foil lower-cased. Rows are bare counts. */
  howManyFoil: (finish: string) => `How many are ${finish}?`,
} as const;

// F8 retires add.afterPrinting ("Foil and how many come next, once it’s chosen.").
