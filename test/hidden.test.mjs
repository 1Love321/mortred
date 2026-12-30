// Non-Steam games on Home and in the Library, and games hidden from Home.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { $, act, app, calls, diagnostics, leaveHome, openHome, openLibrary, openYou, resetSteam, say, start, steam, stop, tiles, wait } from './steam.mjs';

const OWN = 3_123_456_789; // as Steam numbers a non-Steam game
const GAME_ID = '13415144759257726976';
const never = { rt_last_time_played: 0, minutes_playtime_forever: 0 };
/** `more`: what Steam records. By default nothing but the name. */
const mine = (appid = OWN, more = {}) => app(appid, 0, { ...never, app_type: 1073741824, gameid: undefined, local_per_client_data: undefined, display_name: 'Pixel Forge', ...more });
const later = globalThis.setTimeout;
const realNow = Date.now;
const mono = performance.now.bind(performance);
const onError = console.error;
let plugin = null;
let apps = [];
/** Every address asked for, by us or by a picture. */
let sent = [];
const layouts = ['shelf', 'footlights', 'wall', 'stage'];
const setup = (s) => localStorage.setItem('game-atlas.settings', JSON.stringify(s));
const kept = () => JSON.parse(localStorage.getItem('game-atlas.settings')).offHome.map((h) => h.appid);
const names = () => tiles().map((t) => t.getAttribute('aria-label'));
const focused = () => document.activeElement.getAttribute('aria-label');
const folder = (ids, more = {}) => ({ strFolderPath: '/home', bIsMounted: true, vecApps: ids.map((nAppID) => ({ nAppID })), ...more });
const card = (ids, bIsMounted = true) => folder(ids, { strFolderPath: '/card', bIsMounted });
const choose = async (i, name) => {
  await act(() => tiles()[i].focus());
  await act(() => tiles()[i].menu({ currentTarget: null }));
  await act(async () => steam.menu.find((m) => m.name === name).pick());
  await wait(30);
};
const run = async () => { plugin = await start(); };
const again = async () => { await stop(plugin); await run(); };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('game-atlas.update-check', String(Date.now()));
  globalThis.setTimeout = (f, ms, ...a) => later(f, ms === 1000 ? 5 : ms === 100 ? 10 : ms, ...a);
  console.error = () => {};
  sent = [];
  globalThis.fetch = async (u) => { sent.push(String(u?.url ?? u)); throw new Error('offline'); };
  Object.assign(steam, { menu: null, noWindows: false, folders: [folder([1, 2, 3, 4])], deckyFetch: async (u) => { sent.push(String(u)); return { ok: true, status: 200, json: async () => ({}), text: async () => '' }; } });
  apps = [1, 2, 3, 4].map((id) => app(id, id));
  resetSteam(apps);
  window.SteamClient.URL = { ExecuteSteamURL: () => {} };
});
afterEach(async () => {
  await steam.close?.(); steam.close = null;
  if (plugin) await stop(plugin);
  plugin = null;
  Date.now = realNow; performance.now = mono; globalThis.setTimeout = later; console.error = onError; steam.folders = [];
});

// ---- Non-Steam games ----
for (const layout of layouts) {
  test(`${layout}: a non-Steam game shows by when it was played, and starts`, async () => {
    setup({ layout });
    apps.push(mine(OWN, { rt_last_time_played: apps[1].rt_last_time_played + 60 }));
    await run();
    await openHome();
    assert.deepEqual(names(), ['Game 1', 'Pixel Forge', 'Game 2', 'Game 3', 'Game 4']);
    await act(() => tiles()[1].focus());
    assert.match($('.ga-facts').textContent, /Non-Steam/);
    if (layout !== 'wall') {
      assert.equal($('.ga-text').textContent, 'Added to Steam by you.');
      assert.match($('.ga-when').textContent, /^Last played (yesterday|2 days ago)$/);
    }
    await act(() => tiles()[1].click());
    assert.deepEqual(calls, [['run', GAME_ID, '', -1, 100]]);
  });
}

