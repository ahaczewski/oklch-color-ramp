import { useId } from 'react';
import { makeRamp } from './color';
import { ColorField, ColorList } from './ColorField';
import type { Settings } from './ramp';
import { useRamp } from './store';

type SliderProps = { label: string; value: number; min: number; max: number; unit?: string; onChange: (value: number) => void };

function Slider({ label, value, min, max, unit = '', onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="field wide">
      <label htmlFor={id}>{label}</label>
      <div className="pair">
        <input type="range" id={id} min={min} max={max} value={value} onChange={e => onChange(+e.target.value)} />
        <output htmlFor={id} style={{ minWidth: `${`${max}${unit}`.length}ch` }}>{value}{unit}</output>
      </div>
    </div>
  );
}

export function Controls({ settings }: { settings: Settings }) {
  const update = useRamp(state => state.update);
  const { start, middles, end, count, mix, mixAmount } = settings;
  return (
    <header>
      <h1>OKLCH color ramp</h1>
      <ColorField label="Start color" value={start} onChange={color => update({ start: color })} />
      <ColorList colors={middles} label={i => `Middle color ${i + 1}`} addLabel="Add middle color"
        // A new one starts halfway between the last stop and the end.
        onAdd={() => update({ middles: [...middles, makeRamp([middles.at(-1) ?? start, end], 1)[1]] })}
        onChange={changed => update({ middles: changed })}
        onRemove={index => update({ middles: middles.filter((_, i) => i !== index) })} />
      <ColorField label="End color" value={end} onChange={color => update({ end: color })} />
      <Slider label="Colors in between" value={count} min={1} max={24} onChange={value => update({ count: value })} />
      <ColorField label="Mix in color" value={mix} onChange={color => update({ mix: color })} />
      <Slider label="Mix amount" value={mixAmount} min={0} max={100} unit="%" onChange={value => update({ mixAmount: value })} />
    </header>
  );
}
