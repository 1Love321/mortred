import { Focusable } from '@decky/ui';
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { rowsToDraw, type SteamGame } from './games';
import { MAINTAIN_X, PREFERRED_CHILD, Tile, useLive, type TileProps } from './parts';
import { mostlySquare } from './shapes';
import type { TileSize } from './settings';
import { Live } from './steam';

export interface GridShape { columns: number; left: number; gapX: number; gapY: number; ratio: number; pad: number; /** Tiles that all fit stand in the middle. */ centred?: boolean }
/** Numbers of the 1920 × 1200 mockup, as are those in the styles. */
const wall = (columns: number): GridShape => ({ columns, left: 240, gapX: 24, gapY: 24, ratio: 1.5, pad: 36 });
const stage = (columns: number): GridShape => ({ columns, left: 827, gapX: 24, gapY: 24, ratio: 1.502, pad: 64, centred: true });
/** Wall of Fame and the Library. */
export const WALL: Record<TileSize, GridShape> = { large: wall(6), medium: wall(8), small: wall(10) };
export const STAGE: Record<TileSize, GridShape> = { large: stage(4), medium: stage(5), small: stage(6) };
const RIGHT = 66;
/** The fades where tiles are cut off. */
const FADES = [56, 96];

/** Kept free above and below tiles that all fit, for the selected one's glow. */
const ROOM = 36;

/** How many whole rows of Stage Left fit on the screen; 0 until it has been on screen. */
export const rowsThatFit = new Live(0);
export function wholeRows(m: { stepY: number; gapY: number; room: number }, height: number): number {
  return Math.max(1, Math.floor((height - 2 * m.room + m.gapY) / m.stepY));
}

/** Tile sizes on a page this large: the width left beside the sidebar is always filled. */
export function measure(shape: GridShape, width: number, height: number, square = false) {
  const ratio = square ? 1 : shape.ratio;
  const u = Math.min(width / 1920, height / 1200);
  const [left, gapX] = [shape.left * u, shape.gapX * u];
  const w = Math.max(1, (width - left - RIGHT * u - gapX * (shape.columns - 1)) / shape.columns);
  return { left, width: w, height: w * ratio, stepX: w + gapX, stepY: w * ratio + shape.gapY * u, gapY: shape.gapY * u, room: ROOM * u, pad: shape.pad * u, fades: FADES.map((n) => n * u) };
}

