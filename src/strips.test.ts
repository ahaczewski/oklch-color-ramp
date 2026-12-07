import { expect, test } from 'vitest';
import { formatOklch, inSrgb, toLch } from './color';
import { edgesOf, gradientOf, outsideSpans, snapTo, valueOf, withValue } from './strips';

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
