import { useMemo, useRef, useState } from 'react';
import { copy, useMessage } from './messages';
import { rampOf, readColors, readRamp, type Settings } from './ramp';
import { canSave, useRamp, useSaved } from './store';

const readers = {
  colors: { read: readColors, label: 'Paste colors here', help: 'Paste 3 to 26 hex colors separated by commas.' },
  ramp: { read: readRamp, label: 'Paste ramp here', help: 'Paste the text you got from Copy ramp.' },
};
type Kind = keyof typeof readers;

export function CopySave({ settings, colors }: { settings: Settings; colors: string[] }) {
  const update = useRamp(state => state.update);
  const { ramps, save, remove } = useSaved();
  const [message, say] = useMessage();
  const [pasting, setPasting] = useState<Kind | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const close = () => { setPasting(null); opener.current?.focus(); };
  const paste = (text: string) => {
    const { read, help } = readers[pasting!], ramp = read(text);
    if (!ramp) return say(help);
    update(ramp);
    close();
    say('Pasted');
  };
  const saveRamp = () => {
    let kept = canSave();
    try {
      save(settings);
    } catch {
      kept = false; // storage is full
    }
    say(kept ? '' : 'Your browser did not store this ramp, so it will be gone when you close the page. Use Copy ramp to keep it.');
  };
  const pasteButton = (kind: Kind) => (
    <button aria-expanded={pasting === kind} onClick={e => {
      opener.current = e.currentTarget;
      say('');
      if (pasting === kind) close();
      else setPasting(kind);
    }}>Paste {kind}</button>
  );

  return (
    <section className="saved" aria-label="Copy and save">
      <button onClick={async () => say(await copy(colors.join(',')))}>Copy colors</button>
      {pasteButton('colors')}
      <button onClick={async () => say(await copy(JSON.stringify(settings)))}>Copy ramp</button>
      {pasteButton('ramp')}
      {pasting && (
        <input type="text" className="paste" key={pasting} autoFocus spellCheck={false} autoComplete="off"
          placeholder={readers[pasting].label} aria-label={readers[pasting].label}
          onPaste={e => { e.preventDefault(); paste(e.clipboardData.getData('text')); }}
          onKeyDown={e => {
            if (e.key !== 'Enter') return;
            e.preventDefault(); // or the same keypress clicks the button that gets focus next
            paste(e.currentTarget.value);
          }} />
      )}
      <button onClick={saveRamp}>Save ramp</button>
      <ul>
        {ramps.map(ramp => <SavedRamp key={ramp.id} settings={ramp.settings} onLoad={() => update(ramp.settings)} onDelete={() => remove(ramp.id)} />)}
      </ul>
      {ramps.length === 0 && <span>No saved ramps yet.</span>}
      <output>{message}</output>
    </section>
  );
}

function SavedRamp({ settings, onLoad, onDelete }: { settings: Settings; onLoad: () => void; onDelete: () => void }) {
  // Deleting cannot be undone, so it takes a second click.
  const [sure, setSure] = useState(false);
  const name = `${settings.start} to ${settings.end}`;
  const colors = useMemo(() => rampOf(settings), [settings]);
  const stripes = colors.map((color, i, all) => `${color} ${(i / all.length) * 100}% ${((i + 1) / all.length) * 100}%`);
  return (
    <li>
      <button className="load" style={{ background: `linear-gradient(90deg,${stripes})` }} title={`Load ${name}`} aria-label={`Load ${name}`} onClick={onLoad} />
      <button className="drop" aria-label={`${sure ? 'Confirm deleting' : 'Delete'} ${name}`} onClick={sure ? onDelete : () => setSure(true)}>
        {sure ? 'Sure?' : 'Delete'}
      </button>
    </li>
  );
}
