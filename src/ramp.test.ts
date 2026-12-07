import { expect, test } from 'vitest';
import { toLch } from './color';
import { colorsOf, defaults, rampOf } from './ramp';

const flat = (height: number) => [0, height, 0.33, height, 0.67, height, 1, height];
const degrees = (color: string) => (toLch(color).h * 180) / Math.PI;

test('the hue shift turns the mixed color, not the other way round', () => {
  const red = degrees('#ff0000');
  // Fully mixed into red, then turned 45 degrees: every color ends up at red's hue plus 45.
  for (const color of rampOf({ ...defaults, mix: '#ff0000', mixAmount: 100, hue: flat(0.75) }).slice(1, -1)) {
    expect(degrees(color)).toBeCloseTo(red + 45, 0);
  }
});

test('colors that leave sRGB are marked, and only those', () => {
  expect(colorsOf(defaults).some(([, outside]) => outside)).toBe(false);
  const pasted = ['#111111', '#7a3a7a', '#0588fe', '#eeeeee'];
  expect(colorsOf({ ...defaults, count: 2, pasted }).map(([color, outside]) => [color, outside])).toEqual(pasted.map(color => [color, false]));
  // Doubled chroma takes most colors of a vivid ramp out of sRGB. Those come back with less than double.
  const vivid = { ...defaults, start: '#003a8c', end: '#ffd84d' };
  const doubled = colorsOf({ ...vivid, chroma: flat(1) }), base = rampOf(vivid);
  expect(doubled.filter(([, outside]) => outside).length).toBeGreaterThan(5);
  doubled.forEach(([color, outside], i) => {
    if (outside) expect(toLch(color).C).toBeLessThan(2 * toLch(base[i]).C - 0.001);
    else expect(toLch(color).C).toBeCloseTo(2 * toLch(base[i]).C, 2);
  });
});
