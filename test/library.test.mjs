// The Library, the settings and the updates of the built plugin, in a stand-in for Steam.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { $, act, app, calls, leaveHome, openHome, openLibrary, patchCount, resetSteam, say, start, steam, steamHome, stop, tiles, wait, diagnostics } from './steam.mjs';
import { builds } from '../builds.mjs';

let plugin = null;
const onError = console.error;
const realFetch = globalThis.fetch;
const many = (n) => Array.from({ length: n }, (_, i) => app(i + 1, 1, { display_name: `Game ${String(i + 1).padStart(4, '0')}` }));
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('game-atlas.update-check', String(Date.now()));
  steam.folders = []; steam.deckyFetch = undefined; steam.cpu = 'AMD Custom APU 0405';
  console.error = () => {};
});
// Where the player was is remembered for as long as Steam runs: each test starts at All, on the first game.
afterEach(async () => {
  if (plugin) await stop(plugin);
  plugin = null; console.error = onError; globalThis.fetch = realFetch; delete window.DeckyBackend;
});
const begin = async (apps, change) => { resetSteam(apps); change?.(); plugin = await start(); await openLibrary(); };
const names = () => tiles().map((t) => t.getAttribute('aria-label'));
const title = () => $('.ga-kinds h1').textContent;
const kinds = () => [...document.querySelectorAll('.ga-kind')];
const kind = (name) => kinds().find((k) => k.getAttribute('aria-label') === name);
const pickedKind = () => $('.ga-kind.ga-picked').getAttribute('aria-label');
const kindNames = () => kinds().map((k) => k.getAttribute('aria-label'));
/** The categories, from the menu that A on Library in the sidebar opens. */
const offered = async () => { await act(() => $('.ga-item[aria-label="Library"]').click()); return steam.menu; };
const category = async (name) => { const list = await offered(); await act(() => list.find((c) => c.name === name).pick()); };
const button = (text) => [...document.querySelectorAll('#panel button')].find((b) => b.textContent.includes(text));
const toggle = (name) => act(() => $(`#panel input[aria-label="${name}"]`).click());

test("our Library replaces Steam's, sorted by name", async () => {
  await begin([app(1, 1, { display_name: 'Zed' }), app(2, 1, { display_name: 'Abe' }), app(3, 1, { app_type: 1073741824, display_name: 'Mine' }), app(4, 1, { app_type: 4 })]);
  assert.equal(steamHome.mounted, 0);
  assert.deepEqual(names(), ['Abe', 'Mine', 'Zed']);
  assert.equal(title(), 'All genres');
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Abe');
});

test('the sidebar menu has the categories, Updates only when there is one; the triggers do nothing', async () => {
  await begin([app(1, 1), app(2, 1, { local_per_client_data: { installed: false } })], () => {
    window.collectionStore.userCollections = [{ id: 'uc-1', displayName: 'Cosy', visibleApps: [window.appStore.allApps[1]] }];
  });
  assert.deepEqual((await offered()).map((c) => c.name), ['All games', 'Installed', 'Favourites', 'Cosy']);
  await category('Cosy');
  assert.equal(title(), 'Cosy·All genres');
  assert.deepEqual(names(), ['Game 2']);
  await act(() => $('.ga-lib').press?.({ detail: { button: 8 }, stopPropagation() {} }));
  assert.equal(title(), 'Cosy·All genres');
  await leaveHome();
  window.appStore.allApps[0].local_per_client_data.display_status = 20;
  await openLibrary();
  assert.deepEqual((await offered()).map((c) => c.name), ['All games', 'Installed', 'Updates', 'Favourites', 'Cosy']);
  await category('All games');
});

test('genres: only owned ones, in a fixed order, and a game is under each it has', async () => {
  await begin([app(1, 1, { store_tag: [4231, 21] }), app(2, 1, { store_tag: [42804, 113] }), app(3, 1, { store_tag: [21, 1716, 122] }), app(4, 1, { store_tag: [4182] }), app(5, 1, { store_tag: undefined })]);
  assert.deepEqual(kindNames(), ['All genres', 'tag21', 'tag122', 'tag1716']);
  assert.equal(names().length, 5);
  const show = async (name) => { await act(() => { kind(name).focus(); kind(name).click(); }); return names(); };
  assert.deepEqual(await show('tag21'), ['Game 1', 'Game 3']);
  assert.ok(document.activeElement === kind('tag21')); // picking leaves the focus on the row
  assert.deepEqual(await show('tag122'), ['Game 1', 'Game 3']);
  assert.deepEqual(await show('tag1716'), ['Game 2', 'Game 3']);
  assert.equal(pickedKind(), 'tag1716');
  // The name follows the focus, and is the picked one's again when the focus is on a game.
  await act(() => kind('tag21').focus());
  assert.equal(title(), 'tag21');
  await act(() => tiles()[1].focus());
  assert.equal(title(), 'tag1716');
  // Kept when coming back from a game.
  await leaveHome();
  await openLibrary();
  assert.equal(pickedKind(), 'tag1716');
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Game 3');
  await act(() => kind('All genres').click());
  assert.equal(names().length, 5);
});

