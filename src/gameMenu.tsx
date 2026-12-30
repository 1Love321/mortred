import { fakeRenderComponent, findModuleByExport, Menu, MenuItem, showContextMenu } from '@decky/ui';
import { cloneElement, Component, isValidElement, type ComponentType, type ReactNode } from 'react';
import { isInstalled, isNonSteam, type SteamGame } from './games';
import { artworkPage, canPlay, isFavourite, isHidden, menu, openArtwork, openGamePage, openProperties, overview, play, removedGames, setFavourite, setHidden, uninstall, watchRemoval } from './steam';

type Choice = { name: string; pick(): void };
type SteamMenu = ComponentType<{ overview: unknown; client: string; launchSource: number }>;

/** For a bug report: which menu came up last. */
export let menuReport = 'not opened';
export const homeChoiceReport = (): string => added;

const source = (f: unknown) => (typeof f === 'function' ? Function.prototype.toString.call(f) : '');
/** Steam's menu failed when it was drawn: not tried again until a restart. */
let broken = false;
let found: SteamMenu | null = null;
let looks = 0;

interface Fit { menu: SteamMenu; score: number; changed: boolean }
/**
 * The menu Steam itself shows for a game on ☰. It has no public name: it's a small function that hands the page's navigator to the menu.
 * Others look like it, such as a collection's menu, so what each would draw is looked at too. The surest sign is that a plugin changed it:
 * SteamGridDB puts its "Change artwork" in this menu, and Decky marks what it changes.
 */
function look(e: any, near: boolean): Fit | null {
  const s = source(e);
  if (s.length > 3000 || !/navigator:/.test(s) || !/createElement|jsx/.test(s) || e.prototype?.isReactComponent) return null;
  let inner: any;
  // An error must not get out of here: Decky would leave Steam's React with its stand-in hooks, and Steam's screens would break.
  const safely = () => { try { return e({}); } catch { return null; } };
  try { inner = fakeRenderComponent?.(safely)?.type; } catch { /* only seen from outside, then */ }
  const changed = !!inner?.prototype?.render?.__deckyPatch;
  const its = source(inner);
  return { menu: e, changed, score: (changed ? 8 : 0) + (/LibraryContextMenu/.test(its) ? 4 : 0) + (near ? 2 : 0) + (/overview/.test(its) ? 1 : 0) };
}
function steamMenu(): SteamMenu | null {
  if (broken) return null;
  if (found || looks++ >= 10) return found;
  try {
    const mod = findModuleByExport?.((e: unknown) => /\.LibraryContextMenu\b/.test(source(e)));
    const near = new Set<unknown>(Object.values(mod ?? {}));
    const all = new Set<unknown>(near);
    findModuleByExport?.((e: unknown) => { if (typeof e === 'function') all.add(e); return false; });
    const fits = [...all].map((e) => look(e, near.has(e))).filter((f): f is Fit => !!f && f.score > 1).sort((a, b) => b.score - a.score);
    // With SteamGridDB there, a menu no plugin has changed isn't the one: ours has its choice then.
    const best = fits.find((f) => f.changed) ?? (artworkPage() ? undefined : fits[0]);
    missing = `${fits.length} alike`;
    found = best?.menu ?? null;
    foundChanged = !!best?.changed;
  } catch (e) { console.error('[Game Atlas] game menu', e); missing = 'error'; }
  return found;
}
let missing = '';
let foundChanged = false;

/** For an installed game, also one on an SD card that's out. A moment later: the menu then has gone, and the focus is back on the page. */
function homeChoice(g: SteamGame): Choice | null {
  const hidden = isHidden(g);
  if (!hidden && !isInstalled(g) && !removedGames.get().has(g.appid)) return null;
  return { name: hidden ? 'Show on Home' : 'Hide from Home', pick: () => { setTimeout(() => setHidden(g.appid, !hidden), 100); } };
}

