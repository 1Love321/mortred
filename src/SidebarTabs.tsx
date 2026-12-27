import { Focusable } from '@decky/ui';
import { useRef, useState } from 'react';
import { Row } from './Notes';
import { useLive, useSettings } from './parts';
import { Sign } from './Rail';
import { settings } from './settings';
import { buttons } from './steam';
import { TAB_NAMES, type Group, type TabId } from './tabs';

interface Moving { group: Group; id: TabId; order: TabId[] }

/**
 * The tabs in order, each with its switch. A row stays where it is on the page and what it shows changes: Steam then never has to learn a
 * new order for the D-pad. So a tab that's picked up goes along with the focus, which Steam moves as always.
 */
function TabList() {
  const { tabs } = useSettings();
  const names = useLive(buttons);
  const [moving, show] = useState<Moving | null>(null);
  const now = useRef<Moving | null>(null); // the focus can move twice before it's drawn
  const move = (m: Moving | null) => { now.current = m; show(m); };
  const [on, setOn] = useState('');
  const rows = useRef<Record<string, HTMLElement | null>>({});
  const place = (group: Group, at: number) => `${group} ${at}`;
  const focus = (group: Group, at: number) => setTimeout(() => (rows.current[place(group, at)]?.firstElementChild as HTMLElement | null)?.focus()); // once Steam is done

  const focused = (group: Group, at: number) => {
    const m = now.current;
    if (!m) { setOn(place(group, at)); return; }
    const from = m.order.indexOf(m.id);
    if (group !== m.group) { focus(m.group, from); return; } // it stays in its group
    setOn(place(group, at));
    if (at === from) return;
    const order = m.order.filter((t) => t !== m.id);
    order.splice(at, 0, m.id);
    move({ ...m, order });
  };
  const drop = () => { const m = now.current!; move(null); settings.set({ tabs: { ...tabs, [m.group]: m.order } }); };
  const cancel = (e?: any) => {
    e?.stopPropagation?.();
    const m = now.current!;
    move(null);
    focus(m.group, (tabs[m.group] as TabId[]).indexOf(m.id));
  };
  const turn = (id: TabId) => settings.set({ tabs: { ...tabs, off: tabs.off.includes(id) ? tabs.off.filter((t) => t !== id) : [...tabs.off, id] } });

  const list = (group: Group) => (moving?.group === group ? moving.order : (tabs[group] as TabId[])).map((id, at) => {
    const [shown, moves, spot] = [!tabs.off.includes(id), moving?.id === id, place(group, at)];
    return (
      <div key={spot} ref={(el) => { rows.current[spot] = el; }}>
        <Focusable className={['ga-tabrow', !shown && 'ga-out', on === spot && 'ga-on', moves && 'ga-moving'].filter(Boolean).join(' ')} noFocusRing
          {...({ role: 'switch', 'aria-checked': shown, 'aria-label': moves ? `${TAB_NAMES[id]}, moving` : TAB_NAMES[id], autoFocus: spot === 'pages 0' } as object)}
          onGamepadFocus={() => focused(group, at)} onFocus={() => focused(group, at)} onGamepadBlur={() => setOn((o) => (o === spot ? '' : o))} onBlur={() => setOn((o) => (o === spot ? '' : o))}
          onActivate={() => (now.current ? drop() : turn(id))} onOKActionDescription={moving ? 'Drop' : shown ? 'Hide' : 'Show'}
          onSecondaryButton={() => { if (!now.current) move({ group, id, order: [...tabs[group]] }); }} onSecondaryActionDescription={moving ? undefined : 'Move'}
          {...(moving && { onCancelButton: cancel, onCancelActionDescription: 'Cancel' })}>
          <Sign icon={id} /><span>{TAB_NAMES[id]}</span>{moves && <span className="ga-hint">▲▼ Moving</span>}<i className="ga-switch" />
        </Focusable>
      </div>
    );
  });
  return (
    <>
      <div className="ga-hint">{names.l1}/{names.r1} follow this order.</div>
      <div className="ga-tabrow"><Sign icon="home" /><span>{TAB_NAMES.home}</span><span className="ga-hint ga-end">Always first</span></div>
      {list('pages')}
      <div className="ga-hint">Steam shortcuts</div>
      {list('shortcuts')}
    </>
  );
}
export const SidebarTabs = () => <Row name="Sidebar tabs" text={TabList} />;