test("kept apart from Steam's games, not in its folders, and hidden in Steam: only the one that isn't hidden there, once", async () => {
  apps.length = 0;
  apps.push(app(1, 1, { local_per_client_data: { installed: false } })); // Steam marks none: the folders tell
  const [a, b] = [mine(), mine(OWN + 1, { display_name: 'Secret' })];
  window.collectionStore.deckDesktopApps = { visibleApps: [a] };
  window.appStore.allApps = [...apps, a, b];
  window.collectionStore.BIsHidden = (id) => id === b.appid;
  await run();
  await openHome();
  await wait(10);
  assert.deepEqual(names().sort(), ['Game 1', 'Pixel Forge']);
});

test('it is in the Library, and plays from there', async () => {
  apps.push(mine());
  await run();
  await openLibrary();
  assert.ok(names().includes('Pixel Forge'));
  await act(() => tiles()[names().indexOf('Pixel Forge')].click());
  assert.deepEqual(calls, [['run', GAME_ID, '', -1, 100]]);
});

test('nothing asked of the web has its number or name, and only pictures on the device are tried', async () => {
  setup({ layout: 'stage' });
  apps.push(mine(OWN, { rt_last_time_played: apps[0].rt_last_time_played + 60, minutes_playtime_forever: 6000 }));
  const asked = [];
  window.SteamClient.Apps.GetMyAchievementsForApp = async (id) => { asked.push(String(id)); return {}; };
  window.appDetailsStore.RequestDescriptionsData = async (id) => { asked.push(String(id)); };
  const web = (g) => `https://shared.akamai.steamstatic.com/x/${g.appid}/a.jpg`;
  Object.assign(window.appStore, { GetVerticalCapsuleURLForApp: web, GetCustomVerticalCapsuleURLs: (g) => [`/customimages/${g.appid}p.png`], GetCustomHeroImageURLs: (g) => [web(g)], GetCustomLogoImageURLs: (g) => [web(g)] });
  const src = Object.getOwnPropertyDescriptor(window.HTMLImageElement.prototype, 'src');
  Object.defineProperty(window.HTMLImageElement.prototype, 'src', { configurable: true, get: src.get, set(v) { sent.push(String(v)); src.set.call(this, v); } });
  const set = window.Element.prototype.setAttribute;
  window.Element.prototype.setAttribute = function (k, v) { if (k === 'src') sent.push(String(v)); return set.call(this, k, v); };
  try {
    await run();
    await openHome();
    await act(() => tiles()[0].focus());
    assert.equal(focused(), 'Pixel Forge');
    await wait(1500);
    for (let i = 0; i < 4; i++) for (const img of document.querySelectorAll('img')) await act(() => img.dispatchEvent(new window.Event('error'))); // every address it has is tried
    await openYou();
    await wait(300);
    assert.ok(!names().includes('Pixel Forge'));
    assert.ok(!$('.ga-you').textContent.includes('Pixel Forge'));
  } finally { Object.defineProperty(window.HTMLImageElement.prototype, 'src', src); window.Element.prototype.setAttribute = set; }
  assert.ok(sent.some((u) => u.includes('api.steampowered.com'))); // the check sees what is asked
  assert.ok(sent.some((u) => u.includes(`steamloopback.host/customimages/${OWN}`)));
  const out = sent.filter((u) => /^https?:/.test(u) && !u.startsWith('https://steamloopback.host/'));
  assert.deepEqual(out.filter((u) => u.includes(OWN) || /pixel/i.test(decodeURIComponent(u))), []);
  assert.ok(!asked.includes(String(OWN)));
});

