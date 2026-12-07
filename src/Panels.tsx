import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { compare, textOn } from './color';
import { backgroundsOf, type Settings, type Shown } from './ramp';
import { useRamp, type Source } from './store';

type Hovered = { swatch: HTMLElement; i: number; background: string; settings: Settings };
type PanelsProps = {
  settings: Settings;
  colors: Shown[];
  /** For each color, whether to mark it as outside sRGB. */
  outside: boolean[];
  copyColor: (color: string) => void;
};

/** The ramp on each background. */
export function Panels({ settings, colors: all, outside, copyColor }: PanelsProps) {
  const colors = all.map(c => c.hex);
  const pick = useRamp(state => state.pick);
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const hide = () => setHovered(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const custom = settings.bgMode === 'custom';
  // The ends are already visible as backgrounds unless custom ones replace them.
  const first = custom ? 0 : 1, shown = custom ? colors : colors.slice(1, -1);
  const columns = shown.length > 12 ? Math.ceil(shown.length / 2) : shown.length;
  const choose = (source: Source) => copyColor(pick(source).hex);

  return (
    <main>
      {backgroundsOf(settings, all).map(({ hex: background }, p) => (
        <section className="panel" key={p} style={{ background }} onClick={() => choose({ type: 'background', i: p })}>
          <h2>
            <button className="ground" style={{ color: textOn(background) }}>
              On {custom ? 'background' : ['start', 'end'][p]} color {background}
              {!custom && outside[p && colors.length - 1] && ', outside sRGB'}
            </button>
          </h2>
          <div className="ramp" style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))` }}>
            {shown.map((color, s) => {
              const i = s + first;
              const show = (e: { currentTarget: HTMLElement }) => setHovered({ swatch: e.currentTarget, i, background, settings });
              return (
                <button className={outside[i] ? 'swatch outside' : 'swatch'} key={s} style={{ background: color }}
                  aria-label={`Copy and compare ${color}${outside[i] ? ', outside sRGB' : ''}`} aria-describedby="tip"
                  onMouseEnter={show} onFocus={show} onMouseLeave={hide} onBlur={hide}
                  onClick={e => {
                    e.stopPropagation(); // or the panel would add its background too
                    choose(i === colors.length - 1 ? { type: 'end' } : { type: 'step', i });
                  }} />
              );
            })}
          </div>
        </section>
      ))}
      {/* A changed ramp may have moved or removed the swatch. */}
      {hovered?.settings === settings && <Tip {...hovered} colors={colors} outside={outside[hovered.i]} />}
    </main>
  );
}

function Tip({ swatch, i, background, colors, outside }: Hovered & { colors: string[]; outside: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = ref.current!, box = swatch.getBoundingClientRect();
    const left = Math.min(box.left + (box.width - tip.offsetWidth) / 2, document.documentElement.clientWidth - tip.offsetWidth - 8);
    const above = box.top - tip.offsetHeight - 10;
    tip.style.left = `${Math.max(8, left) + scrollX}px`;
    tip.style.top = `${(above < 0 ? box.bottom + 10 : above) + scrollY}px`;
  }, [swatch]);

  const color = colors[i];
  const others = [['Background', background], ['Previous', colors[i - 1]], ['Next', colors[i + 1]]].filter(([, other]) => other);
  const stats = others.map(([, other]) => compare(color, other));
  return (
    <div id="tip" role="tooltip" ref={ref}>
      <b>{color}</b> Click to copy and compare
      {outside && <div className="outside-note">Outside sRGB, so shown with less chroma</div>}
      <table>
        <thead>
          <tr><td />{others.map(([name, other]) => <th scope="col" key={name}><i style={{ background: other }} />{name}</th>)}</tr>
        </thead>
        <tbody>
          {stats[0].map(([name], row) => (
            <tr key={name}><th scope="row">{name}</th>{stats.map((column, c) => <td key={c}>{column[row][1]}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
