// Tile size: Large, Medium and Small, on each screen its own.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { $, act, app, diagnostics, openHome, openLibrary, resetSteam, start, steam, stop, tiles, wait } from './steam.mjs';

let plugin = null;
let box = 693;
Object.assign(window, { innerWidth: 1280, innerHeight: 800 });
Object.defineProperty(window.HTMLElement.prototype, 'clientHeight', { configurable: true, get() { return this.classList.contains('ga-grid') ? box : 0; } });
const begin = (settings) => {
  localStorage.clear();
  localStorage.setItem('game-atlas.update-check', String(Date.now()));
  localStorage.setItem('game-atlas.settings', JSON.stringify(settings));
};
beforeEach(() => { Object.assign(steam, { folders: [], earned: {}, menu: null }); steam.backend = null; });
/** What the Python part says about the screen, and until we've looked. */
const screen = async (external) => { steam.backend = async (name) => (name === 'screen' ? { external, report: 'eDP-1 on' } : undefined); await wait(3050); };
afterEach(async () => { if (plugin) await stop(plugin); plugin = null; });
/** A button in the panel, by its row. */
const press = (label) => act(() => [...document.querySelectorAll('#panel [data-layout]')].find((r) => r.textContent.startsWith(label)).querySelector('button').click());
const many = (n) => Array.from({ length: n }, (_, i) => app(i + 1, i + 1));
const columns = () => $('.ga-line').querySelectorAll('.ga-tile').length;
const size = () => ['large', 'medium', 'small'].find((s) => $('.ga-home, .ga-lib').classList.contains(`ga-${s}`));
const kept = () => { const { tiles, tilesOut } = JSON.parse(localStorage.getItem('game-atlas.settings')); return [tiles, tilesOut]; };
const on = () => $('.ga-tile.ga-on')?.getAttribute('aria-label');

for (const [layout, across] of [['wall', [6, 8, 10]], ['stage', [4, 5, 6]]]) {
  test(`${layout}: ${across.join(', ')} across, at once and after a restart; the selected game stays`, async () => {
    begin({ layout });
    resetSteam(many(60));
    plugin = await start();
    await openHome();
    assert.deepEqual([columns(), size()], [across[0], 'large']);
    await act(() => tiles()[9].focus());
    const game = on();
    for (const [i, name] of [[1, 'medium'], [2, 'small']]) {
      await press('Tile size');
      assert.deepEqual([columns(), size(), on()], [across[i], name, game]);
      assert.equal(document.activeElement.getAttribute('aria-label'), game);
    }
    await stop(plugin);
    plugin = await start();
    await openHome();
    assert.equal(columns(), across[2]);
    await press('Tile size');
    assert.deepEqual([columns(), kept()], [across[0], ['large', 'medium']]);
  });
}

for (const layout of ['shelf', 'footlights']) {
  test(`${layout}: the size changes and the selected game stays`, async () => {
    begin({ layout });
    resetSteam(many(12));
    plugin = await start();
    await openHome();
    await act(() => tiles()[3].focus());
    const game = on();
    await press('Tile size');
    assert.deepEqual([size(), on(), document.activeElement.getAttribute('aria-label')], ['medium', game, game]);
  });
}

test('Stage Left: what fits, and so the games to install, follows the size', async () => {
  begin({ layout: 'stage' });
  const away = Array.from({ length: 40 }, (_, i) => app(i + 100, 0, { rt_last_time_played: 0, minutes_playtime_forever: 0, local_per_client_data: { installed: false } }));
  resetSteam([...many(5), ...away]);
  plugin = await start();
  await openHome();
  for (const n of [8, 15, 18]) { // two rows of 4, three of 5, three of 6
    await wait(50);
    assert.equal(tiles().length, n);
    await press('Tile size');
  }
});

test('Library: 6, 8 and 10 across, and the selected game stays', async () => {
  begin({});
  resetSteam(many(60));
  plugin = await start();
  await openLibrary();
  assert.equal(columns(), 6);
  await act(() => tiles()[9].focus());
  const game = on();
  await press('Tile size');
  assert.deepEqual([columns(), on()], [8, game]);
  await press('Tile size');
  assert.deepEqual([columns(), on()], [10, game]);
});

test('two rows once the system tells the screen: each its own default, both can be set at any time, and docking applies the right one', async () => {
  begin({ layout: 'wall' });
  resetSteam(many(60));
  plugin = await start();
  await openHome();
  await act(() => tiles()[9].focus());
  const game = on();
  const rows = () => [...document.querySelectorAll('#panel [data-layout]')].map((r) => r.textContent).filter((t) => t.startsWith('Tile size'));
  assert.deepEqual(rows(), ['Tile sizeLarge']);
  await screen(false);
  assert.deepEqual([rows(), columns()], [['Tile size, handheldIn useLarge', 'Tile size, external displayMedium'], 6]);
  await screen(true);
  assert.deepEqual([rows(), columns(), on()], [['Tile size, handheldLarge', 'Tile size, external displayIn useMedium'], 8, game]);
  await press('Tile size, handheld'); // the other screen's: nothing here changes
  assert.deepEqual([columns(), kept()], [8, ['medium', 'medium']]);
  await press('Tile size, external display');
  assert.deepEqual([columns(), on(), kept()], [10, game, ['medium', 'small']]);
  await screen(false);
  assert.deepEqual([columns(), on()], [8, game]);
  await stop(plugin);
  plugin = await start();
  await openHome();
  await screen(true);
  assert.equal(columns(), 10);
  assert.match(diagnostics(), /screen: external/);
});

test('Steam calls the own screen external: not listened to; a screen that is just off changes nothing', async () => {
  begin({ layout: 'wall' });
  resetSteam(many(60));
  window.settingsStore = { m_Settings: { bDisplayIsExternal: true }, m_ClientSettings: { is_external_display: () => true } };
  steam.backend = async (name) => (name === 'screen' ? { external: false, report: 'eDP-1 on' } : undefined);
  plugin = await start();
  await openHome();
  await wait(50);
  assert.equal(columns(), 6);
  assert.match(diagnostics(), /screen: own \(eDP-1 on\)/);
  assert.match($('#panel').textContent, /Tile size, handheldIn use/);
  await screen(null);
  assert.match($('#panel').textContent, /Tile size, handheldIn use/);
  delete window.settingsStore;
});
