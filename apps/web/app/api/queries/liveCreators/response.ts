import type {
  LiveCreatorItem,
  LiveCreatorSnapshot,
} from "~/modules/LiveCreators/liveCreator.types";

type WireItem = Omit<LiveCreatorItem, "value"> & { value: object };
type WireSnapshot = Omit<LiveCreatorSnapshot, "items"> & { items: WireItem[] };

/** Swagger emits JSON records as object. Keep the free-form native fields at this boundary. */
export const creatorItem = (item: WireItem): LiveCreatorItem => ({
  ...item,
  value: { ...item.value },
});
export const creatorSnapshot = (snapshot: WireSnapshot): LiveCreatorSnapshot => ({
  ...snapshot,
  items: snapshot.items.map(creatorItem),
});
