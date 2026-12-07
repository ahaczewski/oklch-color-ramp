import { compare, textOn } from './color';
import { useRamp } from './store';

/** The last two clicked colors, side by side. */
export function Compare({ copyColor, message }: { copyColor: (color: string) => void; message: string }) {
  const [left, right] = useRamp(state => state.picks);
  if (!left) return null;
  return (
    <section className="compare" aria-label="Comparison">
      {[left, right].map((pick, i) => pick
        ? <button className="slot" key={i} style={{ background: pick.color.hex, color: textOn(pick.color.hex) }} aria-label={`Copy ${pick.color.hex}`} onClick={() => copyColor(pick.color.hex)}>{pick.color.hex}</button>
        : <button className="slot" key={i} aria-label="No color yet" disabled />)}
      <p>
        <output className="result">
          {right ? compare(left.color.hex, right.color.hex).map(([name, value]) => <span key={name}>{name} <b>{value}</b></span>) : 'Click another color to compare'}
        </output>{' '}
        <output>{message}</output>
      </p>
    </section>
  );
}