test('more than eleven genres: those with the most games, still in the fixed order', async () => {
  const tags = [19, 21, 122, 9, 599, 1664, 1774, 699, 701, 1667, 597, 1625, 1743];
  await begin([...tags.map((t, i) => app(i + 1, 1, { store_tag: [t] })), ...tags.slice(2).map((t, i) => app(i + 50, 1, { store_tag: [t] }))]);
  assert.deepEqual(kindNames(), ['All genres', ...tags.slice(2).map((t) => `tag${t}`)]);
});

test('a genre without games in the category says so, and the row takes the focus', async () => {
  await begin([app(1, 1, { store_tag: [19] }), app(2, 1, { store_tag: [21] })], () => {
    window.collectionStore.userCollections = [{ id: 'uc-1', displayName: 'Cosy', visibleApps: [window.appStore.allApps[1]] }];
  });
  await act(() => kind('tag19').click());
  await category('Cosy');
  assert.equal($('.ga-empty').textContent, 'No tag19 games here.');
  assert.equal(title(), 'Cosy·tag19');
  assert.ok(document.activeElement === kind('tag19'));
  await act(() => kind('All genres').click());
  assert.deepEqual(names(), ['Game 2']);
  await category('All games');
});

test('1,500 games: only a few rows are drawn, and the focused one always is', async () => {
  await begin(many(1500));
  assert.ok(tiles().length < 60, `${tiles().length} tiles`);
  for (let i = 0; i < 40; i++) {
    const at = names().indexOf(document.activeElement.getAttribute('aria-label'));
    await act(() => tiles()[at + 6].focus());
  }
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Game 0241');
  assert.ok(tiles().length < 80, `${tiles().length} tiles`);
  await leaveHome();
  await openLibrary();
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Game 0241');
  assert.ok($('.ga-grid').scrollTop > 1000);
  await category('Installed'); await category('All games'); // back to the first game
});

test('A plays an installed game and opens the page of one that is not; B goes Home', async () => {
  await begin([app(1, 1), app(2, 1, { local_per_client_data: { installed: false } })]);
  assert.deepEqual(tiles().map((t) => t.dataset.a), ['Play', 'Game page']);
  await act(() => tiles()[1].click());
  await act(() => tiles()[0].click());
  await act(() => $('.ga-lib').back());
  assert.ok($('.ga-home'));
  assert.deepEqual(calls, [['page', '/library/app/2'], ['run', '1', '', -1, 100]]);
});

test('games on a removed SD card stay, dimmed', async () => {
  steam.folders = [{ bIsMounted: false, vecApps: [{ nAppID: 2 }] }];
  await begin([app(1, 1), app(2, 1, { local_per_client_data: { installed: false } })]);
  await category('Installed');
  assert.equal(title(), 'Installed·All genres');
  assert.deepEqual(names(), ['Game 1', 'Game 2']);
  assert.ok(tiles()[1].classList.contains('ga-away'));
  steam.folders = []; steam.deckyFetch = undefined;
  await say('folders');
  assert.deepEqual(names(), ['Game 1']);
  await category('All games');
});

test("a page under the Library, such as a game's, stays Steam's", async () => {
  const at = (path) => { window.SteamUIStore = { WindowStore: { GamepadUIMainWindowInstance: { m_locationPathname: path } } }; };
  at('/library/app/1');
  await begin(many(3));
  assert.ok($('#steam-screen'));
  await leaveHome();
  at('/library/tab/AllGames');
  await openLibrary();
  assert.ok($('.ga-lib'));
  delete window.SteamUIStore;
});

