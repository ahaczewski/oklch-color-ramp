/** Colors are lowercase '#rrggbb' or 'oklch(L C H)' strings everywhere, with L and C to 3 decimals and H to 1. */
export type Lch = { L: number; C: number; h: number };

export const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Reads '#rgb' or '#rrggbb', with or without the '#'. Undefined for anything else. */
export const parseHex = (text: string): string | undefined => {
  const digits = text.trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1].toLowerCase();
  return digits && '#' + (digits.length === 3 ? digits.replace(/./g, '$&$&') : digits);
};

const number = (text: string, unit: string) => {
  const digits = text.toLowerCase().endsWith(unit) ? text.slice(0, text.length - unit.length) : text;
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(digits) ? Number(digits) : NaN;
};

const parseOklch = (text: string): Lch | undefined => {
  const parts = text.trim().match(/^oklch\(\s*(\S+)\s+(\S+)\s+([^\s)]+)\s*\)$/i)?.slice(1);
  if (!parts) return;
  const L = parts[0].endsWith('%') ? number(parts[0], '%') / 100 : number(parts[0], ''), C = number(parts[1], ''), h = number(parts[2], 'deg');
  if (!(L >= 0 && L <= 1 && C >= 0 && C <= 0.37 && Number.isFinite(h))) return;
  return { L, C, h: (h * Math.PI) / 180 };
};

/** Canonical oklch text. The hue is turned into [0, 360) and rounded before it is wrapped, so 359.96 gives 0.0. */
export const formatOklch = ({ L, C, h }: Lch) => {
  const degrees = ((Math.round(((h * 180) / Math.PI) * 10) / 10) % 360 + 360) % 360;
  return `oklch(${L.toFixed(3)} ${C.toFixed(3)} ${degrees.toFixed(1)})`;
};

/** Reads a hex color (see parseHex) or 'oklch(L C H)'. Gives canonical text, or undefined for anything else. */
export const parseColor = (text: string): string | undefined => {
  const lch = parseOklch(text);
  return lch ? formatOklch(lch) : parseHex(text);
};

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const linearRgb = (hex: string) => channels(hex).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));

// sRGB <-> OKLCH, matrices from Bjorn Ottosson's OKLab reference.
/** Lightness, chroma and hue (radians) of a hex or oklch color. Oklch text keeps its numbers, even the hue of a grey. */
export const toLch = (color: string): Lch => {
  const written = parseOklch(color);
  if (written) return written;
  const [r, g, b] = linearRgb(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, C: Math.hypot(A, B), h: Math.atan2(B, A) };
};

const lchToLinear = (L: number, C: number, h: number) => {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

const inGamut = (rgb: number[]) => rgb.every(v => v > -1e-4 && v < 1.0001);

// Counts the colors lchToHex had to pull into sRGB, so checkGamut can tell whether some work made any.
let pulledIn = 0;

/** Runs work and also tells whether it asked for a color sRGB cannot show, which then lost chroma to fit. */
export const checkGamut = <T>(work: () => T): [T, boolean] => {
  const before = pulledIn, result = work();
  return [result, pulledIn !== before];
};

/** Whether the color fits in sRGB, with the tolerance lchToHex uses. */
export const inSrgb = ({ L, C, h }: Lch) => inGamut(lchToLinear(L, C, h));

/** A color outside sRGB gives up chroma and keeps its lightness and hue. */
export const lchToHex = (L: number, C: number, h: number) => {
  if (!inGamut(lchToLinear(L, C, h))) {
    pulledIn++;
    let lo = 0;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + C) / 2;
      if (inGamut(lchToLinear(L, mid, h))) lo = mid;
      else C = mid;
    }
    C = lo;
  }
  return '#' + lchToLinear(L, C, h).map(v => {
    v = clamp(v);
    v = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(v * 255).toString(16).padStart(2, '0');
  }).join('');
};

const weigh = (rgb: number[], weights: number[]) => rgb.reduce((sum, v, i) => sum + v * weights[i], 0);

/** WCAG 2 contrast ratio, 1 to 21. */
export const contrast = (a: string, b: string) => {
  const [lo, hi] = [a, b].map(hex => weigh(linearRgb(hex), [0.2126, 0.7152, 0.0722])).sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
};

/** APCA 0.0.98G-4g contrast. Dark text on light is positive, light on dark negative. */
export const apca = (text: string, bg: string) => {
  const [t, b] = [text, bg].map(hex => {
    const y = weigh(channels(hex).map(v => v ** 2.4), [0.2126729, 0.7151522, 0.072175]);
    return y > 0.022 ? y : y + (0.022 - y) ** 1.414;
  });
  const raw = 1.14 * (b > t ? b ** 0.56 - t ** 0.57 : b ** 0.65 - t ** 0.62);
  return Math.abs(b - t) < 0.0005 || Math.abs(raw) < 0.1 ? 0 : (raw - Math.sign(raw) * 0.027) * 100;
};

/** Black or white, whichever reads better on the background. */
export const textOn = (bg: string) => (contrast(bg, '#ffffff') > contrast(bg, '#000000') ? '#fff' : '#000');