test('play is timed by us, without the time asleep, and outlives a restart', async () => {
  setup({ layout: 'stage' });
  apps.push(mine());
  await run();
  await openHome();
  await act(() => tiles().at(-1).click()); // from our Home: Steam's notice has no number in it
  const [day, awake] = [realNow(), mono()];
  await say('life', { unAppID: 0, nInstanceID: 7, bRunning: true });
  await wait(60); // Steam doesn't say what's running either
  Date.now = () => day + 180 * 60_000;
  performance.now = () => awake + 60 * 60_000; // two of the three hours asleep
  await say('life', { unAppID: 0, nInstanceID: 7, bRunning: false });
  await wait(1700);
  assert.equal(names()[0], 'Pixel Forge'); // played last, though Steam doesn't say so
  await act(() => tiles()[0].focus());
  assert.match($('.ga-facts').textContent, /^1 h/);
  assert.equal($('.ga-when').textContent, 'Last played today');
  assert.match(diagnostics(), /last session: non-Steam: 180 min by the clock, 60 awake/);
  await again();
  await openHome();
  await act(() => tiles()[names().indexOf('Pixel Forge')].focus());
  assert.match($('.ga-facts').textContent, /^1 h/);
  assert.match($('.ga-week').textContent, /1 h/);
});

test('one started elsewhere is found by what Steam says is running; one Steam names is taken at its word', async () => {
  apps.push(mine(), mine(OWN + 1, { display_name: 'Other' }));
  const told = [];
  steam.backend = async (name, id) => { if (name === 'playing') told.push(id); };
  window.SteamUIStore = { RunningApps: [] };
  try {
    await run();
    await say('life', { unAppID: 0, nInstanceID: 1, bRunning: true });
    window.SteamUIStore.RunningApps = [apps.at(-1)]; // a moment later
    await wait(40);
    assert.equal(told.at(-1), OWN + 1);
    await say('life', { unAppID: 0, nInstanceID: 1, bRunning: false });
    window.SteamUIStore.RunningApps = [];
    await wait(10);
    assert.equal(told.at(-1), 0);
    await say('life', { unAppID: OWN, nInstanceID: 2, bRunning: true });
    assert.equal(told.at(-1), OWN);
  } finally { delete window.SteamUIStore; steam.backend = undefined; }
});

test('our short menu has no Uninstall for it', async () => {
  apps.push(mine());
  await run();
  await openHome();
  await act(() => tiles().at(-1).menu({ currentTarget: null }));
  assert.deepEqual(steam.menu.map((m) => m.name), ['Play', 'Game page', 'Add to favourites', 'Hide from Home', 'Properties']);
});

// ---- Hide from Home ----
for (const layout of layouts) {
  test(`${layout}: a hidden game goes, its neighbour has the focus, and it stays hidden after a restart`, async () => {
    setup({ layout });
    apps.push(mine(OWN, { rt_last_time_played: 5 }));
    await run();
    await openHome();
    await choose(1, 'Hide from Home');
    assert.deepEqual(names(), ['Game 1', 'Game 3', 'Game 4', 'Pixel Forge']);
    assert.equal(focused(), 'Game 3');
    await choose(3, 'Hide from Home'); // the last one: the one before it
    assert.equal(focused(), 'Game 4');
    await again();
    await openHome();
    assert.deepEqual(names(), ['Game 1', 'Game 3', 'Game 4']);
    await openLibrary();
    assert.equal(names().length, 5);
    await choose(names().indexOf('Game 2'), 'Show on Home');
    await openHome();
    assert.deepEqual(names(), ['Game 1', 'Game 2', 'Game 3', 'Game 4']);
  });
}

