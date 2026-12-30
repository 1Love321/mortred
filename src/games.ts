/** What the plugin reads from Steam's record of a game. Every field may be missing after a Steam update. */
export interface SteamGame {
  appid: number;
  display_name: string;
  sort_as?: string;
  app_type?: number;
  gameid?: string;
  installed?: boolean;
  rt_last_time_played?: number;
  rt_last_time_played_or_installed?: number;
  /** When it was bought or added to the library; in seconds. */ rt_purchased_time?: number;
  minutes_playtime_forever?: number;
  minutes_playtime_last_two_weeks?: number;
  metacritic_score?: number;
  steam_deck_compat_category?: number;
  store_tag?: number[];
  local_per_client_data?: { installed?: boolean; display_status?: number };
  GetGameID?(): string;
}

const GAME = 1; // EAppType.Game: no demos, tools or soundtracks
const SHORTCUT = 0x40000000; // EAppType.Shortcut: what the player added to Steam
export const ROW = 20;

export const isGame = (g: SteamGame | null | undefined): g is SteamGame => !!g && g.app_type === GAME && !!g.display_name;
/** Steam makes these numbers up on the device, above those of its own games. They mean nothing to anyone else, and never leave it. */
export const isOwnId = (appid: number): boolean => appid < 0 || appid >= 0x80000000;
/** Not from Steam: the player added it. Steam knows no more of it than its name, so it's only on Home and in the Library. */
export const isNonSteam = (g: SteamGame): boolean => g.app_type === SHORTCUT || isOwnId(g.appid);
/** What Home and the Library show. */
export const isShown = (g: SteamGame | null | undefined): g is SteamGame => !!g?.display_name && (g.app_type === GAME || isNonSteam(g));
/** What Game Atlas itself wrote down of non-Steam games: the minutes played and when last, in ms. sessions.ts fills it. */
export const ownTimes = new Map<number, { minutes: number; at: number }>();
export const minutesOf = (g: SteamGame): number => Math.max(g.minutes_playtime_forever ?? 0, ownTimes.get(g.appid)?.minutes ?? 0);
/** In seconds, 0 for never. */
export const lastPlayed = (g: SteamGame): number => Math.max(g.rt_last_time_played ?? 0, Math.floor((ownTimes.get(g.appid)?.at ?? 0) / 1000));
/** Steam leaves `installed` out for a game that isn't, so only true counts. This device's own record goes before the general one. */
const marked = (g: SteamGame): boolean => (g.local_per_client_data ? g.local_per_client_data.installed : g.installed) === true;
let onDisk: ReadonlySet<number> | null = null;
/** Goes by the library folders when no game at all has the mark: Steam then keeps it somewhere else. */
export function goByFolders(all: Iterable<SteamGame>, folders: ReadonlySet<number>): void {
  onDisk = folders.size && ![...all].some((g) => !isNonSteam(g) && marked(g)) ? folders : null;
}
/** Games that went from the library folders: Steam takes their mark away only later. */
export const gone = new Set<number>();
export const isInstalled = (g: SteamGame): boolean => (isNonSteam(g) || (onDisk ? onDisk.has(g.appid) : marked(g) && !gone.has(g.appid)));
const recent = (g: SteamGame): number => Math.max(g.rt_last_time_played_or_installed ?? 0, lastPlayed(g)) || (isNonSteam(g) ? g.rt_purchased_time ?? 0 : 0);

/** Installed games, the last played or installed first. */
export function recentGames(all: Iterable<SteamGame>, max = ROW): SteamGame[] {
  return [...all].filter((g) => isShown(g) && isInstalled(g)).sort((a, b) => recent(b) - recent(a)).slice(0, max);
}

export function gameId(g: SteamGame): string {
  const id = g.GetGameID?.() || g.gameid;
  return id || (isNonSteam(g) ? String((BigInt(g.appid >>> 0) << 32n) | 0x02000000n) : String(g.appid)); // how Steam numbers a non-Steam one
}

/** The game to focus: the one focused last if it's still there, else the first. */
export function focusIndex(games: SteamGame[], appid: number | null): number {
  return Math.max(0, games.findIndex((g) => g.appid === appid));
}

/** "950", "1.2k", "34k", "1.5m". Rounded down, so it never says more than there is. */
export function short(n: number): string {
  if (n < 1000) return String(Math.floor(n));
  const [value, unit] = n < 1_000_000 ? [n / 1000, 'k'] : [n / 1_000_000, 'm'];
  return `${value < 100 ? Math.floor(value * 10) / 10 : Math.floor(value)}${unit}`;
}

/** "45 min", "9.5 h", "41 h", "1.2k h". */
export const hours = (minutes: number): string => {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 600) return `${(minutes / 60).toFixed(1).replace(/\.0$/, '')} h`;
  return `${short(Math.round(minutes / 60))} h`;
};

/** The time played in all, or that it hasn't been. Empty when Steam knows of a session but not how long. */
export const timePlayed = (g: SteamGame): string =>
  (minutesOf(g) ? hours(minutesOf(g)) : lastPlayed(g) ? '' : 'Not played yet');

/** "today", "yesterday", "12 days ago", "in October", "in October 2024". */
export function when(at: number, now = Date.now()): string {
  const day = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
  const days = day(now) - day(at);
  if (days < 30) return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
  const date = new Date(at);
  return `in ${date.toLocaleDateString(undefined, { month: 'long', ...(days > 330 ? { year: 'numeric' } : {}) })}`;
}

/** "just now", "5 h ago", then as `when`. A clock that was set back counts as just now. */
export function since(at: number, now = Date.now()): string {
  const hours = Math.floor((now - at) / 3_600_000);
  return hours < 1 ? 'just now' : hours < 24 ? `${hours} h ago` : when(at, now);
}

