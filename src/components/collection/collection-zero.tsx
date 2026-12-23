import { collectionPlaceCopy } from "../../lib/copy/collection-browse";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { CardFan } from "../marks";
import { EmptyState, EmptyStateBody, EmptyStateTitle } from "../ui/empty-state";
import { CollectionEmptyDoors } from "./collection-empty-doors";

/** `/collection` with no cards: the ways to add some. */
export function CollectionZero() {
  return (
    <EmptyState className="md:p-[48px]">
      <CardFan variant="mobile" className="mb-[22px] md:hidden" />
      <CardFan variant="desktop" className="mb-[26px] hidden md:block" />
      <EmptyStateTitle level={2} className="text-[28px]">
        {collectionPlaceCopy.emptyTitle}
      </EmptyStateTitle>
      <EmptyStateBody className="mt-3 max-w-[420px] text-[16px]">
        {collectionEditCopy.ways.emptyBody}
      </EmptyStateBody>
      <CollectionEmptyDoors ways={{ precons: true }} scan />
    </EmptyState>
  );
}
