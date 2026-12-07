import { expect, test } from 'vitest';
import { formatOklch, inSrgb, toLch, type Lch } from './color';
import { edgesOf, gradientOf, outsideSpans, ranges, snapTo, valueOf, withValue, type Channel } from './strips';

const grey = toLch('oklch(0.500 0.000 120.0)'), red = toLch('oklch(0.630 0.250 29.0)');
test('greys never leave sRGB along lightness', () => expect(outsideSpans(grey, 'L')).toEqual([]));
test('chroma runs out at one edge', () => {
  const [edge] = edgesOf(grey, 'C');
  expect(edgesOf(grey, 'C')).toHaveLength(1);
  expect(inSrgb(withValue(grey, 'C', edge - 1e-4))).toBe(true);
  expect(inSrgb(withValue(grey, 'C', edge + 1e-4))).toBe(false);
  expect(outsideSpans(grey, 'C')).toEqual([[expect.closeTo(edge / 0.37, 5), 1]]);
});
test('a vivid color leaves sRGB at both lightness ends and at some hues', () => {
  expect(outsideSpans(red, 'L').length).toBe(2);
  expect(edgesOf(red, 'H').length).toBeGreaterThanOrEqual(2);
});
test('snapping lands just inside sRGB and only when close', () => {
  const [edge] = edgesOf(grey, 'C');
  const snapped = snapTo(grey, 'C', edge + 0.004, 0.005);
  expect(Math.abs(snapped - edge)).toBeLessThan(0.001);
  expect(inSrgb(toLch(formatOklch(withValue(grey, 'C', snapped))))).toBe(true);
  expect(snapTo(grey, 'C', edge + 0.02, 0.005)).toBe(edge + 0.02);
});
test('hue is in degrees on its strip', () => {
  expect(valueOf(grey, 'H')).toBeCloseTo(120);
  expect(valueOf(withValue(grey, 'H', 359.5), 'H')).toBeCloseTo(359.5);
});
test('strips paint fallback colors', () => expect(gradientOf(red, 'H').match(/#[0-9a-f]{6}/g)).toHaveLength(48));

// The color as the picker stores it: snapped channel set, the others rounded by formatOklch.
const stored = (c: Lch, ch: Channel, v: number) => toLch(formatOklch(withValue(c, ch, v)));
// Hex colors, so the channels the picker holds are unrounded.
const hexes = Array.from({ length: 216 }, (_, i) => '#' + [i % 6, Math.floor(i / 6) % 6, Math.floor(i / 36)].map(k => (k * 49 + 10).toString(16).padStart(2, '0')).join(''));
test('a snap from an unrounded color is always stored inside sRGB', () => {
  for (const hex of hexes) {
    const c = toLch(hex);
    for (const ch of ['L', 'C', 'H'] as const) {
      const { max } = ranges[ch];
      // Edges move a little when the other channels are rounded for storing.
      const edges = edgesOf(toLch(formatOklch(c)), ch);
      for (const edge of edges) {
        for (const off of [-0.01, 0.01]) {
          const snapped = snapTo(c, ch, edge + off * max, 0.02 * max);
          expect(inSrgb(stored(c, ch, snapped)), `${hex} ${ch} ${edge}`).toBe(true);
          expect(Math.min(...edges.map(e => Math.abs(snapped - e))), `${hex} ${ch} ${edge}`).toBeLessThan(0.005 * max);
        }
      }
    }
  }
});
test('hue snaps across the wrap stay in range and inside sRGB', () => {
  // Hue edges at 359.968, 359.995, 0.003 and 0.015 degrees.
  for (const text of ['oklch(0.609 0.247 180.0)', 'oklch(0.652 0.258 180.0)', 'oklch(0.708 0.202 180.0)', 'oklch(0.614 0.249 180.0)']) {
    const c = toLch(text), edge = edgesOf(c, 'H').find(e => e < 0.05 || e > 359.95)!;
    for (const v of [359.5, 0.5]) {
      const snapped = snapTo(c, 'H', v, 1);
      expect(snapped).toBeGreaterThanOrEqual(0);
      expect(snapped).toBeLessThan(360);
      if (Math.abs(edge - v) > 1) continue;
      expect(inSrgb(stored(c, 'H', snapped))).toBe(true);
      expect(Math.min(Math.abs(snapped - edge), 360 - Math.abs(snapped - edge))).toBeLessThan(0.2);
    }
  }
});
test('the nearer of two edges in reach wins', () => {
  const [low, high] = edgesOf(red, 'L');
  expect(snapTo(red, 'L', low + 0.01, 1)).toBeCloseTo(low, 2);
  expect(snapTo(red, 'L', high - 0.01, 1)).toBeCloseTo(high, 2);
  expect(inSrgb(stored(red, 'L', snapTo(red, 'L', high - 0.01, 1)))).toBe(true);
});
