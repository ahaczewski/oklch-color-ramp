import { expect, test } from 'vitest';
import { toLch } from './color';
import { colorsOf, defaults, rampOf } from './ramp';

const hexes = (s: Parameters<typeof rampOf>[0]) => rampOf(s).join(',');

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
  expect(colorsOf(defaults).some(c => c.outside)).toBe(false);
  const pasted = ['#111111', '#7a3a7a', '#0588fe', '#eeeeee'];
  expect(colorsOf({ ...defaults, count: 2, pasted }).map(c => [c.hex, c.outside])).toEqual(pasted.map(color => [color, false]));
  // Doubled chroma takes most colors of a vivid ramp out of sRGB. Those come back with less than double.
  const vivid = { ...defaults, start: '#003a8c', end: '#ffd84d' };
  const doubled = colorsOf({ ...vivid, chroma: flat(1) }), base = rampOf(vivid);
  expect(doubled.filter(c => c.outside).length).toBeGreaterThan(5);
  doubled.forEach(({ hex: color, outside }, i) => {
    if (outside) expect(toLch(color).C).toBeLessThan(2 * toLch(base[i]).C - 0.001);
    else expect(toLch(color).C).toBeCloseTo(2 * toLch(base[i]).C, 2);
  });
});

test('plain ramps keep their exact colors', () => {
  expect(hexes(defaults)).toBe('#0a3d2e,#22503b,#386447,#4f7754,#688c61,#82a06e,#9db57b,#b9c988,#d7de97,#f6f2a6');
  expect(hexes({ ...defaults, start: '#003a8c', end: '#ffd84d', middles: ['#0588fe'], count: 5 }))
    .toBe('#003a8c,#0152b3,#006cdc,#0588fe,#00b6e0,#37e092,#ffd84d');
});

test('a start color outside sRGB is marked and falls back', () => {
  const [first] = colorsOf({ ...defaults, start: 'oklch(0.300 0.300 2.4)' });
  expect(first).toMatchObject({ outside: true, oklch: 'oklch(0.300 0.300 2.4)' });
  const { L, C } = toLch(first.hex);
  expect(Math.abs(L - 0.3)).toBeLessThan(0.003);
  expect(C).toBeLessThan(0.3);
});
