import { Focusable } from '@decky/ui';
import { useEffect, useRef, useState } from 'react';
import { isNonSteam } from './games';
import { Card, Row } from './Notes';
import { Thumb, useSettings } from './parts';
import { settings } from './settings';
import { checkHidden, hiddenGames, setHidden } from './steam';

function List() {
  useSettings(); // what's hidden
  const [on, setOn] = useState(0);
  const rows = useRef<Record<number, HTMLElement | null>>({});
  useEffect(checkHidden, []);
  const games = hiddenGames();
  if (!games.length) return <Card key="none" first><div>Nothing hidden. Press ☰ on a game and choose Hide from Home.</div></Card>;
  /** The next row has the focus before this one goes, so it's never lost. */
  const show = (at: number) => {
    const next = games[at + 1] ?? games[at - 1];
    if (next) (rows.current[next.appid]?.firstElementChild as HTMLElement | null)?.focus();
    setHidden(games[at].appid, false);
  };
  return (
    <>
      <div className="ga-hint">Kept off Home and For You. Still in your Library.</div>
      {games.map((g, i) => {
        const focus = (e?: any) => { setOn(g.appid); (e?.currentTarget as HTMLElement | undefined)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); };
        const leave = () => setOn((o) => (o === g.appid ? 0 : o));
        const kind = isNonSteam(g) ? 'Non-Steam' : 'Steam';
        return (
          <div key={g.appid} ref={(el) => { rows.current[g.appid] = el; }}>
            <Focusable className={on === g.appid ? 'ga-hiddenrow ga-on' : 'ga-hiddenrow'} noFocusRing {...({ role: 'button', autoFocus: !i, 'aria-label': `Show ${g.display_name}, ${kind}` } as object)}
              onGamepadFocus={focus} onFocus={focus} onGamepadBlur={leave} onBlur={leave} onActivate={() => show(i)} onOKActionDescription="Show">
              <Thumb game={g} /><div><span>{g.display_name}</span><span>{kind}</span></div><b>Show</b>
            </Focusable>
          </div>
        );
      })}
    </>
  );
}

function ShowAll() {
  useSettings();
  const [on, setOn] = useState(false);
  if (!hiddenGames().length) return null;
  const [focus, leave] = [() => setOn(true), () => setOn(false)];
  return (
    <Focusable className={on ? 'ga-showall ga-on' : 'ga-showall'} noFocusRing {...({ role: 'button' } as object)} onGamepadFocus={focus} onFocus={focus} onGamepadBlur={leave} onBlur={leave}
      onActivate={() => settings.set({ offHome: [] })} onOKActionDescription="Show all">Show all</Focusable>
  );
}

/** The games hidden with ☰ › Hide from Home, each to be shown again. */
export const HiddenGames = () => <Row name="Hidden games" text={List} aside={ShowAll} />;
