import { Focusable } from '@decky/ui';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Buzz } from './Buzz';
import { askDevice, keptDevice, type Device } from './device';
import { TRIGGER_LEFT, TRIGGER_RIGHT, triggers, useLive, useSettings } from './parts';
import { since } from './games';
import { goTo } from './Rail';
import type { Played } from './recommend';
import { ComingUp, SaleBanner } from './SaleBanner';
import { settings } from './settings';
import { arrived, CHARTS, chartsAsked, chartsNow, likesAsked, likesFor, look as lookAtStore, salesAsked, salesNow, wishlistSays, type Chart, type Charts, type Like, type Sale } from './shop';
import { leaveSpot, useSpots } from './spots';
import { OnSale } from './StoreRows';
import { canPlay, loadPlayed, onGameClosed, removedGames } from './steam';
import { You } from './You';

/** In the order L2 and R2 step through them. */
const TABS = [
  ['deals', 'Deals', 'M19 5L5 19M7 9a2 2 0 1 0 0-4a2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4a2 2 0 0 0 0 4z'],
  ['buzz', 'Buzz', 'M12 3c1 4 6 5.5 6 11a6 6 0 0 1-12 0c0-2.5 1-4 2.5-5c0 2 1 3 2 3c0-4 0-6 1.5-9z'],
  ['you', 'You', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6'],
] as const;
/** Named in Steam's bottom bar, wherever the focus is on the page. */
const TRIGGERS = { [TRIGGER_LEFT]: 'Previous tab', [TRIGGER_RIGHT]: 'Next tab' };
type Tab = (typeof TABS)[number][0];
let lastTab: Tab = 'deals';

/** With when Steam told what shows, which can be older than what's kept by now. */
interface Store { sales: Sale[]; salesAt?: number; charts: Charts; chartsAt: Record<Chart, number | undefined>; likes: Like[] }
const readStore = (p: Played): Store => ({ sales: salesNow(), salesAt: salesAsked(), charts: chartsNow(), chartsAt: chartsAsked(), likes: likesFor(p) });
/** How old a tab is: of several, the oldest that shows. Your games and your device are read when it opens, so they need no word. */
function updated(tab: Tab, store: Store): string {
  const charts = CHARTS.filter((c) => store.charts[c].length).map((c) => store.chartsAt[c] ?? 0);
  const [what, at] = tab === 'deals' ? ['Wishlist prices', store.salesAt] : tab === 'buzz' ? ['Charts', charts.length ? Math.min(...charts) : 0]
    : ['Suggestions', store.likes.length ? likesAsked() : 0];
  return at ? `${what} updated ${since(at)}` : '';
}

function Deals({ store }: { store: Store }) {
  const spots = useSpots('deals', ['banner:it', ...store.sales.map((s) => `sales:${s.appid}`)], true);
  const [title, text] = store.sales.length ? ['', ''] : wishlistSays();
  return (
    <Focusable className="ga-deals" flow-children="column">
      <SaleBanner wishes={store.sales.length} grab={spots.start === 'banner:it'} onFocused={() => spots.seen('banner:it')} />
      <OnSale all={store.sales} spots={spots} otherwise={<><b>{title}</b><p>{text}</p></>} />
      <ComingUp />
    </Focusable>
  );
}

/** Three tabs, each on one screen. Only built when it's opened, so it costs Home nothing. */
export function ForYou() {
  const { hidden, offHome } = useSettings();
  const removed = useLive(removedGames);
  const [tab, setTab] = useState<Tab>(lastTab);
  const [again, look] = useState(0);
  useEffect(() => onGameClosed(() => look((n) => n + 1)), []);
  const played: Played = useMemo(() => ({ ...loadPlayed(), canPlay, hidden }), [hidden, offHome, removed, again]);
  const [device, setDevice] = useState<Device | null>(keptDevice);
  useEffect(() => {
    let here = true;
    void askDevice().then((d) => { if (here && d) setDevice((old) => (old && !again ? { ...d, games: old.games } : d)); }); // the list keeps its order while it's in use
    return () => { here = false; };
  }, [again]);
  // What the store told is taken once, on opening, so nothing moves while it's in use; only what was never there comes in when it does.
  const news = useLive(arrived);
  const [store, setStore] = useState(() => readStore(played));
  useEffect(() => { void lookAtStore(); }, []);
  useEffect(() => {
    if (!news) return;
    const now = readStore(played);
    setStore((old) => {
      const pick = <T,>(o: Record<Chart, T>, n: Record<Chart, T>) => Object.fromEntries(CHARTS.map((c) => [c, (old.charts[c].length ? o : n)[c]])) as Record<Chart, T>;
      const { sales, salesAt } = old.sales.length ? old : now;
      return { sales, salesAt, charts: pick(old.charts, now.charts), chartsAt: pick(old.chartsAt, now.chartsAt), likes: old.likes.length ? old.likes : now.likes };
    });
  }, [news]);
  /** Not for me: it goes from the row, and what comes next fills up the end. */
  const hide = useCallback((x: Like) => {
    const hidden = [...settings.get().hidden, { appid: x.appid, tags: x.tags }];
    const at = store.likes.findIndex((l) => l.appid === x.appid);
    leaveSpot('you', 'likes', (store.likes[at + 1] ?? store.likes[at - 1])?.appid);
    const stay = store.likes.filter((l) => l !== x);
    const more = likesFor({ ...played, hidden }).filter((m) => !stay.some((l) => l.appid === m.appid));
    setStore({ ...store, likes: [...stay, ...more].slice(0, store.likes.length) });
    settings.set({ hidden });
  }, [played, store]);

  /** Worked out on opening a tab, and when something new arrives. */
  const age = useMemo(() => updated(tab, store), [tab, store, news]);

  // Buzz and You are drawn anew when their games arrive. They take the focus then only if they had it: never from the sidebar.
  const el = useRef<HTMLDivElement>(null);
  const inside = useRef(true);
  useLayoutEffect(() => {
    const page = el.current!.ownerDocument;
    const see = () => { inside.current = !page.activeElement?.closest('.ga-rail'); };
    page.addEventListener('focusin', see);
    return () => page.removeEventListener('focusin', see);
  }, []);

  const show = (id: Tab) => { lastTab = id; inside.current = true; setTab(id); };
  const step = (by: number) => { const i = TABS.findIndex(([id]) => id === tab); show(TABS[(i + by + TABS.length) % TABS.length][0]); };
  return (
    <Focusable className="ga-foryou" onButtonDown={triggers(step)} actionDescriptionMap={TRIGGERS} onCancelButton={() => goTo('foryou', 'home')} onCancelActionDescription="Home">
      <div className="ga-tabs" ref={el}>
        <div role="tablist" aria-label="For You">
          {TABS.map(([id, name, path]) => (
            <span key={id} className={id === tab ? 'ga-tab ga-picked' : 'ga-tab'} role="tab" aria-label={name} aria-selected={id === tab} onClick={() => show(id)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
            </span>
          ))}
        </div>
        <span aria-hidden="true">{TABS.find(([id]) => id === tab)![1]}</span>
        {age && <span className="ga-updated">{age}</span>}
      </div>
      {tab === 'deals' && <Deals store={store} />}
      {tab === 'buzz' && <Buzz key={String(CHARTS.some((c) => store.charts[c].length))} charts={store.charts} take={inside.current} />}
      {tab === 'you' && <You played={played} device={device} likes={store.likes} onHide={hide} take={inside} />}
    </Focusable>
  );
}
