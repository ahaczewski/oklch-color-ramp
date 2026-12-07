import { flushSync } from 'react-dom';
import { ColorField, ColorList } from './ColorField';
import { Curve } from './Curve';
import { lchToHex, type Lch } from './color';
import { baseOf, chromaAt, easeOf, finish, hueAt, linear, noShift, paint, type Settings, type Shown } from './ramp';
import { useRamp } from './store';

const lightnessHandles = [{ point: 1, label: 'Lightness curve handle 1' }, { point: 2, label: 'Lightness curve handle 2' }];
const handlesFor = (name: string) => [
  { point: 0, label: `${name} at start`, vertical: true },
  { point: 1, label: `${name} curve handle 1` },
  { point: 2, label: `${name} curve handle 2` },
  { point: 3, label: `${name} at end`, vertical: true },
];
const hueHandles = handlesFor('Hue shift'), chromaHandles = handlesFor('Chroma');

export function SettingsSection({ settings, colors }: { settings: Settings; colors: Shown[] }) {
  const { update, removeBackground, setMarkOutside, setShowFallback } = useRamp.getState();
  const markOutside = useRamp(state => state.markOutside);
  const showFallback = useRamp(state => state.showFallback);
  const { points, hue, chroma, bgMode, bg, bg2, moreBgs } = settings;
  const ease = easeOf(settings), last = colors.length - 1, hueOf = hueAt(settings), chromaOf = chromaAt(settings);
  return (
    <section className="settings" aria-label="Curves and backgrounds">
      <div className="fields">
        <label htmlFor="bgMode">Background</label>
        <select id="bgMode" value={bgMode} onChange={e => {
          flushSync(() => update({ bgMode: e.target.value as Settings['bgMode'] }));
          // More or fewer ramps above may have pushed it off the screen.
          e.target.scrollIntoView({ block: 'nearest' });
        }}>
          <option value="ends">Start and end colors</option>
          <option value="custom">Custom colors</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={markOutside} onChange={e => setMarkOutside(e.target.checked)} />
          Mark colors outside sRGB
        </label>
        <label className="check">
          <input type="checkbox" checked={showFallback} onChange={e => setShowFallback(e.target.checked)} />
          Show fallback colors
        </label>
        {bgMode === 'custom' && <>
          <ColorField label="Background 1" value={bg} onChange={color => update({ bg: color })} />
          <ColorField label="Background 2" value={bg2} onChange={color => update({ bg2: color })} />
          <ColorList colors={moreBgs} label={i => `Background ${i + 3}`} addLabel="Add background" focusNew
            onAdd={() => update({ moreBgs: [...moreBgs, '#808080'] })}
            onChange={changed => update({ moreBgs: changed })}
            onRemove={removeBackground} />
        </>}
      </div>
      <figure>
        <figcaption>Lightness curve <button aria-label="Reset lightness curve" onClick={() => update({ points: linear })}>Reset</button></figcaption>
        <Curve label="Lightness curve" className="steps" values={[0, 0, ...points, 1, 1]}
          handles={lightnessHandles} describe={y => `y ${y.toFixed(2)}`}
          onChange={values => update({ points: values.slice(2, 6) })}
          back={<rect className="frame" width="100" height="100" />}
          dots={colors.map((color, i) => <circle className="dot" key={i} r="2.5" cx={(i / last) * 100} cy={100 - ease(i / last) * 100} fill={paint(color, showFallback)} />)} />
      </figure>
      <figure>
        <figcaption>Hue shift <button aria-label="Reset hue shift" onClick={() => update({ hue: noShift })}>Reset</button></figcaption>
        <Curve label="Hue shift from start to end" className="hue" values={hue}
          handles={hueHandles} describe={y => `${Math.round((y - 0.5) * 180)} degrees`}
          onChange={values => update({ hue: values })}
          back={<ColorMap settings={settings} cell={(color, x, row) => lchToHex(finish(color, 90 - row * 180, chromaOf(x), settings))} />} />
      </figure>
      <figure>
        <figcaption>Chroma <button aria-label="Reset chroma" onClick={() => update({ chroma: noShift })}>Reset</button></figcaption>
        <Curve label="Chroma from start to end" className="chroma" values={chroma}
          handles={chromaHandles} describe={y => `chroma times ${(y * 2).toFixed(2)}`}
          onChange={values => update({ chroma: values })}
          back={<ColorMap settings={settings} cell={(color, x, row) => lchToHex(finish(color, hueOf(x), 2 - row * 2, settings))} />} />
      </figure>
    </section>
  );
}

const rows = 19;

type ColorMapProps = {
  settings: Settings;
  /** The color of one cell: a color of baseOf, its place x on the curve, and the row's place from top (0) to bottom (1). */
  cell: (color: Lch, x: number, row: number) => string;
};

/** Each column is one color of the ramp, shown at every height the curve could give it. */
function ColorMap({ settings, cell }: ColorMapProps) {
  return (
    <g className="map">
      {baseOf(settings).map((color, i, all) => {
        const at = (column: number) => Math.min(100, Math.max(0, (column / (all.length - 1)) * 100));
        return Array.from({ length: rows }, (_, row) => (
          <rect key={`${i} ${row}`} x={at(i - 0.5)} y={(row / rows) * 100} width={at(i + 0.5) - at(i - 0.5)} height={100 / rows}
            fill={cell(color, i / (all.length - 1), (row + 0.5) / rows)} />
        ));
      })}
    </g>
  );
}
