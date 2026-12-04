import { flushSync } from 'react-dom';
import { ColorField, ColorList } from './ColorField';
import { Curve } from './Curve';
import { baseOf, easeOf, finish, noShift, type Settings } from './ramp';
import { useRamp } from './store';

const stepHandles = [{ point: 1, label: 'Curve handle 1' }, { point: 2, label: 'Curve handle 2' }];
const hueHandles = [
  { point: 0, label: 'Hue shift at start', vertical: true },
  { point: 1, label: 'Hue curve handle 1' },
  { point: 2, label: 'Hue curve handle 2' },
  { point: 3, label: 'Hue shift at end', vertical: true },
];

export function SettingsSection({ settings, colors }: { settings: Settings; colors: string[] }) {
  const { update, removeBackground } = useRamp.getState();
  const { mode, points, hue, bgMode, bg, bg2, moreBgs } = settings;
  const ease = easeOf(settings), last = colors.length - 1;
  return (
    <section className="settings" aria-label="Steps and backgrounds">
      <div className="fields">
        <label htmlFor="mode">Steps</label>
        <select id="mode" value={mode} onChange={e => update({ mode: e.target.value as Settings['mode'] })}>
          <option value="linear">Linear</option>
          <option value="curve">Curve (drag the handles)</option>
        </select>
        <label htmlFor="bgMode">Background</label>
        <select id="bgMode" value={bgMode} onChange={e => {
          flushSync(() => update({ bgMode: e.target.value as Settings['bgMode'] }));
          // More or fewer ramps above may have pushed it off the screen.
          e.target.scrollIntoView({ block: 'nearest' });
        }}>
          <option value="ends">Start and end colors</option>
          <option value="custom">Custom colors</option>
        </select>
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
        <figcaption>Step curve</figcaption>
        <Curve label="Step curve" className="steps" values={[0, 0, ...points, 1, 1]} straight={mode === 'linear'}
          handles={mode === 'linear' ? [] : stepHandles} describe={y => `y ${y.toFixed(2)}`}
          onChange={values => update({ points: values.slice(2, 6) })}
          back={<rect className="frame" width="100" height="100" />}
          dots={colors.map((color, i) => <circle className="dot" key={i} r="2.5" cx={(i / last) * 100} cy={100 - ease(i / last) * 100} fill={color} />)} />
      </figure>
      <figure>
        <figcaption>Hue shift <button aria-label="Reset hue shift" onClick={() => update({ hue: noShift })}>Reset</button></figcaption>
        <Curve label="Hue shift from start to end" className="hue" values={hue}
          handles={hueHandles} describe={y => `${Math.round((y - 0.5) * 180)} degrees`}
          onChange={values => update({ hue: values })} back={<HueMap settings={settings} />} />
      </figure>
    </section>
  );
}

const rows = 19;

/** Each column is one color of the ramp, shown at every hue shift the curve could give it. */
function HueMap({ settings }: { settings: Settings }) {
  return (
    <g className="map">
      {baseOf(settings).map((color, i, all) => {
        const at = (column: number) => Math.min(100, Math.max(0, (column / (all.length - 1)) * 100));
        return Array.from({ length: rows }, (_, row) => (
          <rect key={`${i} ${row}`} x={at(i - 0.5)} y={(row / rows) * 100} width={at(i + 0.5) - at(i - 0.5)} height={100 / rows}
            fill={finish(color, 90 - ((row + 0.5) / rows) * 180, settings)} />
        ));
      })}
    </g>
  );
}