/** A grid of posters that draws only the rows near the screen, for libraries of any size. */
export function Grid({ games, shape, square: always = false, start, grab, isAway, tag, empty, onFocusGame, label, onA, onX }: {
  /** Square tiles whatever the artwork, cut to fit; otherwise square when most artwork is. */
  square?: boolean;
  games: SteamGame[]; shape: GridShape; start: number; grab: boolean; empty: string;
  tag?(g: SteamGame): string | undefined;
  isAway?(g: SteamGame): boolean; label(g: SteamGame): string; onFocusGame(g: SteamGame): void; onA: TileProps['onA']; onX: TileProps['onX'];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0, page: 0, styled: false });
  const first = Math.min(start, games.length - 1); // there can be fewer than there were
  const [picked, setPicked] = useState(games[first]?.appid ?? null);
  const [inGrid, setInGrid] = useState(grab);
  const [top, setTop] = useState(0);
  const most = useLive(mostlySquare);
  const square = always || most;
  const { columns } = shape;
  const rows = Math.ceil(games.length / columns);
  const all = useMemo(() => measure(shape, size.width, size.page, square), [shape, size, square]);
  // Stage Left: tiles that all fit stand in the middle and don't scroll. One row is centred across too; a short last row is not, so up and down stay in their column.
  const fits = shape.centred && rows > 0 && rows <= wholeRows(all, size.height);
  const m = useMemo(() => (fits ? {
    ...all, pad: Math.max(0, (size.height - rows * all.stepY + all.gapY) / 2), left: all.left + (rows === 1 ? ((columns - games.length) * all.stepX) / 2 : 0),
  } : all), [all, fits, size, rows, games.length]);
  const at = Math.max(0, games.findIndex((g) => g.appid === picked));
  const row = Math.floor(at / columns);
  const goal = (r: number) => (r === 0 || fits ? 0 : Math.max(0, m.pad + r * m.stepY - (size.height - m.height) / 2));

  useLayoutEffect(() => {
    const el = box.current;
    const win = el?.ownerDocument.defaultView;
    if (!el || !win) return;
    const look = () => setSize((old) => {
      // Without our styles, which come after the first look, the box is only as tall as what's in it: that says nothing.
      const styled = win.getComputedStyle(el).overflowY === 'auto';
      const now = { width: el.clientWidth || win.innerWidth, height: (styled && el.clientHeight) || win.innerHeight, page: win.innerHeight, styled };
      return now.width === old.width && now.height === old.height && now.page === old.page && now.styled === old.styled ? old : now;
    });
    look();
    // The first time, our styles come only after this, and the text size changes the height too: keep watching.
    const watch = (win as any).ResizeObserver ? new (win as any).ResizeObserver(look) : null;
    watch?.observe(el);
    win.addEventListener('resize', look);
    return () => { watch?.disconnect(); win.removeEventListener('resize', look); };
  }, []);

  // The first row is whole until something is above it, and the last when nothing is below.
  const veil = () => {
    const el = box.current;
    if (!el) return;
    const rest = [el.scrollTop, el.scrollHeight - el.clientHeight - el.scrollTop];
    ['--cut', '--end'].forEach((name, i) => el.style.setProperty(name, `${Math.round(Math.min(m.fades[i], Math.max(0, rest[i])))}px`));
  };
  useLayoutEffect(veil, [m, rows]);
  // Back where the player was, before anything is seen.
  useLayoutEffect(() => {
    if (!box.current || !size.width) return;
    box.current.scrollTop = goal(row);
    setTop(goal(row));
    veil();
    if (shape.centred && size.styled) rowsThatFit.set(wholeRows(all, size.height));
  }, [size, square, fits]);

  const focus = useCallback((g: SteamGame) => {
    onFocusGame(g);
    setPicked(g.appid);
    setInGrid(true);
    const r = Math.floor(games.indexOf(g) / columns);
    const el = box.current;
    if (!el || r < 0) return;
    // A glide starts over with every press, so with the D-pad held it falls behind: never let it be more than a row away.
    const by = goal(r) - el.scrollTop;
    if (Math.abs(by) > m.stepY) el.scrollTop = goal(r) - Math.sign(by) * m.stepY;
    el.scrollTo?.({ top: goal(r), behavior: 'smooth' });
  }, [games, m, size, onFocusGame]);
  const leave = (e: FocusEvent) => { if (e.relatedTarget && !box.current?.contains(e.relatedTarget as Node)) setInGrid(false); };

  const above = Math.floor(top / m.stepY);
  const draw = size.width ? rowsToDraw(rows, above, Math.ceil(size.height / m.stepY) + 1, row, columns > 6 ? 2 : 3) : []; // smaller tiles are more in a row: fewer rows to spare
  // A row number only changes twice or so per screen scrolled, so the grid isn't drawn again for every pixel.
  const scrolled = () => {
    const t = box.current?.scrollTop ?? 0;
    veil();
    if (Math.floor(t / m.stepY) !== above) setTop(t);
  };
  return (
    <div ref={box} className="ga-grid" onScroll={scrolled} onBlur={leave}>
      {!games.length && <div className="ga-empty">{empty}</div>}
      <Focusable flow-children="column" navEntryPreferPosition={PREFERRED_CHILD} style={{ position: 'relative', height: fits ? size.height : m.pad * 2 + rows * m.stepY }}>
        {draw.map((r) => (
          <Focusable key={r} className="ga-line" flow-children="row" navEntryPreferPosition={MAINTAIN_X} preferredFocus={r === row}
            style={{ top: m.pad + r * m.stepY, height: m.height }}>
            {games.slice(r * columns, (r + 1) * columns).map((g, c) => (
              <Tile key={g.appid} game={g} left={m.left + c * m.stepX} width={m.width} height={m.height} cell={always ? 'fill' : square ? 'square' : 'poster'}
                on={inGrid && g.appid === picked} preferred={g.appid === picked} grab={grab && r * columns + c === first} away={isAway?.(g)}
                aLabel={label(g)} tag={tag?.(g)} onFocusGame={focus} onA={onA} onX={onX} />
            ))}
          </Focusable>
        ))}
      </Focusable>
    </div>
  );
}
