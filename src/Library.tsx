import { Focusable } from '@decky/ui';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { lastShown } from './Backdrop';
import { genresOf, isInstalled, ofGenre, type SteamGame } from './games';
import { ALL, GenreIcon } from './genres';
import { Grid, WALL } from './Grid';
import { PREFERRED_CHILD, Press, useBehind, useLive, useSame, useTiles } from './parts';
import { goTo } from './Rail';
import { installedApps, loadLibrary, menu, missingParts, onGameClosed, openGamePage, play, removedGames, tagName, uninstalls, type Library as Loaded } from './steam';

/** Where the player was, for coming back from a game or its page. */
const last = { category: 'all', genre: ALL, appid: null as number | null };

export function LibraryView({ library, removed }: { library: Loaded; removed: ReadonlySet<number> }) {
  const [category, setCategory] = useState(last.category);
  const [picked, setPicked] = useState(last.genre);
  /** The genre in focus; null while the focus is elsewhere. */
  const [over, setOver] = useState<number | null>(null);
  /** Counts the times the grid takes the focus: on opening, and on a new category. Picking a genre leaves it on the genre. */
  const [grabs, setGrabs] = useState(1);
  const all = library.categories;
  const now = all.find((c) => c.id === category) ?? all[0];
  // From all games, so the row stays the same whatever the category.
  const genres = useMemo(() => [ALL, ...genresOf(all[0].games)], [library]);
  const genre = genres.includes(picked) ? picked : ALL;
  const games = useMemo(() => (genre === ALL ? now.games : ofGenre(now.games, genre)), [now, genre]);
  const start = Math.max(0, games.findIndex((g) => g.appid === last.appid));

  const tiles = useTiles();
  // Tiles of another size make a new grid. It takes the focus if a game had it.
  const grabbing = useMemo(() => grabs > 0 || last.appid !== null, [grabs, tiles, now, genre]);

  /** The picture that was behind the page before, and it stays that. */
  const [behind] = useState(() => lastShown() ?? games[start] ?? null);
  useBehind(behind, true);

  // Uninstalled while in "Installed": the focus went with its tile, so the first one takes it.
  const left = useLive(uninstalls);
  const [before] = useState(left);
  useEffect(() => { if (left !== before && last.appid !== null && !games.some((g) => g.appid === last.appid)) { last.appid = null; setGrabs((n) => n + 1); } }, [left]);

  const show = (id: string) => {
    last.category = id;
    last.appid = null;
    setCategory(id);
    setGrabs((n) => n + 1);
  };
  /** A on Library in the sidebar, while in the Library: all categories in one menu. */
  const choose = (from: EventTarget | null) => { menu('Library', all.map((c) => ({ name: c.name, now: c === now, pick: () => show(c.id) })), from); };
  useSame(choose);
  const canStart = useCallback((g: SteamGame) => isInstalled(g) && !removed.has(g.appid), [removed]);
  const isAway = useCallback((g: SteamGame) => removed.has(g.appid), [removed]);
  const press = useCallback((g: SteamGame) => (canStart(g) ? play(g) : openGamePage(g)), [canStart]);
  const focused = useCallback((g: SteamGame) => { last.appid = g.appid; }, []);
  const pick = (id: number) => {
    if (id === genre) return;
    last.genre = id;
    last.appid = null;
    setPicked(id);
    setGrabs(0);
  };
  const name = (id: number) => (id === ALL ? 'All genres' : tagName(id));
  // With no game to go to, the picked genre takes the focus. It's made anew for that: only a new element can ask for it.
  const grab = !games.length && grabs > 0;
  return (
    <Focusable className={`ga-lib ga-${tiles}`} flow-children="column" onCancelButton={() => goTo('library', 'home')} onCancelActionDescription="Home">
      <div className="ga-kinds">
        <Focusable flow-children="row" navEntryPreferPosition={PREFERRED_CHILD}>
          {genres.map((id) => (
            <Press key={id === genre && grab ? `${id} ${grabs}` : id} className={id === genre ? 'ga-kind ga-picked' : 'ga-kind'} name={name(id)} label="Show"
              preferred={id === genre} grab={id === genre && grab} onPress={() => pick(id)}
              onFocused={() => setOver(id)} onLeft={() => setOver((o) => (o === id ? null : o))}><GenreIcon tag={id} /></Press>
          ))}
        </Focusable>
        <h1 className={now === all[0] ? 'ga-title' : 'ga-title ga-within'}>{now !== all[0] && <><span>{now.name}</span><i>·</i></>}<b>{name(over ?? genre)}</b></h1>
      </div>
      <Grid key={`${now.id} ${genre} ${grabs} ${tiles}`} games={games} shape={WALL[tiles]} start={start} grab={grabbing} isAway={isAway}
        label={(g) => (canStart(g) ? 'Play' : 'Game page')} onFocusGame={focused} onA={press} onX={openGamePage}
        empty={genre === ALL ? 'No games here.' : `No ${name(genre)} games here.`} />
    </Focusable>
  );
}

export const status = { seen: false, waiting: '' };

function read(removed: ReadonlySet<number>): Loaded | null {
  try {
    const missing = missingParts();
    const library = missing.length ? null : loadLibrary(removed);
    const any = !!library?.categories[0].games.length;
    status.waiting = missing.length ? `This version of Steam doesn't offer ${missing.join(', ')}.` : any ? '' : 'Steam lists no games yet.';
    return any ? library : null;
  } catch (e) {
    console.error('[Game Atlas] library', e);
    status.waiting = "Steam's game list couldn't be read.";
    return null;
  }
}

/** Every game, while the Library is `active`. Null when there's nothing to show: Steam's own is there then. */
export function useLibrary(active: boolean): { library: Loaded; removed: ReadonlySet<number> } | null {
  const removed = useLive(removedGames);
  const apps = useLive(installedApps);
  const left = useLive(uninstalls);
  const [again, look] = useState(0);
  const library = useMemo(() => (active ? read(removed) : null), [active, removed, again, apps, left]);
  if (active) status.seen = true;
  useEffect(() => (active ? onGameClosed(() => look((n) => n + 1)) : undefined), [active]);
  return library && { library, removed };
}