test("an error in our Library shows Steam's and leaves our Home alone", async () => {
  await begin(many(3));
  localStorage.setItem('game-atlas.fail.Library', '1');
  await leaveHome();
  await openLibrary();
  assert.ok($('#steam-screen'));
  assert.match($('#panel').textContent, /Steam's own Library is showing.*had an error/);
  await leaveHome();
  await openHome();
  assert.ok($('.ga-root'));
});

test("the Library's switch works on its own, on screen", async () => {
  await begin(many(3));
  await toggle('Game Atlas Library');
  assert.ok($('#steam-screen'));
  assert.equal(patchCount(), 1);
  await toggle('Game Atlas Library');
  assert.ok($('.ga-lib'));
});

test('text size and font apply at once and are kept', async () => {
  await begin(many(3));
  assert.ok($('.ga-root.ga-bitcount'));
  await act(() => button('100%').click());
  await act(() => button('Bitcount').click());
  assert.equal($('.ga-root').style.getPropertyValue('--t'), '1.25');
  assert.equal($('.ga-bitcount'), null);
  await act(() => button('Inter').click());
  assert.ok($('.ga-root.ga-bitcount'));
  await stop(plugin);
  plugin = await start();
  await openHome();
  assert.equal($('.ga-root').style.getPropertyValue('--t'), '1.25');
});

test('the backdrop moves only when plugged in, on, and with no game running', async () => {
  resetSteam(many(3));
  plugin = await start();
  await openHome();
  const moving = () => !!$('.ga-moving');
  assert.equal(moving(), false);
  await say('power', { bHasBattery: true, eACState: 2 }); assert.equal(moving(), true);
  await say('life', { unAppID: 9, bRunning: true }); assert.equal(moving(), false);
  await say('life', { unAppID: 9, bRunning: false }); assert.equal(moving(), true);
  await say('power', { bHasBattery: true, eACState: 1 }); assert.equal(moving(), false);
  await say('power', { bHasBattery: false }); assert.equal(moving(), true);
  await toggle('Backdrop motion'); assert.equal(moving(), false);
});

test("Home shows the game's facts and Steam's description", async () => {
  resetSteam([app(7, 1, { store_tag: [4182, 21], minutes_playtime_forever: 41 * 60 })]);
  plugin = await start();
  await openHome();
  await wait(10);
  assert.equal($('.ga-facts').textContent, '41 htag21');
  assert.equal($('.ga-text').textContent, 'About 7 & more');
});

// ---- Updates ----
const zip = (tag, digest = 'a'.repeat(64)) => [{ name: 'GameAtlas-SteamOS.zip', digest: `sha256:${digest}`,
  browser_download_url: `https://github.com/bertology1/mortred/releases/download/${tag}/GameAtlas-SteamOS.zip` }];
const beta = (v) => ({ tag_name: 'steamos-beta', name: `Game Atlas for SteamOS, beta ${v}`, assets: zip('steamos-beta') });
const stable = (v) => ({ tag_name: `steamos-v${v}`, name: `Game Atlas for SteamOS ${v}`, assets: zip(`steamos-v${v}`) });
const kept = (v) => ({ ...stable(`${v}-beta`), prerelease: true }); // a beta's own release
const unrelated = { tag_name: 'other-9.9.999', name: 'Something else', assets: [{ name: 'Other.zip' }] };
function github(betaRelease, others, status = 200) {
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(url);
    const body = url.endsWith('steamos-beta') ? betaRelease : others;
    return { ok: status === 200 && !!body, status: body ? status : 404, json: async () => body };
  };
  return asked;
}
const checkNow = async () => { await act(async () => button('Check for updates').click()); await wait(10); };

test('beta updates are off at first: only finished versions are offered', async () => {
  resetSteam(many(3));
  plugin = await start();
  github(beta('9.0.2'), [unrelated, stable('0.0.1')]);
  await checkNow();
  assert.match($('#panel').textContent, /Up to date/);
  github(beta('9.0.2'), [unrelated, stable('9.0.1')]);
  await checkNow();
  assert.ok(button('Update to 9.0.1'));
});

test('following betas: the highest version wins, beta or finished', async () => {
  resetSteam(many(3));
  plugin = await start();
  github(beta('9.0.10'), [stable('9.0.9')]);
  await toggle('Beta updates');
  await wait(10);
  assert.ok(button('Update to 9.0.10 (Beta)'));
  github(beta('9.0.10'), [stable('9.0.11')]);
  await checkNow();
  assert.ok(button('Update to 9.0.11'));
});