let added = 'not drawn';
/** Steam's menu as it's about to be drawn, with our choice in it. Anything unexpected: exactly as it was. */
function withOurs(drawn: any, g: SteamGame): any {
  try {
    const ours = homeChoice(g);
    if (!ours) return drawn;
    const list = drawn?.props?.children;
    if (!MenuItem || !isValidElement(drawn) || list === undefined || typeof list === 'function') { added = 'no place for ours'; return drawn; }
    const all: any[] = Array.isArray(list) ? [...list] : [list];
    if (all.some((c) => c?.key === OURS)) return drawn;
    const does = (word: RegExp) => all.findIndex((c) => word.test(source(c?.props?.onSelected)));
    const [favourite, properties] = [does(/favou?rite/i), does(/AppProperties|AppSettingsDialog/)];
    all.splice(favourite >= 0 ? favourite + 1 : properties >= 0 ? properties : all.length, 0, <MenuItem key={OURS} onSelected={ours.pick}>{ours.name}</MenuItem>);
    added = favourite >= 0 ? 'after favourites' : properties >= 0 ? 'before properties' : 'at the end';
    return cloneElement(drawn, { children: all } as object);
  } catch (e) { console.error('[Game Atlas] game menu', e); added = 'failed'; return drawn; }
}
const OURS = 'game-atlas-home';
/** Steam's own menu, unchanged for everyone else, and one that differs from it only in our choice. */
const own = new WeakMap<object, any>();
function ourKind(Inner: any): any {
  if (typeof Inner !== 'function') return null;
  if (!own.has(Inner)) {
    own.set(Inner, Inner.prototype?.isReactComponent || Inner.prototype?.render
      ? class extends Inner {
        render() {
          const drawn = super.render();
          // Steam's way of following changes puts another `render` on the menu as it's first drawn.
          if (Object.prototype.hasOwnProperty.call(this, 'render')) {
            const theirs = this.render;
            this.render = () => withOurs(theirs.call(this), this.props.overview);
          }
          return withOurs(drawn, this.props.overview);
        }
      }
      : (p: any) => withOurs(Inner(p), p.overview));
  }
  return own.get(Inner);
}
/** Theirs only hands the page's navigator on to the menu, so it can be asked for that here. */
function Ours({ menu: Theirs, ...props }: { menu: SteamMenu; overview: unknown; client: string; launchSource: number }) {
  const drawn: any = (Theirs as any)(props);
  const Kind = isValidElement(drawn) ? ourKind(drawn.type) : null;
  if (!Kind) { added = 'no place for ours'; return drawn; }
  return <Kind key={drawn.key} {...drawn.props} />;
}

/** Without Steam's menu: the things it's opened for most. */
function ownChoices(g: SteamGame): Choice[] {
  const favourite = isFavourite(g);
  const home = homeChoice(g);
  return [
    ...(canPlay(g) ? [{ name: 'Play', pick: () => play(g) }] : []),
    { name: 'Game page', pick: () => openGamePage(g) },
    { name: favourite ? 'Remove from favourites' : 'Add to favourites', pick: () => setFavourite(g, !favourite) },
    ...(home ? [home] : []),
    ...(artworkPage() ? [{ name: 'Change artwork', pick: () => openArtwork(g) }] : []),
    { name: 'Properties', pick: () => openProperties(g) },
    ...(isInstalled(g) && !isNonSteam(g) ? [{ name: 'Uninstall', pick: () => void uninstall(g) }] : []), // Steam asks first
  ];
}

/** Steam's menu needs something we don't give it after an update: ours takes its place. */
class OrOurs extends Component<{ game: SteamGame; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    console.error('[Game Atlas] game menu', error);
    menuReport = `ours, after ${String(error?.message ?? error).slice(0, 80)}`;
    broken = true;
  }
  render() {
    if (!this.state.failed) return this.props.children;
    const { game } = this.props;
    return <Menu label={game.display_name}>{ownChoices(game).map((c) => <MenuItem key={c.name} onSelected={c.pick}>{c.name}</MenuItem>)}</Menu>;
  }
}

/** ☰ on a game, as in Steam's own library. */
export function openGameMenu(g: SteamGame, from: EventTarget | null): void {
  const Theirs = steamMenu();
  if (Theirs && showContextMenu) {
    try {
      menuReport = `Steam's, ${foundChanged ? 'changed by a plugin' : 'as it is'}`;
      showContextMenu(<OrOurs game={g}><Ours menu={Theirs} overview={overview(g)} client="mostavailable" launchSource={100} /></OrOurs>, from ?? undefined);
      if (isNonSteam(g)) void watchRemoval(g);
      return;
    } catch (e) { console.error('[Game Atlas] game menu', e); }
  }
  if (!broken) menuReport = `ours (${missing}${artworkPage() ? ', with artwork' : ''})`;
  if (!menu(g.display_name, ownChoices(g), from)) openGamePage(g);
}
