/** The sidebar's tabs that can be moved and hidden. Home is always first; Settings and the profile are always last. */
export const TABS = { pages: ['library', 'foryou'], shortcuts: ['store', 'downloads'] } as const;
export type Group = keyof typeof TABS;
export type TabId = (typeof TABS)[Group][number];
export const TAB_NAMES = { home: 'Home', library: 'Library', foryou: 'For You', store: 'Store', downloads: 'Downloads' };
/** The order in each group, and those left out. */
export interface Tabs { pages: (typeof TABS.pages)[number][]; shortcuts: (typeof TABS.shortcuts)[number][]; off: TabId[] }

/** What was kept, made whole: each tab once, a missing one at the end of its group. */
export function readTabs(kept: any): Tabs {
  const whole = <T,>(all: readonly T[], some: unknown): T[] => [...new Set([...(Array.isArray(some) ? some : []).filter((t) => all.includes(t)), ...all])];
  const off = Array.isArray(kept?.off) ? kept.off : [];
  return { pages: whole(TABS.pages, kept?.pages), shortcuts: whole(TABS.shortcuts, kept?.shortcuts), off: [...TABS.pages, ...TABS.shortcuts].filter((t) => off.includes(t)) };
}
