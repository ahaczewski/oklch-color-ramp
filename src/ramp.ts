import { bezier, findMiddles, formatOklch, inSrgb, lchToHex, parseColor, parseHex, rampPath, shift, tint, toLch, type Lch } from './color';

/** Everything that defines a ramp. Also the format of copied and saved ramps, so renaming a field breaks those. */
export type Settings = {
  start: string;
  end: string;
  middles: string[];
  /** Colors between start and end, 1 to 24. */
  count: number;
  /** Lightness curve handles: x1, y1, x2, y2, each 0 to 1. Handles on the diagonal give equal steps. */
  points: number[];
  /** Hue curve as x, y pairs: start, two handles, end. Height .5 is no shift, 0 and 1 are 90 degrees either way. */
  hue: number[];
  /** Chroma curve, shaped like hue. Height .5 keeps the chroma, 0 takes all of it away, 1 doubles it. */
  chroma: number[];
  mix: string;
  /** Percent. */
  mixAmount: number;
  bgMode: 'ends' | 'custom';
  bg: string;
  bg2: string;
  moreBgs: string[];
  /** Pasted colors, shown as they are until a setting that shapes the ramp changes. */
  pasted: string[] | null;
};

export const noShift = [0, 0.5, 0.33, 0.5, 0.67, 0.5, 1, 0.5];
export const linear = [0.33, 0.33, 0.67, 0.67];

export const defaults: Settings = {
  start: '#0a3d2e', end: '#f6f2a6', middles: [], count: 8,
  points: linear, hue: noShift, chroma: noShift,
  mix: '#0588fe', mixAmount: 0,
  bgMode: 'ends', bg: '#ffffff', bg2: '#121212', moreBgs: [],
  pasted: null,
};

// Exact on the diagonal, so equal steps give the same colors as ramps made before the curve was always on.
export const easeOf = ({ points: [x1, y1, x2, y2] }: Settings) => (x1 === y1 && x2 === y2 ? (x: number) => x : bezier([x1, y1, x2, y2]));

/** The ramp before mix, hue shift and chroma, as a color for each place from 0 (start) to count + 1 (end). */
const baseAt = (s: Settings) => {
  const path = rampPath([s.start, ...s.middles, s.end]), ease = easeOf(s), last = s.count + 1;
  return (i: number): Lch => {
    const given = s.pasted?.[i] ?? (i === 0 ? s.start : i === last ? s.end : undefined);
    return given ? toLch(given) : path(ease(i / last));
  };
};
export const baseOf = (s: Settings) => {
  const at = baseAt(s);
  return Array.from({ length: s.count + 2 }, (_, i) => at(i));
};

/** Mixes one color of baseOf, then turns its hue by degrees and multiplies its chroma. */
export const finish = (color: Lch, degrees: number, chroma: number, s: Settings) =>
  shift(tint(color, toLch(s.mix), s.mixAmount / 100), degrees, chroma);

const heightOf = (curve: number[]) => bezier(curve.slice(2, 6), curve[1], curve[7]);
// Both rounded, so a flat curve changes nothing at all. x runs from 0 at the start to 1 at the end.
export const hueAt = (s: Settings) => { const height = heightOf(s.hue); return (x: number) => Math.round((height(x) - 0.5) * 1800) / 10; };
export const chromaAt = (s: Settings) => { const height = heightOf(s.chroma); return (x: number) => Math.round(height(x) * 2000) / 1000; };

/** A color as shown: its true oklch text, whether sRGB cannot show it, and the hex it falls back to (less chroma when outside). */
export type Shown = { hex: string; oklch: string; outside: boolean };
export const shownOf = (c: Lch): Shown => ({ hex: lchToHex(c), oklch: formatOklch(c), outside: !inSrgb(c) });

/** The colors the user sees, start to end. */
export const colorsOf = (s: Settings): Shown[] => {
  const base = baseAt(s), hue = hueAt(s), chroma = chromaAt(s), last = s.count + 1;
  return Array.from({ length: last + 1 }, (_, i) => shownOf(finish(base(i), hue(i / last), chroma(i / last), s)));
};
/** What to paint a color with: its true oklch only when sRGB cannot show it and fallbacks are off. */
export const paint = (c: Shown, fallback: boolean) => (fallback || !c.outside ? c.hex : c.oklch);
/** The text that names a color: oklch, or its fallback hex. */
export const label = (c: Shown, fallback: boolean) => (fallback ? c.hex : c.oklch);
export const rampOf = (s: Settings) => colorsOf(s).map(c => c.hex);

export const backgroundsOf = (s: Settings, colors: Shown[]): Shown[] =>
  s.bgMode === 'custom' ? [s.bg, s.bg2, ...s.moreBgs].map(bg => shownOf(toLch(bg))) : [colors[0], colors[colors.length - 1]];

const isHex = (v: unknown) => typeof v === 'string' && parseHex(v) === v;
const isColor = (v: unknown) => typeof v === 'string' && parseColor(v) === v;
const isUnit = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1;
const isList = (v: unknown, test: (item: unknown) => boolean, min: number, max: number) =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(test);
const isWhole = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

/** Checks settings from outside: pasted text may come from anyone, and browser storage may be damaged. */
export const readSettings = (value: unknown): Settings | undefined => {
  if (typeof value !== 'object' || !value) return;
  const { moreBgs, hue, chroma, mix, pasted } = defaults;
  // Ramps copied before these settings existed get their defaults.
  const r = { moreBgs, hue, chroma, mix, mixAmount: 0, pasted, ...value } as Settings;
  // The first version of this tool copied numbers as text.
  const count = Number(r.count), mixAmount = Number(r.mixAmount);
  const valid = [r.start, r.end, r.mix, r.bg, r.bg2].every(isColor)
    && isList(r.middles, isColor, 0, 100) && isList(r.moreBgs, isColor, 0, 100)
    && isWhole(count, 1, 24) && isWhole(mixAmount, 0, 100)
    && isList(r.points, isUnit, 4, 4) && [r.hue, r.chroma].every(curve => isList(curve, isUnit, 8, 8) && curve[0] === 0 && curve[6] === 1)
    && ['ends', 'custom'].includes(r.bgMode)
    && (r.pasted === null || isList(r.pasted, isHex, count + 2, count + 2));
  if (!valid) return;
  const { start, end, middles, bgMode, bg, bg2 } = r;
  // Ramps copied before the curve was always on kept their handles even when set to equal steps.
  const points = (r as { mode?: string }).mode === 'linear' ? linear : r.points;
  return { start, end, middles, count, points, hue: r.hue, chroma: r.chroma, mix: r.mix, mixAmount, bgMode, bg, bg2, moreBgs: r.moreBgs, pasted: r.pasted };
};

/** Reads the text of "Copy ramp". */
export const readRamp = (text: string): Settings | undefined => {
  try {
    return readSettings(JSON.parse(text));
  } catch {
    return undefined;
  }
};

/** Reads 3 to 26 hex colors separated by commas, spaces or lines. Mix, hue shift and chroma are reset so they show as pasted. */
export const readColors = (text: string): Partial<Settings> | undefined => {
  const all = text.split(/[\s,]+/).filter(Boolean).map(parseHex);
  if (all.length < 3 || all.length > 26 || !all.every(color => color !== undefined)) return;
  return {
    start: all[0], end: all[all.length - 1], count: all.length - 2, points: linear,
    middles: findMiddles(all), pasted: all, mixAmount: 0, hue: noShift, chroma: noShift,
  };
};
