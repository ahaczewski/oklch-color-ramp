import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { compare, textOn } from './color';
import { backgroundsOf, label, paint, type Settings, type Shown } from './ramp';
import { useRamp, type Source } from './store';

type Hovered = { swatch: HTMLElement; i: number; background: Shown; settings: Settings };
type PanelsProps = {
  settings: Settings;
  colors: Shown[];
  /** Whether to point out colors that are outside sRGB. */
  markOutside: boolean;
  copyColor: (color: string) => void;
};

/** The ramp on each background. */
export function Panels({ settings, colors, markOutside, copyColor }: PanelsProps) {
  const fallback = useRamp(state => state.showFallback);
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
      {backgroundsOf(settings, colors).map((background, p) => (
        <section className="panel" key={p} style={{ background: paint(background, fallback) }} onClick={() => choose({ type: 'background', i: p })}>
          <h2>
            <button className="ground" style={{ color: textOn(background.hex) }}>
              On {custom ? 'background' : ['start', 'end'][p]} color {label(background, fallback)}
              {!custom && markOutside && background.outside && ', outside sRGB'}
            </button>
          </h2>
          <div className="ramp" style={{ gridTemplateColumns: `repeat(${columns},minmax(0,1fr))` }}>
            {shown.map((color, s) => {
              const i = s + first, marked = markOutside && color.outside;
              const show = (e: { currentTarget: HTMLElement }) => setHovered({ swatch: e.currentTarget, i, background, settings });
              return (
                <button className={marked ? 'swatch outside' : 'swatch'} key={s} style={{ background: paint(color, fallback) }}
                  aria-label={`Copy and compare ${label(color, fallback)}${marked ? ', outside sRGB' : ''}`} aria-describedby="tip"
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
      {hovered?.settings === settings && <Tip {...hovered} colors={colors} marked={markOutside && colors[hovered.i].outside} />}
    </main>
  );
}

function Tip({ swatch, i, background, colors, marked }: Hovered & { colors: Shown[]; marked: boolean }) {
  const fallback = useRamp(state => state.showFallback);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = ref.current!, box = swatch.getBoundingClientRect();
    const left = Math.min(box.left + (box.width - tip.offsetWidth) / 2, document.documentElement.clientWidth - tip.offsetWidth - 8);
    const above = box.top - tip.offsetHeight - 10;
    tip.style.left = `${Math.max(8, left) + scrollX}px`;
    tip.style.top = `${(above < 0 ? box.bottom + 10 : above) + scrollY}px`;
  }, [swatch]);

  const color = colors[i];
  const others = ([['Background', background], ['Previous', colors[i - 1]], ['Next', colors[i + 1]]] as const).filter(([, other]) => other);
  const stats = others.map(([, other]) => compare(color.hex, other.hex));
  return (
    <div id="tip" role="tooltip" ref={ref}>
      <b>{label(color, fallback)}</b> Click to copy and compare
      {marked && <div className="outside-note">Outside sRGB, so shown with less chroma</div>}
      <table>
        <thead>
          <tr><td />{others.map(([name, other]) => <th scope="col" key={name}><i style={{ background: paint(other, fallback) }} />{name}</th>)}</tr>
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
