import { Focusable } from '@decky/ui';
import type { ReactNode } from 'react';
import { lasts, size, watts, type Device, type Space } from './device';
import { PREFERRED_CHILD, Press, Thumb } from './parts';
import type { Spots } from './spots';
import { gameNamed, isHidden, openGamePage } from './steam';

const Bar = ({ share }: { share: number }) => <div className="ga-progress"><i style={{ width: `${Math.min(100, Math.max(1, share * 100))}%` }} /></div>;

const ICONS = {
  battery: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2M12 11v2',
  cycles: 'M20 12a8 8 0 0 1-14 5.3M4 12a8 8 0 0 1 14-5.3M18 3v4h-4M6 21v-4h4',
  drive: 'M4 6h16v12H4zM4 13h16M7 15.5h.01M10 15.5h.01',
  card: 'M9 3h9v18H6V6zM10 6v3M13 6v3M16 6v3',
};
/** A figure the device doesn't report isn't there. */
function Figure({ name, icon, value, more, share }: { name: string; icon: keyof typeof ICONS; value: ReactNode; more?: string | false; share?: number }) {
  return (
    <div className="ga-figure">
      <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONS[icon]} /></svg>{name}</span><div><b className="ga-title">{value}</b>{more && <span>{more}</span>}</div>{share !== undefined && <Bar share={share} />}
    </div>
  );
}
const Room = ({ name, icon, space }: { name: string; icon: 'drive' | 'card'; space: Space | null }) =>
  space && <Figure name={name} icon={icon} value={size(space.free)} more={`free of ${size(space.total)}`} share={1 - space.free / space.total} />;

/** To be read only. */
export function DeviceHealth({ device: { battery: b, internal, sd } }: { device: Device }) {
  if (!b?.health && !b?.cycles && !internal && !sd) return null;
  const wh = (n: number) => +n.toFixed(b!.design! < 60 ? 1 : 0);
  return (
    <div className="ga-health" role="group" aria-label="Device health">
      {b?.health && <Figure name="Battery health" icon="battery" value={`${Math.round(b.health * 100)}%`} share={b.health} more={!!b.full && !!b.design && `${wh(b.full)} of ${wh(b.design)} Wh`} />}
      {b?.cycles && <Figure name="Charge cycles" icon="cycles" value={b.cycles} />}
      <Room name="Internal storage" icon="drive" space={internal} />
      <Room name="SD card" icon="card" space={sd} />
    </div>
  );
}

/** The heaviest first; only games Steam knows. */
export const powerGames = (device: Device, most: number) =>
  device.games.flatMap((g) => { const game = gameNamed(g.appid); return game && !isHidden(game) ? [{ ...g, game }] : []; }).slice(0, most);

/** The games take the focus. Without any there's a line to read, and nothing to focus. */
export function PowerByGame({ device: { battery: b }, games, spots }: { device: Device; games: ReturnType<typeof powerGames>; spots: Spots }) {
  if (!b && !games.length) return null; // nothing to record
  return (
    <Focusable className="ga-sheet" flow-children="column" navEntryPreferPosition={PREFERRED_CHILD} role="group" aria-label="Power by game">
      <div className="ga-top"><h1 className="ga-title">Power by game</h1><span>Whole device, on battery, 30 days</span></div>
      {games.map((g) => (
        <Press key={g.appid} game={g.game} className="ga-watts" label="Game page" grab={spots.start === `power:${g.appid}`} preferred={spots.inRow('power', []) === String(g.appid)}
          onPress={() => openGamePage(g.game)} onFocused={() => spots.seen(`power:${g.appid}`)}>
          <Thumb game={g.game} />
          <div><div><span>{g.game.display_name}</span><span>{watts(g.watts)}</span>{b?.full && <span>{lasts(b.full, g.watts)}</span>}</div>
          <Bar share={g.watts / games[0].watts} /></div>
        </Press>
      ))}
      {!games.length && <p>Nothing here yet. Play a game on battery for 30 minutes in all, and it shows here.</p>}
    </Focusable>
  );
}