test("a beta's own release is never offered, from the file or from GitHub's list", async () => {
  resetSteam(many(3));
  plugin = await start();
  github(beta('9.0.12'), [kept('9.0.12'), stable('9.0.9'), kept('9.0.8')]);
  await checkNow();
  assert.ok(button('Update to 9.0.9'));
  github(beta('9.0.12'), [kept('9.0.12')]);
  await checkNow();
  assert.match($('#panel').textContent, /Up to date/);
  const api = github(null, [], 403);
  steam.deckyFetch = async () => ({ ok: true, status: 200, json: async () => [beta('9.0.12'), kept('9.0.12')] });
  await checkNow();
  assert.match($('#panel').textContent, /Up to date/);
  assert.equal(api.length, 0);
  steam.deckyFetch = undefined;
  github(beta('9.0.12'), [kept('9.0.13'), kept('9.0.12')]);
  await toggle('Beta updates');
  await wait(10);
  assert.ok(button('Update to 9.0.12 (Beta)')); // at the fixed link
});

test("the list of builds has the beta and the finished versions, not a beta's own release", () => {
  const extra = { ...stable('9.0.9'), body: 'x', assets: [{ name: 'updates.json' }, ...zip('steamos-v9.0.9')] };
  assert.deepEqual(builds([kept('9.0.12'), beta('9.0.12'), extra, { ...stable('9.0.10'), draft: true }, unrelated]), [beta('9.0.12'), stable('9.0.9')]);
});

test('nothing installs until chosen; Decky gets the address, version and checksum', async () => {
  resetSteam(many(3));
  const asked = [];
  window.DeckyBackend = { call: async (...a) => { asked.push(a); } };
  plugin = await start();
  github(null, [stable('9.0.1')]);
  await checkNow();
  assert.equal(asked.length, 0);
  await act(async () => button('Update to').click());
  assert.deepEqual(asked, [['utilities/install_plugin', zip('steamos-v9.0.1')[0].browser_download_url, 'Game Atlas', '9.0.1', 'a'.repeat(64), 2]]);
});

test("without Decky's help the link is shown; without GitHub it says so", async () => {
  resetSteam(many(3));
  plugin = await start();
  github(null, [stable('9.0.1')]);
  await checkNow();
  await act(async () => button('Update to').click());
  assert.match($('#panel').textContent, /Install Plugin from URL: https:\/\/github/);
  github(null, [], 500);
  await checkNow();
  assert.match($('#panel').textContent, /GitHub answered with an error \(500\)/);
});

test('it checks by itself at most once a day, and never while a game runs', async () => {
  const asked = github(null, []);
  resetSteam(many(3));
  plugin = await start();
  assert.equal(asked.length, 0);
  await stop(plugin);
  localStorage.setItem('game-atlas.update-check', String(Date.now() - 25 * 3600_000));
  window.SteamUIStore = { IsAnyAppRunning: () => true };
  plugin = await start();
  assert.equal(asked.length, 0);
  await stop(plugin);
  delete window.SteamUIStore;
  plugin = await start();
  await wait(10);
  assert.equal(asked.length, 1);
  await stop(plugin);
  plugin = await start();
  assert.equal(asked.length, 1);
});

test('the list next to the download comes first, through Decky; the API is only asked without it', async () => {
  resetSteam(many(3));
  plugin = await start();
  const api = github(null, [], 403);
  steam.deckyFetch = async (url) => { assert.match(url, /steamos-beta\/updates\.json$/); return { ok: true, status: 200, json: async () => [beta('9.0.10'), stable('9.0.9')] }; };
  await checkNow();
  assert.ok(button('Update to 9.0.9'));
  await toggle('Beta updates');
  await wait(10);
  assert.ok(button('Update to 9.0.10 (Beta)'));
  assert.equal(api.length, 0);
  steam.deckyFetch = undefined; // an older Decky
  await checkNow();
  assert.match($('#panel').textContent, /too many requests from your network\. Try again in an hour\./);
  assert.match(diagnostics(), /update check: file: .*; API: GitHub answered 403/);
  globalThis.fetch = steam.deckyFetch = async () => { throw new TypeError('Failed to fetch'); };
  await checkNow();
  assert.match($('#panel').textContent, /Couldn't reach GitHub/);
});

test('after a failed check it waits an hour before trying again by itself', async () => {
  localStorage.removeItem('game-atlas.update-check');
  const api = github(null, [], 403);
  resetSteam(many(3));
  plugin = await start();
  await wait(10);
  const before = api.length;
  assert.ok(before > 0);
  await act(async () => plugin.content.props.updates.daily(true));
  assert.equal(api.length, before);
});
