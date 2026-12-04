import { bezier, findMiddles, makeRamp, parseHex, shiftHue, tint } from './color';

/** Everything that defines a ramp. Also the format of copied and saved ramps, so renaming a field breaks those. */
export type Settings = {
  start: string;
  end: string;
  middles: string[];
  /** Colors between start and end, 1 to 24. */
  count: number;
  mode: 'linear' | 'curve';
  /** Step curve handles: x1, y1, x2, y2, each 0 to 1. */
  points: number[];
  /** Hue curve as x, y pairs: start, two handles, end. Height .5 is no shift, 0 and 1 are 90 degrees either way. */
  hue: number[];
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

export const defaults: Settings = {
  start: '#0a3d2e', end: '#f6f2a6', middles: [], count: 8,
  mode: 'linear', points: [0.42, 0, 0.58, 1], hue: noShift,
  mix: '#0588fe', mixAmount: 0,
  bgMode: 'ends', bg: '#ffffff', bg2: '#121212', moreBgs: [],
  pasted: null,
};

export const easeOf = ({ mode, points }: Settings) => (mode === 'curve' ? bezier(points) : (x: number) => x);

/** The ramp before hue shift and mix. */
export const baseOf = (s: Settings) => s.pasted ?? makeRamp([s.start, ...s.middles, s.end], s.count, easeOf(s));

/** Applies a hue shift and the ramp's mix to one color of baseOf. */
export const finish = (color: string, degrees: number, s: Settings) => tint(shiftHue(color, degrees), s.mix, s.mixAmount / 100);

/** The colors the user sees: start, the colors in between, end. */
export const rampOf = (s: Settings) => {
  const height = bezier(s.hue.slice(2, 6), s.hue[1], s.hue[7]);
  // Rounded, so a flat curve is exactly no shift.
  return baseOf(s).map((color, i, all) => finish(color, Math.round((height(i / (all.length - 1)) - 0.5) * 1800) / 10, s));
};

export const backgroundsOf = (s: Settings, colors: string[]) =>
  s.bgMode === 'custom' ? [s.bg, s.bg2, ...s.moreBgs] : [colors[0], colors[colors.length - 1]];

const isHex = (v: unknown) => typeof v === 'string' && parseHex(v) === v;
const isUnit = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 1;
const isList = (v: unknown, test: (item: unknown) => boolean, min: number, max: number) =>
  Array.isArray(v) && v.length >= min && v.length <= max && v.every(test);
const isWhole = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;

/** Checks settings from outside: pasted text may come from anyone, and browser storage may be damaged. */
export const readSettings = (value: unknown): Settings | undefined => {
  if (typeof value !== 'object' || !value) return;
  const { moreBgs, hue, mix, pasted } = defaults;
  // Ramps copied before these settings existed get their defaults.
  const r = { moreBgs, hue, mix, mixAmount: 0, pasted, ...value } as Settings;
  // The first version of this tool copied numbers as text.
  const count = Number(r.count), mixAmount = Number(r.mixAmount);
  const valid = [r.start, r.end, r.mix, r.bg, r.bg2].every(isHex)
    && isList(r.middles, isHex, 0, 100) && isList(r.moreBgs, isHex, 0, 100)
    && isWhole(count, 1, 24) && isWhole(mixAmount, 0, 100)
    && isList(r.points, isUnit, 4, 4) && isList(r.hue, isUnit, 8, 8) && r.hue[0] === 0 && r.hue[6] === 1
    && ['linear', 'curve'].includes(r.mode) && ['ends', 'custom'].includes(r.bgMode)
    && (r.pasted === null || isList(r.pasted, isHex, count + 2, count + 2));
  if (!valid) return;
  const { start, end, middles, mode, points, bgMode, bg, bg2 } = r;
  return { start, end, middles, count, mode, points, hue: r.hue, mix: r.mix, mixAmount, bgMode, bg, bg2, moreBgs: r.moreBgs, pasted: r.pasted };
};

/** Reads the text of "Copy ramp". */
export const readRamp = (text: string): Settings | undefined => {
  try {
    return readSettings(JSON.parse(text));
  } catch {
    return undefined;
  }
};

/** Reads 3 to 26 hex colors separated by commas, spaces or lines. Hue shift and mix are reset so they show as pasted. */
export const readColors = (text: string): Partial<Settings> | undefined => {
  const all = text.split(/[\s,]+/).filter(Boolean).map(parseHex);
  if (all.length < 3 || all.length > 26 || !all.every(color => color !== undefined)) return;
  return {
    start: all[0], end: all[all.length - 1], count: all.length - 2, mode: 'linear',
    middles: findMiddles(all), pasted: all, mixAmount: 0, hue: noShift,
  };
};