test('For You: it goes from its rows and cards, and not from what is Not for me', async () => {
  apps.push(app(5, 0, never), app(6, 0, { ...never, rt_purchased_time: 9 }), app(7, 0, { ...never, rt_purchased_time: 5 }));
  Object.assign(apps[0], { minutes_playtime_last_two_weeks: 300, minutes_playtime_forever: 900 });
  steam.folders = [folder([1, 2, 3, 4, 5, 6, 7])];
  await run();
  await openYou();
  assert.deepEqual(names(), ['Game 6', 'Game 7', 'Game 5']);
  assert.match($('.ga-cards').textContent, /Game 1/);
  await choose(1, 'Hide from Home');
  assert.deepEqual(names(), ['Game 6', 'Game 5']);
  assert.equal(focused(), 'Game 5');
  const most = $('.ga-cards .ga-card');
  await act(() => most.focus());
  await act(() => most.menu({ currentTarget: null }));
  await act(async () => steam.menu.find((m) => m.name === 'Hide from Home').pick());
  await wait(30);
  assert.ok(!$('.ga-you').textContent.includes('Game 1'));
  assert.ok($('.ga-you').contains(document.activeElement));
  assert.deepEqual(JSON.parse(localStorage.getItem('game-atlas.settings')).hidden, []);
});

test("the choice is in Steam's own menu too, also as Steam draws it again; a menu made in another way stays as it was", async () => {
  const { createElement, Component } = globalThis.SP_REACT;
  let redraw;
  const item = (key, name, onSelected) => createElement('button', { key, onSelected }, name);
  const list = () => [null, item('play', 'Play'), item('fav', 'Favourite', function x() { return 'SetAppsAsFavorite'; }), item('props', 'Properties', function y() { return 'AppProperties'; })];
  const make = (draw) => class LibraryMenu extends Component {
    render() { // as Steam's: from the first drawing on, the menu has its own way to draw
      const mine = () => { redraw = () => this.forceUpdate(); return draw(this.props); };
      this.render = mine;
      return mine();
    }
  };
  const open = async (Inner) => {
    steam.modules = [{ css: () => 'e().LibraryContextMenu', w: (e) => createElement(Inner, { ...e, navigator: 'nav' }) }];
    await run();
    await openHome();
    await act(() => tiles()[0].menu({ currentTarget: null }));
    const { createRoot } = await import('react-dom/client');
    const el = document.body.appendChild(document.createElement('div'));
    const root = createRoot(el, { onCaughtError() {} });
    await act(async () => root.render(steam.shown));
    return { el, close: async () => { await act(async () => root.unmount()); el.remove(); await stop(plugin); plugin = null; } };
  };
  try {
    const good = await open(make(() => createElement('menu', null, list())));
    const texts = () => [...good.el.querySelectorAll('button')].map((b) => b.textContent);
    assert.deepEqual(texts(), ['Play', 'Favourite', 'Hide from Home', 'Properties']);
    await act(async () => redraw());
    assert.deepEqual(texts(), ['Play', 'Favourite', 'Hide from Home', 'Properties']);
    await act(async () => good.el.querySelectorAll('button')[2].click());
    await wait(30);
    assert.deepEqual(names(), ['Game 2', 'Game 3', 'Game 4']);
    await good.close();
    const odd = await open(make(() => createElement('i', null)));
    assert.equal(odd.el.innerHTML, '<i></i>');
    await odd.close();
  } finally { delete steam.modules; }
});

test("a non-Steam game removed in Steam's menu leaves Home, and its neighbour has the focus", async () => {
  const { createElement } = globalThis.SP_REACT;
  class Inner { render() { return 'LibraryContextMenu'; } }
  steam.modules = [{ css: () => 'e().LibraryContextMenu', w: (e) => createElement(Inner, { ...e, navigator: 'nav' }) }];
  apps.push(mine());
  try {
    await run();
    await openHome();
    await act(() => tiles().at(-1).focus());
    await act(() => tiles().at(-1).menu({ currentTarget: null }));
    await wait(30);
    assert.equal(names().length, 5);
    apps.pop();
    await wait(60);
    assert.deepEqual(names(), ['Game 1', 'Game 2', 'Game 3', 'Game 4']);
    assert.equal(focused(), 'Game 4');
  } finally { delete steam.modules; }
});

