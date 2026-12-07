import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { clamp, formatOklch, textOn, toLch, type Lch } from './color';
import { label as nameOf, paint, shownOf } from './ramp';
import { useRamp } from './store';
import { gradientOf, outsideSpans, ranges, snapTo, valueOf, withValue, type Channel } from './strips';

const signs: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 };

type StripProps = { ch: Channel; lch: Lch; onChange: (value: number) => void };

function Strip({ ch, lch, onChange }: StripProps) {
  const { name, max, step, digits } = ranges[ch];
  const value = valueOf(lch, ch), now = +value.toFixed(digits);
  // 360 is hue 0 again, so the right end of the hue strip stops one step short.
  const top = ch === 'H' ? 359.9 : max;
  // What is being typed, which may not be a value yet.
  const [draft, setDraft] = useState<string | null>(null);
  const read = (text: string) => {
    const v = Number(text.replace(',', '.'));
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
    onChange(snapTo(lch, ch, Math.min(top, clamp((event.clientX - box.left) / box.width) * max), (6 / box.width) * max));
  };
  const nudge = (event: KeyboardEvent) => {
    const sign = signs[event.key], v = value + sign * step * (event.shiftKey ? 10 : 1);
    if (event.key === 'Home' || event.key === 'End') onChange(event.key === 'Home' ? 0 : top);
    else if (sign) onChange(ch === 'H' ? ((v % 360) + 360) % 360 : Math.min(max, Math.max(0, v)));
    else return;
    event.preventDefault();
  };
  return (
    <div className="channel">
      <span aria-hidden="true">{ch}</span>
      <input type="text" inputMode="decimal" aria-label={`${name} value`} spellCheck={false} autoComplete="off"
        value={draft ?? value.toFixed(digits)} aria-invalid={draft !== null && read(draft) === undefined}
        onChange={e => type(e.target.value)}
        onBlur={() => setDraft(null)}
        onKeyDown={e => { if (e.key === 'Enter') setDraft(null); }} />
      <div className="strip" style={{ backgroundImage: gradientOf(lch, ch) }}
        role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={String(now)}
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); drag(event); }}
        onPointerMove={drag}
        onKeyDown={nudge}>
        {outsideSpans(lch, ch).map(([from, to]) => <i className="hatch" key={from} style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />)}
        <span className="thumb" style={{ left: `${(value / max) * 100}%` }} />
      </div>
    </div>
  );
}

// Above its button it is held by its bottom edge, so content that grows later grows away from the button.
const place = (trigger: Element, popover: HTMLElement) => {
  const { clientWidth, clientHeight } = document.documentElement, at = trigger.getBoundingClientRect(), { width, height } = popover.getBoundingClientRect(), gap = 4;
  const fit = (v: number, size: number, room: number) => `${Math.max(8, Math.min(v, room - 8 - size))}px`;
  const below = at.bottom + gap + height <= clientHeight - 8;
  popover.style.top = below ? fit(at.bottom + gap, height, clientHeight) : 'auto';
  popover.style.bottom = below ? 'auto' : fit(clientHeight - at.top + gap, height, clientHeight);
  popover.style.left = fit(at.left, width, clientWidth);
};

/** A swatch button that opens lightness, chroma and hue strips under it. Takes and gives color text, as ColorField does. */
export function Picker({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null), popover = useRef<HTMLDivElement>(null);
  const showFallback = useRamp(state => state.showFallback);
  const [open, setOpen] = useState(false);
  // The color as last written, unrounded, so the thumbs do not jump to the rounded text.
  const [held, setHeld] = useState(() => ({ text: value, lch: toLch(value) }));
  const lch = held.text === value ? held.lch : toLch(value);
  const set = (next: Lch) => {
    const text = formatOklch(next);
    setHeld({ text, lch: next });
    if (text !== value) onChange(text);
  };
  useEffect(() => {
    if (!open) return;
    const again = () => place(trigger.current!, popover.current!);
    addEventListener('resize', again);
    addEventListener('scroll', again, true);
    return () => {
      removeEventListener('resize', again);
      removeEventListener('scroll', again, true);
    };
  }, [open]);
  const shown = shownOf(toLch(value)), color = paint(shown, showFallback);
  return <>
    <button ref={trigger} className="pick" style={{ background: color }}
      aria-label={`Pick ${label.toLowerCase()}`} aria-expanded={open} popoverTarget={id} />
    <div ref={popover} popover="auto" id={id} className="picker" role="dialog" aria-label={label}
      // Filled before it shows, so it never paints empty, and placed on the next frame, once it has a size.
      onBeforeToggle={event => {
        if (event.newState !== 'open') return;
        const dialog = event.currentTarget, at = trigger.current!;
        setOpen(true);
        requestAnimationFrame(() => place(at, dialog));
      }}
      // Emptied only after it hides, or the focus inside is lost instead of going back to the button.
      onToggle={event => setOpen(event.newState === 'open')}>
      {open && <>
        <div className="preview" style={{ background: color, color: textOn(shown.hex) }}>
          {nameOf(shown, showFallback)}
          <p className="outside-note" aria-live="polite">{shown.outside && 'Outside sRGB, so shown with less chroma'}</p>
        </div>
        {(['L', 'C', 'H'] as const).map(ch => <Strip key={ch} ch={ch} lch={lch} onChange={v => set(withValue(lch, ch, v))} />)}
      </>}
    </div>
  </>;
}
