// Saved journeys: kept in this browser only. "Your location" is never saved.
import type { Point } from "./api";

export type SavedTrip = { from: Point; to: Point };
const KEY = "masar-saved";
export const MAX_SAVED = 8;

const isMine = (p: Point) => "mine" in p && !!p.mine;
const id = (p: Point) => ("id" in p ? `s${p.id}` : `p${p.lat},${p.lon}`);
export const tripKey = (t: SavedTrip) => `${id(t.from)}>${id(t.to)}`;
export const canSave = (from: Point | null, to: Point | null) => !!from && !!to && !isMine(from) && !isMine(to);

export function loadSaved(store: Pick<Storage, "getItem"> = localStorage): SavedTrip[] {
  try {
    const list = JSON.parse(store.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((t) => t?.from && t?.to).slice(0, MAX_SAVED) : [];
  } catch {
    return [];
  }
}

// Newest first, without duplicates. Returns the list even when the browser refuses to store it.
export function addSaved(list: SavedTrip[], trip: SavedTrip, store: Pick<Storage, "setItem"> = localStorage): SavedTrip[] {
  if (!canSave(trip.from, trip.to)) return list;
  return write([trip, ...list.filter((t) => tripKey(t) !== tripKey(trip))].slice(0, MAX_SAVED), store);
}

export function removeSaved(list: SavedTrip[], trip: SavedTrip, store: Pick<Storage, "setItem"> = localStorage): SavedTrip[] {
  return write(list.filter((t) => tripKey(t) !== tripKey(trip)), store);
}

function write(list: SavedTrip[], store: Pick<Storage, "setItem">) {
  try {
    store.setItem(KEY, JSON.stringify(list));
  } catch {
    /* private mode or storage full: the list lasts until the page closes */
  }
  return list;
}