// ---- The window ----
const rows = () => [...document.querySelectorAll('#window .ga-hiddenrow')];
const openWindow = async () => { await act(() => [...document.querySelectorAll('#panel button')].find((b) => b.textContent === 'Hidden games').click()); };

test('the window shows each hidden game again, or all of them, and the focus goes to the next row', async () => {
  apps.push(mine());
  setup({ offHome: [{ appid: 1 }, { appid: 2 }, { appid: 3 }, { appid: OWN }, { appid: 99 }, 'odd'] });
  await run();
  await openWindow();
  assert.deepEqual(rows().map((r) => [...r.querySelectorAll('.ga-hiddenrow > div > span')].map((s) => s.textContent).join()), ['Pixel Forge,Non-Steam', 'Game 3,Steam', 'Game 2,Steam', 'Game 1,Steam']);
  assert.match(focused(), /Pixel Forge/);
  await act(() => rows()[0].click());
  assert.match(focused(), /Game 3/);
  await act(() => rows()[2].focus());
  await act(() => rows()[2].click()); // the last row: the one before it
  assert.match(focused(), /Game 2/);
  await act(() => $('#window .ga-showall').click());
  assert.match($('#window').textContent, /^Hidden gamesNothing hidden\. Press ☰ on a game and choose Hide from Home\.$/);
  assert.ok(document.activeElement.classList.contains('ga-note-card'));
  assert.deepEqual(kept(), []);
  await openHome();
  assert.equal(names().length, 5);
});

/** The looks, a while apart. */
const looks = async (n = 2) => { for (let i = 0; i < n; i++) { const at = Date.now(); await say('folders'); await wait(5); Date.now = () => at + 5_000; } };

test('uninstalled, it is off the list, and installed again it is on Home', async () => {
  setup({ offHome: [{ appid: 2 }] });
  await run();
  await wait(5);
  steam.folders = [folder([1, 3, 4])];
  await looks(1);
  assert.deepEqual(kept(), [2]); // Steam's list can be short for a moment
  await looks(1);
  assert.deepEqual(kept(), []);
  steam.folders = [folder([1, 2, 3, 4])];
  await looks(1);
  await openHome();
  assert.equal(names().length, 4);
});

test('an SD card out, for a while or over a restart, changes nothing; nor does a library that is still loading', async () => {
  steam.folders = [folder([1, 3, 4]), card([2])];
  await run();
  await wait(5);
  await openHome();
  await choose(1, 'Hide from Home');
  await leaveHome();
  for (const now of [[folder([1, 3, 4]), card([2], false)], [folder([1, 3, 4])]]) {
    steam.folders = now;
    await looks(3);
    assert.deepEqual(kept(), [2]);
    await again();
    await looks(3);
    assert.deepEqual(kept(), [2]);
  }
  window.appStore.allApps = [];
  steam.folders = [folder([1]), card([9])];
  await looks(3);
  assert.deepEqual(kept(), [2]);
  window.appStore.allApps = apps;
  steam.folders = [folder([1, 3, 4]), card([2])];
  await looks(3);
  assert.deepEqual(kept(), [2]);
  steam.folders = [folder([1, 3, 4]), card([])]; // the only one on the card, uninstalled
  await looks(3);
  assert.deepEqual(kept(), []);
});

test('uninstalled while the plugin was away: found out from the folder it was in', async () => {
  setup({ offHome: [{ appid: 2, folder: '/home' }, { appid: 3 }] });
  steam.folders = [folder([1, 4])];
  await run();
  await looks(3);
  assert.deepEqual(kept(), [3]); // not known where that one was, so it could be on a card
});

test('a non-Steam game removed from Steam is off the list, but not while Steam may still be adding them', async () => {
  setup({ offHome: [{ appid: OWN }] });
  const game = mine();
  await run();
  await looks(3);
  assert.deepEqual(kept(), [OWN]);
  apps.push(game);
  await looks(1);
  apps.pop();
  await looks(3);
  assert.deepEqual(kept(), []);
});
