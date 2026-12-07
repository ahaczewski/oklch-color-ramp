import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { backgroundsOf, colorsOf, defaults, readSettings, type Settings, type Shown } from './ramp';

/** Where a compared color came from. */
export type Source = { type: 'step' | 'background'; i: number } | { type: 'end' };
type Pick = { color: Shown; source?: Source };

const colorAt = (source: Source, settings: Settings) => {
  const colors = colorsOf(settings);
  if (source.type === 'background') return backgroundsOf(settings, colors)[source.i];
  // The end color moves when the count changes, so only a pick of the end itself may land on it.
  return source.type === 'end' ? colors[colors.length - 1] : colors.slice(0, -1)[source.i];
};

// Compared by value: a Reset to what is already there must not drop pasted colors.
const shaping = ['start', 'end', 'middles', 'count', 'points'] as const;

// Remembering the current ramp is a convenience, so a full storage must not stop anyone from changing it.
const forgiving = createJSONStorage(() => {
  const storage = window.localStorage;
  return {
    getItem: key => storage.getItem(key),
    removeItem: key => storage.removeItem(key),
    setItem: (key, value) => { try { storage.setItem(key, value); } catch { /* not remembered */ } },
  };
});

type RampStore = {
  settings: Settings;
  /** Up to two colors compared side by side. They follow changes to the ramp. */
  picks: Pick[];
  turn: number;
  /** Mark colors that sRGB cannot show. A preference of this browser, not part of the ramp. */
  markOutside: boolean;
  setMarkOutside: (mark: boolean) => void;
  /** Paint and name colors outside sRGB by their hex fallback instead of their oklch. A preference of this browser. */
  showFallback: boolean;
  setShowFallback: (show: boolean) => void;
  update: (patch: Partial<Settings>) => void;
  /** Removes one of the added backgrounds, by its index in moreBgs. */
  removeBackground: (index: number) => void;
  /** Adds a color to the comparison, replacing the left and the right one in turn. Returns the color. */
  pick: (source: Source) => Shown;
};

export const useRamp = create<RampStore>()(persist(immer((set, get) => ({
  settings: defaults,
  picks: [],
  turn: 0,
  markOutside: true,
  setMarkOutside: mark => set({ markOutside: mark }),
  showFallback: false,
  setShowFallback: show => set({ showFallback: show }),
  update: patch => {
    const before = get().settings;
    const settings = { ...before, ...patch };
    if (!('pasted' in patch) && shaping.some(key => JSON.stringify(settings[key]) !== JSON.stringify(before[key]))) settings.pasted = null;
    set(state => {
      state.settings = settings;
      for (const pick of state.picks) {
        // A color that no longer exists stays as it was.
        if (pick.source) pick.color = colorAt(pick.source, settings) ?? pick.color;
      }
    });
  },
  removeBackground: index => {
    set(state => {
      for (const pick of state.picks) {
        if (pick.source?.type !== 'background') continue;
        if (pick.source.i === index + 2) delete pick.source;
        else if (pick.source.i > index + 2) pick.source.i--;
      }
    });
    get().update({ moreBgs: get().settings.moreBgs.filter((_, i) => i !== index) });
  },
  pick: source => {
    const color = colorAt(source, get().settings);
    set(state => {
      state.picks[state.turn] = { color, source };
      state.turn = 1 - state.turn;
    });
    return color;
  },
})), {
  name: 'oklch-color-ramp',
  storage: forgiving,
  partialize: ({ settings, markOutside, showFallback }) => ({ settings, markOutside, showFallback }),
  merge: (stored, now) => {
    const { settings, markOutside, showFallback } = (stored ?? {}) as Partial<RampStore>;
    return { ...now, settings: readSettings(settings) ?? now.settings, markOutside: typeof markOutside === 'boolean' ? markOutside : now.markOutside,
      showFallback: typeof showFallback === 'boolean' ? showFallback : now.showFallback };
  },
}));

type SavedRamp = { id: string; settings: Settings };
type SavedStore = {
  /** Newest first. */
  ramps: SavedRamp[];
  save: (settings: Settings) => void;
  remove: (id: string) => void;
};

const savedName = 'oklch-color-ramp-saved';

// Apart from useRamp, so that a tab which only edits its ramp never writes the saved ones.
export const useSaved = create<SavedStore>()(persist(immer(set => ({
  ramps: [],
  save: settings => {
    reloadSaved();
    set(state => { state.ramps.unshift({ id: crypto.randomUUID(), settings }); });
  },
  remove: id => {
    reloadSaved();
    set(state => { state.ramps = state.ramps.filter(ramp => ramp.id !== id); });
  },
})), {
  name: savedName,
  merge: (stored, now) => {
    const ramps = (stored as Partial<SavedStore> | undefined)?.ramps;
    if (!Array.isArray(ramps)) return now;
    return { ...now, ramps: ramps.flatMap(ramp => {
      const settings = readSettings(ramp?.settings);
      return settings ? [{ id: String(ramp.id), settings }] : [];
    }) };
  },
}));

/** False when the browser blocks storage. Zustand then leaves out `persist`, whatever its type says. */
export const canSave = () => Boolean(useSaved.persist);

// Another tab may have saved or deleted ramps since this one last looked.
const reloadSaved = () => { if (canSave()) void useSaved.persist.rehydrate(); };
window.addEventListener('storage', e => { if (e.key === savedName) reloadSaved(); });
