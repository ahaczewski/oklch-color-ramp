import { useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { parseColor } from './color';

type ColorFieldProps = { label: string; value: string; onChange: (color: string) => void; children?: ReactNode };

/** A color picker with a hex text field. Children go next to them. */
export function ColorField({ label, value, onChange, children }: ColorFieldProps) {
  const id = useId();
  // What is being typed, which may not be a color yet.
  const [draft, setDraft] = useState<string | null>(null);
  const type = (text: string) => {
    setDraft(text);
    const color = parseColor(text);
    if (color && color !== value) onChange(color);
  };
  return (
    <div className={children ? 'field removable' : 'field'}>
      <label htmlFor={id}>{label}</label>
      <div className="pair">
        <input type="color" value={value} onChange={e => onChange(e.target.value)} aria-label={`Pick ${label.toLowerCase()}`} />
        <input type="text" id={id} value={draft ?? value} spellCheck={false} autoComplete="off"
          aria-invalid={draft !== null && !parseColor(draft)}
          onChange={e => type(e.target.value)}
          onBlur={() => setDraft(null)}
          onKeyDown={e => { if (e.key === 'Enter') setDraft(null); }} />
        {children}
      </div>
    </div>
  );
}

type ColorListProps = {
  colors: string[];
  label: (index: number) => string;
  addLabel: string;
  /** Moves to the new color's field after adding it. */
  focusNew?: boolean;
  onAdd: () => void;
  onChange: (colors: string[]) => void;
  onRemove: (index: number) => void;
};

/** Color fields that can be removed, followed by a button that adds one. */
export function ColorList({ colors, label, addLabel, focusNew, onAdd, onChange, onRemove }: ColorListProps) {
  const list = useRef<HTMLDivElement>(null), addButton = useRef<HTMLButtonElement>(null);
  const add = () => {
    flushSync(onAdd);
    if (focusNew) list.current?.lastElementChild?.querySelector('input')?.focus();
  };
  return <>
    <div className="list" ref={list}>
      {colors.map((color, i) => (
        <ColorField key={i} label={label(i)} value={color} onChange={changed => onChange(colors.with(i, changed))}>
          <button aria-label={`Remove ${label(i).toLowerCase()}`} onClick={() => { onRemove(i); addButton.current?.focus(); }}>Remove</button>
        </ColorField>
      ))}
    </div>
    <button className="add" ref={addButton} onClick={add}>{addLabel}</button>
  </>;
}
