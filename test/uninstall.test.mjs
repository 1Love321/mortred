// Uninstalling from our game menu: whether Steam does it at once, late, only by the link, or not at all.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { $, act, app, calls, diagnostics, openHome, openLibrary, resetSteam, say, start, steam, stop, tiles, wait } from './steam.mjs';

let plugin = null;
let apps = [];
const later = globalThis.setTimeout;
const onError = console.error;
const file = (ids) => { steam.folders = [{ bIsMounted: true, vecApps: ids.map((nAppID) => ({ nAppID })) }]; };
const names = () => tiles().map((t) => t.getAttribute('aria-label'));
const asked = () => calls.filter(([n]) => ['uninstall', 'link', 'toast'].includes(n)).map((c) => c.join(' '));
/** ☰ on a tile, Uninstall, and yes. */
const uninstall = async (i) => {
  await act(() => tiles()[i].focus());
  await act(() => tiles()[i].menu({ currentTarget: null }));
  await act(async () => steam.menu.find((m) => m.name === 'Uninstall').pick());
  await act(() => $('#ask button').click());
};
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('game-atlas.update-check', String(Date.now()));
  globalThis.setTimeout = (f, ms, ...a) => later(f, ms === 1000 ? 5 : ms, ...a); // the looks, one second apart
  console.error = () => {};
  apps = [1, 2, 3, 4].map((id) => app(id, id));
  resetSteam(apps);
  file([1, 2, 3, 4]);
  window.SteamClient.Installs.OpenUninstallWizard = (ids, sure) => calls.push(['uninstall', ...ids, sure]);
  window.SteamClient.URL = { ExecuteSteamURL: (u) => calls.push(['link', u]) };
});
afterEach(async () => { if (plugin) await stop(plugin); plugin = null; steam.folders = []; globalThis.setTimeout = later; console.error = onError; });

for (const layout of ['shelf', 'footlights', 'wall', 'stage']) {
  test(`${layout}: the game leaves Home although Steam still has its mark, and a tile keeps the focus`, async () => {
    localStorage.setItem('game-atlas.settings', JSON.stringify({ layout }));
    plugin = await start();
    await openHome();
    await wait(20);
    await uninstall(1);
    assert.deepEqual(asked(), ['uninstall 2 true']);
    file([1, 3, 4]); // gone from the folder; the mark stays, and Steam says nothing
    await wait(60);
    assert.deepEqual(names(), ['Game 1', 'Game 3', 'Game 4']);
    assert.ok(document.activeElement.classList.contains('ga-tile'));
    assert.deepEqual(asked(), ['uninstall 2 true']);
    file([1, 2, 3, 4]); // installed again
    await say('folders');
    await wait(20);
    assert.equal(names().length, 4);
  });
}

test('without a word from the folders, the mark going is enough', async () => {
  file([]);
  plugin = await start();
  await openHome();
  await uninstall(0);
  apps[0].local_per_client_data = { installed: false };
  await wait(60);
  assert.deepEqual(names(), ['Game 2', 'Game 3', 'Game 4']);
});

test('Steam does nothing: asked once more by link, then the player is told, and the game stays', async () => {
  plugin = await start();
  await openHome();
  await uninstall(0);
  await wait(500);
  assert.deepEqual(asked(), ['uninstall 1 true', 'link steam://uninstall/1', 'toast Game 1 is still installed']);
  assert.equal(names().length, 4);
});

test('a large game that Steam is still removing is not asked for twice', async () => {
  plugin = await start();
  await openHome();
  await uninstall(0);
  apps[0].local_per_client_data = { installed: true, display_status: 2 };
  await wait(400);
  assert.deepEqual(asked(), ['uninstall 1 true']);
  file([2, 3, 4]);
  await wait(60);
  assert.deepEqual([names().length, asked().length], [3, 1]);
});

test('Library: it goes from "Installed", and the focus stays among the games', async () => {
  plugin = await start();
  await openLibrary();
  await act(() => $('.ga-item[aria-label="Library"]').click());
  await act(async () => steam.menu.find((m) => m.name === 'Installed').pick());
  assert.equal(names().length, 4);
  const [name] = names();
  await uninstall(0);
  file([1, 2, 3, 4].filter((id) => `Game ${id}` !== name));
  await wait(60);
  assert.equal(names().length, 3);
  assert.ok(!names().includes(name) && document.activeElement.classList.contains('ga-tile'));
});