/** Name and display value of each comparison. APCA takes color as the text and other as its background. */
export const compare = (color: string, other: string): [string, string][] => {
  const light = Math.round((toLch(color).L - toLch(other).L) * 1000) / 10;
  // Contrasts are rounded toward zero, so 4.499 never reads as a 4.50 pass.
  const ratio = Math.floor(contrast(color, other) * 100 + 1e-6) / 100;
  const lc = Math.trunc(apca(color, other) * 10) / 10;
  return [
    ['Rel. L', (light < 0 ? '−' : '+') + Math.abs(light).toFixed(1)],
    ['WCAG', `${ratio.toFixed(2)}:1`],
    ['APCA', lc.toFixed(1).replace('-', '−')],
  ];
};

const distance = (a: Lch, b: Lch) => Math.hypot(b.L - a.L, b.C - a.C, 2 * Math.sqrt(a.C * b.C) * Math.sin((b.h - a.h) / 2));

/** CSS-style cubic bezier easing: handles as [x1, y1, x2, y2], running from height `from` to height `to`. */
export const bezier = ([x1, y1, x2, y2]: number[], from = 0, to = 1) => (x: number) => {
  const at = (s: number, p: number, q: number, a = 0, b = 1) =>
    a * (1 - s) ** 3 + 3 * (1 - s) ** 2 * s * p + 3 * (1 - s) * s * s * q + b * s ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid, x1, x2) < x) lo = mid;
    else hi = mid;
  }
  return at(lo, y1, y2, from, to);
};

/**
 * The color at t on a path from the first stop (t = 0) to the last (t = 1).
 * Lightness changes evenly with t. Chroma and hue follow a monotone cubic (PCHIP) through every middle stop.
 */
export const rampPath = (stops: string[]) => {
  const lch = stops.map(toLch), grey = (c: Lch) => c.C < 1e-4;
  let total = 0;
  const parts = lch.slice(1).map((b, i) => {
    const a = lch[i], turn = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h));
    const hue = grey(a) || grey(b) ? 0 : turn, light = b.L - a.L;
    // Stops of nearly equal lightness still need room, or the hue would jump between them.
    const width = Math.max(Math.abs(light), distance(a, b) / 5) + 1e-6, start = total;
    total += width;
    // Greys have no hue, so they borrow the other end's.
    return { start, width, L: a.L, light, from: [a.C, grey(a) ? b.h : a.h], delta: [b.C - a.C, hue] };
  });
  const slope = (k: number, c: number) => parts[k].delta[c] / parts[k].width;
  const tangent = (k: number, c: number) => {
    if (k === 0) return slope(0, c);
    if (k === parts.length) return slope(k - 1, c);
    const before = slope(k - 1, c), after = slope(k, c);
    if (before * after <= 0) return 0;
    const w1 = 2 * parts[k].width + parts[k - 1].width, w2 = parts[k].width + 2 * parts[k - 1].width;
    return (w1 + w2) / (w1 / before + w2 / after);
  };
  return (fraction: number) => {
    const t = fraction * total;
    const k = parts.findLastIndex(part => part.start <= t), { start, width, L, light, from, delta } = parts[k];
    const u = (t - start) / width;
    const smooth = (c: number) => from[c] + delta[c] * (3 - 2 * u) * u * u
      + width * (tangent(k, c) * u * (1 - u) ** 2 - tangent(k + 1, c) * u * u * (1 - u));
    return lchToHex(L + light * u, smooth(0), smooth(1));
  };
};

/** The first stop, n colors in between at equal steps of t on rampPath, and the last stop. */
export const makeRamp = (stops: string[], n: number, ease = (x: number) => x) => {
  const path = rampPath(stops);
  return [stops[0], ...Array.from({ length: n }, (_, i) => path(ease((i + 1) / (n + 1)))), stops[stops.length - 1]];
};

/** The fewest middle stops whose ramp stays close to every given color. */
export const findMiddles = (all: string[]) => {
  const lch = all.map(toLch), keep = [0, all.length - 1];
  for (;;) {
    const curve = makeRamp(keep.map(i => all[i]), 300).map(toLch);
    const off = lch.map(color => Math.min(...curve.map(point => distance(color, point))));
    const worst = off.indexOf(Math.max(...off));
    if (off[worst] < 0.02 || keep.includes(worst)) return keep.slice(1, -1).map(i => all[i]);
    keep.push(worst);
    keep.sort((a, b) => a - b);
  }
};

/** Moves hue and chroma toward mix by amount (0 to 1). Lightness stays, so a ramp keeps its steps. */
export const tint = (color: string, mix: string, amount: number) => {
  if (!amount) return color;
  const from = toLch(color), to = toLch(mix);
  const [a, b] = [Math.cos, Math.sin].map(axis => from.C * axis(from.h) * (1 - amount) + to.C * axis(to.h) * amount);
  return lchToHex(from.L, Math.hypot(a, b), Math.atan2(b, a));
};

/** Turns the hue by degrees and multiplies the chroma. Lightness stays. */
export const shift = (color: string, degrees: number, chroma = 1) => {
  if (!degrees && chroma === 1) return color;
  const { L, C, h } = toLch(color);
  return lchToHex(L, C * chroma, h + (degrees * Math.PI) / 180);
};
