import { useEffect, useState } from 'react';

/** What had the focus last, for each tab of For You and each row in it, as "row:which". For as long as Steam runs. */
const ofTab = new Map<string, string>();
const ofRow = new Map<string, string>();
/** What each tab showed last, in order. */
const ofPage = new Map<string, string[]>();

/** The one next to what's gone from a list, or else before it, that's still there. */
export function neighbour<T>(gone: T, before: T[], now: T[]): T | undefined {
  const at = before.indexOf(gone);
  return at < 0 ? undefined : [...before.slice(at + 1), ...before.slice(0, at).reverse()].find((x) => now.includes(x));
}

export interface Spots {
  /** What takes the focus when the tab opens. */ start: string | undefined;
  seen(spot: string): void;
  /** Where a row takes the focus when the D-pad enters it. */ inRow(row: string, all: string[]): string | undefined;
}
/** `all`: what can have the focus in this tab, the first choice first. `take`: whether it takes the focus at all. */
export function useSpots(tab: string, all: string[], take: boolean): Spots {
  const [start] = useState(() => { const was = ofTab.get(tab); return !take ? undefined : was && all.includes(was) ? was : (was && neighbour(was, ofPage.get(tab) ?? [], all)) || all[0]; });
  useEffect(() => { ofPage.set(tab, all); });
  return {
    start,
    seen: (spot) => { ofTab.set(tab, spot); const [row, which] = spot.split(':'); ofRow.set(row, which); },
    inRow: (row, ids) => { const was = ofRow.get(row); return was && ids.includes(was) ? was : ids[0]; },
  };
}
/** The neighbour takes over the place of one that goes. */
export function leaveSpot(tab: string, row: string, to: number | undefined): void {
  if (to === undefined) { ofTab.delete(tab); ofRow.delete(row); } else { ofTab.set(tab, `${row}:${to}`); ofRow.set(row, String(to)); }
}
