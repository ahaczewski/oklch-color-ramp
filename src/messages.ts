import { useState } from 'react';
import { useRamp } from './store';

/** A status message that disappears when the ramp changes. */
export const useMessage = () => {
  const settings = useRamp(state => state.settings);
  const [message, setMessage] = useState({ text: '', settings });
  const say = (text: string) => setMessage({ text, settings: useRamp.getState().settings });
  return [message.settings === settings ? message.text : '', say] as const;
};

/** Copies text and returns the message to show. */
export const copy = async (text: string, done = 'Copied') => {
  try {
    await navigator.clipboard.writeText(text);
    return done;
  } catch {
    return copySelected(text) ? done : `Could not copy: ${text}`;
  }
};

// Some browsers inside other apps refuse the Clipboard API but still allow this.
const copySelected = (text: string) => {
  const holder = document.createElement('span');
  holder.textContent = text;
  document.body.append(holder);
  getSelection()?.selectAllChildren(holder);
  const copied = document.execCommand('copy');
  holder.remove();
  return copied;
};
