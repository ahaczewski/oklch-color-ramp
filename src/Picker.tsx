import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp, formatOklch, textOn, toLch, type Lch } from './color';
import { label as nameOf, paint, shownOf } from './ramp';
import { useRamp } from './store';
import { gradientOf, outsideSpans, ranges, snapTo, valueOf, withValue, type Channel } from './strips';

const signs: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

type StripProps = { ch: Channel; lch: Lch; onChange: (value: number) => void };

function Strip({ ch, lch, onChange }: StripProps) {
  const { name, max, step, digits } = ranges[ch];
  const value = valueOf(lch, ch), now = +value.toFixed(digits);
  // What is being typed, which may not be a value yet.
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => {
    const v = Number(text);
    if (text.trim() && v >= 0 && v <= max) return ch === 'H' ? v % 360 : v;
  };
  const type = (text: string) => {
    setDraft(text);
    const v = read(text);
    if (v !== undefined) onChange(v);
  };
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    onChange(snapTo(lch, ch, clamp((event.clientX - box.left) / box.width) * max, (6 / box.width) * max));
  };
  const nudge = (event: KeyboardEvent) => {
    const sign = signs[event.key];
    if (!sign) return;
    event.preventDefault();
    const v = value + sign * step * (event.shiftKey ? 10 : 1);
    onChange(ch === 'H' ? ((v % 360) + 360) % 360 : Math.min(max, Math.max(0, v)));
  };
  return (
    <div className="channel">
      <span aria-hidden="true">{ch}</span>
      <div className="strip" style={{ backgroundImage: gradientOf(lch, ch) }}
        role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={String(now)}
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag(event); }}
        onPointerMove={drag}
        onKeyDown={nudge}>
        {outsideSpans(lch, ch).map(([from, to]) => <i className="hatch" key={from} style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />)}
        <span className="thumb" style={{ left: `${(value / max) * 100}%` }} />
      </div>
      <input type="number" aria-label={`${name} value`} min={0} max={max} step={step}
        value={draft ?? value.toFixed(digits)} aria-invalid={draft !== null && read(draft) === undefined}
        onChange={e => type(e.target.value)}
        onBlur={() => setDraft(null)}
        onKeyDown={e => { if (e.key === 'Enter') setDraft(null); }} />
    </div>
  );
}

const place = (trigger: Element, popover: HTMLElement) => {
  const at = trigger.getBoundingClientRect(), { width, height } = popover.getBoundingClientRect(), gap = 4;
  const top = at.bottom + gap + height <= innerHeight - 8 ? at.bottom + gap : at.top - gap - height;
  popover.style.top = `${Math.max(8, Math.min(top, innerHeight - 8 - height))}px`;
  popover.style.left = `${Math.max(8, Math.min(at.left, innerWidth - 8 - width))}px`;
};

/** A swatch button that opens lightness, chroma and hue strips under it. Takes and gives color text, as ColorField does. */
export function Picker({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null);
  const showFallback = useRamp(state => state.showFallback);
  const [open, setOpen] = useState(false);
  // The color as last written, unrounded, so the thumbs do not jump to the rounded text.
  const [held, setHeld] = useState(() => ({ text: value, lch: toLch(value) }));
  const lch = held.text === value ? held.lch : toLch(value);
  const set = (next: Lch) => {
    const text = formatOklch(next);
    setHeld({ text, lch: next });
    onChange(text);
  };
  const shown = shownOf(toLch(value)), color = paint(shown, showFallback);
  return <>
    <button ref={trigger} className="pick" style={{ background: color }}
      aria-label={`Pick ${label.toLowerCase()}`} aria-expanded={open} popoverTarget={id} />
    <div popover="auto" id={id} className="picker" role="dialog" aria-label={label}
      // Filled before it shows, so it never paints empty, and placed on the next frame, once it has a size.
      onBeforeToggle={event => {
        if (event.newState !== 'open') return;
        const popover = event.currentTarget, at = trigger.current!;
        setOpen(true);
        requestAnimationFrame(() => place(at, popover));
      }}
      // Emptied only after it hides, or the focus inside is lost instead of going back to the button.
      onToggle={event => setOpen(event.newState === 'open')}>
      {open && <>
        <p className="preview" style={{ background: color, color: textOn(shown.hex) }}>{nameOf(shown, showFallback)}</p>
        <p className="outside-note" aria-live="polite">{shown.outside && 'Outside sRGB, so shown with less chroma'}</p>
        {(['L', 'C', 'H'] as const).map(ch => <Strip key={ch} ch={ch} lch={lch} onChange={v => set(withValue(lch, ch, v))} />)}
      </>}
    </div>
  </>;
}
