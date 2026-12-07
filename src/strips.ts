import { formatOklch, inSrgb, lchToHex, toLch, type Lch } from './color';

export type Channel = 'L' | 'C' | 'H';

export const ranges: Record<Channel, { name: string; max: number; step: number; digits: number }> = {
  L: { name: 'Lightness', max: 1, step: 0.01, digits: 3 },
  C: { name: 'Chroma', max: 0.37, step: 0.005, digits: 3 },
  H: { name: 'Hue', max: 360, step: 1, digits: 1 },
};

const RAD = Math.PI / 180;

/** The channel's value; hue is in degrees, [0, 360). */
export const valueOf = (c: Lch, ch: Channel) => (ch === 'L' ? c.L : ch === 'C' ? c.C : ((c.h / RAD) % 360 + 360) % 360);

/** A copy of the color with one channel set; hue is given in degrees. */
export const withValue = (c: Lch, ch: Channel, v: number): Lch =>
  ch === 'L' ? { ...c, L: v } : ch === 'C' ? { ...c, C: v } : { ...c, h: v * RAD };

const fits = (c: Lch, ch: Channel, v: number) => inSrgb(withValue(c, ch, v));

/** Sorted channel values where the color enters or leaves sRGB, found to 1e-6 of the strip range. */
export const edgesOf = (c: Lch, ch: Channel) => {
  const { max } = ranges[ch], samples = 128, edges: number[] = [];
  for (let i = 0; i < samples; i++) {
    let lo = (max * i) / samples, hi = (max * (i + 1)) / samples;
    const inside = fits(c, ch, lo);
    if (inside === fits(c, ch, hi)) continue;
    while (hi - lo > max * 1e-6) {
      const mid = (lo + hi) / 2;
      if (fits(c, ch, mid) === inside) lo = mid;
      else hi = mid;
    }
    edges.push((lo + hi) / 2);
  }
  return edges;
};

/** Parts of the strip outside sRGB, as [start, end] fractions of 0 to max. Hue spans are not merged across the wrap. */
export const outsideSpans = (c: Lch, ch: Channel) => {
  const { max } = ranges[ch], bounds = [0, ...edgesOf(c, ch), max], spans: [number, number][] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    if (!fits(c, ch, (bounds[i] + bounds[i + 1]) / 2)) spans.push([bounds[i] / max, bounds[i + 1] / max]);
  }
  return spans;
};

/** CSS gradient of the strip, painted with fallback hexes. */
export const gradientOf = (c: Lch, ch: Channel) => {
  const stops = Array.from({ length: 48 }, (_, i) => lchToHex(withValue(c, ch, (ranges[ch].max * i) / 47)));
  return `linear-gradient(90deg, ${stops.join(', ')})`;
};

/** The nearest sRGB edge within tolerance (channel units), rounded to the channel's digits and stepped to the inside, so the color stored with it is inside sRGB. Otherwise v. */
export const snapTo = (c: Lch, ch: Channel, v: number, tolerance: number) => {
  // The other channels as they will be stored, since their rounding moves the edge.
  const s = toLch(formatOklch(c));
  const edge = edgesOf(s, ch).reduce<number | undefined>((best, e) => (best === undefined || Math.abs(e - v) < Math.abs(best - v) ? e : best), undefined);
  if (edge === undefined || Math.abs(edge - v) > tolerance) return v;
  const { max, digits } = ranges[ch], unit = 10 ** -digits;
  const wrap = (x: number) => (ch === 'H' ? ((x % 360) + 360) % 360 : Math.min(max, Math.max(0, x)));
  const inward = fits(s, ch, edge - max * 1e-5) ? -1 : 1;
  for (let x = wrap(Number(edge.toFixed(digits))), i = 0; i <= max / unit; i++, x = wrap(Number((x + inward * unit).toFixed(digits)))) {
    if (inSrgb(toLch(formatOklch(withValue(s, ch, x))))) return x;
  }
  return v;
};