/** "today", "2d", "5mo", "3y". */
export function age(at: number, now = Date.now()): string {
  const day = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000; };
  const days = day(now) - day(at);
  return days <= 0 ? 'today' : days < 30 ? `${days}d` : days < 365 ? `${Math.floor(days / 30.5) || 1}mo` : `${Math.floor(days / 365)}y`;
}

// Steam's most common tags that say what kind of game it is, rather than how it's played or who made it.
const GENRES = new Set([19, 21, 122, 9, 599, 701, 699, 1664, 1667, 597, 1625, 1743, 1774, 1716, 1662, 3799, 42804, 4231, 1677, 113 /* Free to Play */]);
/** The first of a game's tags that is a genre. */
export const genreOf = (tags: number[] | undefined): number | undefined => tags?.find((t) => GENRES.has(t) && t !== 113);
const [STORY_RICH, EXPLORATION] = [1742, 3834];
/** For a badge. Without a genre, what else says something about a game. */
export const badgeOf = (tags: number[] | undefined): number | undefined => genreOf(tags) ?? tags?.find((t) => t === STORY_RICH || t === EXPLORATION) ?? tags?.[0];
export const genreTag = (g: SteamGame): number | undefined => genreOf(g.store_tag);

/** The Library's genres in the order of its row, each with the tags it stands for; the first one names it. */
const SHELVES: number[][] = [[19], [21], [122, 4231], [9], [599], [1664], [1774], [699], [701], [1667], [597], [1625], [1743], [1716, 42804], [1662], [3799], [1677]];
const isOf = (tags: number[], g: SteamGame): boolean => !!g.store_tag?.some((t) => tags.includes(t));
/** The genres there are games of; when that's too many, those with the most games. */
export function genresOf(games: SteamGame[], max = 11): number[] {
  const owned = SHELVES.map((tags) => ({ id: tags[0], n: games.filter((g) => isOf(tags, g)).length })).filter((s) => s.n);
  const most = new Set([...owned].sort((a, b) => b.n - a.n).slice(0, max));
  return owned.filter((s) => most.has(s)).map((s) => s.id);
}
/** A game is under every genre it has. */
export const ofGenre = (games: SteamGame[], id: number): SteamGame[] => {
  const tags = SHELVES.find((s) => s[0] === id) ?? [id];
  return games.filter((g) => isOf(tags, g));
};

/** Steam's short description as plain text. */
export function plain(text: string | null | undefined): string {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return (text ?? '').replace(/<[^>]*>|\[\/?\w+[^\]]*\]/g, ' ')
    .replace(/&(#\d+|\w+);/g, (all, e: string) => (e[0] === '#' ? String.fromCodePoint(Math.min(+e.slice(1) || 32, 0x10ffff)) : named[e] ?? all))
    .replace(/\s+/g, ' ').trim();
}

// ---- Library ----

// EDisplayStatus: Updating, UpdatePaused, UpdateQueued, UpdateRequired, UpdateDisabled, UpdateFailed
const UPDATE = new Set([6, 18, 19, 20, 21, 39]);
export const hasUpdate = (g: SteamGame): boolean => isInstalled(g) && UPDATE.has(g.local_per_client_data?.display_status ?? 0);

/** Wall of Fame and Stage Left: every installed game, the played ones first by when, then the rest A to Z. */
export function wallGames(all: Iterable<SteamGame>): SteamGame[] {
  const games = [...all].filter((g) => isShown(g) && isInstalled(g));
  const played = games.filter(lastPlayed);
  return [...played.sort((a, b) => lastPlayed(b) - lastPlayed(a)), ...games.filter((g) => !lastPlayed(g)).sort(byName)];
}

export interface Collection { id: string; name: string; games: SteamGame[] }

const byName = (a: SteamGame, b: SteamGame) => (a.sort_as || a.display_name).localeCompare(b.sort_as || b.display_name, undefined, { numeric: true });

/** The Library's categories: All, Installed, Updates when there is one, Favourites, then the player's own collections. */
export function categories(all: SteamGame[], favourites: SteamGame[], own: Collection[], removed: ReadonlySet<number>): Collection[] {
  const sorted = (list: SteamGame[]) => list.filter(isShown).sort(byName);
  const games = sorted(all);
  const updates = games.filter(hasUpdate);
  return [
    { id: 'all', name: 'All games', games },
    { id: 'installed', name: 'Installed', games: games.filter((g) => isInstalled(g) || removed.has(g.appid)) },
    ...(updates.length ? [{ id: 'updates', name: 'Updates', games: updates }] : []),
    { id: 'favourites', name: 'Favourites', games: sorted(favourites) },
    ...own.map((c) => ({ ...c, games: sorted(c.games) })).filter((c) => c.games.length),
  ];
}

const BEATEN = /^\W*(beaten|completed|finished)\W*$/i;
/**
 * Steam doesn't record that a game was beaten. It counts as beaten when the player put it in a collection of their own called
 * Beaten, Completed or Finished, or earned all its achievements.
 */
export function beatenGames(own: Collection[]): Set<number> {
  return new Set(own.filter((c) => BEATEN.test(c.name)).flatMap((c) => c.games.map((g) => g.appid)));
}

/** The rows of the grid to draw: those on screen with some to spare, and always the focused one, so focus is never lost. */
export function rowsToDraw(rows: number, first: number, visible: number, focused: number, spare = 3): number[] {
  const list: number[] = [];
  for (let r = Math.max(0, first - spare); r < Math.min(rows, first + visible + spare); r++) list.push(r);
  for (const r of [focused - 1, focused, focused + 1]) if (r >= 0 && r < rows && !list.includes(r)) list.push(r);
  return list.sort((a, b) => a - b);
}
