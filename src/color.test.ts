import { expect, test } from 'vitest';
import { apca, bezier, contrast, formatOklch, inSrgb, lchToHex, makeRamp, parseColor, shift, tint, toLch } from './color';

const lightness = (color: string) => toLch(color).L;

test('contrast matches the WCAG and APCA references', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  for (const [text, bg, lc] of [
    ['#888888', '#ffffff', 63.0565], ['#ffffff', '#888888', -68.5415], ['#000000', '#aaaaaa', 58.1463],
    ['#aaaaaa', '#000000', -56.2411], ['#112233', '#ddeeff', 91.6683], ['#ddeeff', '#112233', -93.0677],
    ['#112233', '#444444', 8.3233], ['#444444', '#112233', -7.5269], ['#777777', '#777777', 0],
  ] as const) expect(apca(text, bg)).toBeCloseTo(lc, 3);
});

test('hex colors survive a round trip through OKLCH', () => {
  for (const color of ['#ff0000', '#00ff00', '#0000ff', '#123456', '#000000', '#ffffff']) {
    expect(lchToHex(toLch(color))).toBe(color);
  }
});

test('a ramp keeps its ends and moves in equal lightness steps', () => {
  expect(makeRamp(['#000000', '#ffffff'], 1)[1]).toBe('#636363');
  const ramp = makeRamp(['#013264', '#0588fe', '#90c1fe'], 8);
  expect([ramp[0], ramp[9]]).toEqual(['#013264', '#90c1fe']);
  ramp.map(lightness).forEach((L, i, all) => expect(Math.abs(L - all[0] - ((all[9] - all[0]) * i) / 9)).toBeLessThan(0.003));
});

test('mix, hue shift and chroma change the color but not its lightness', () => {
  const plain = toLch('#123456');
  expect(tint(plain, toLch('#ff0000'), 0)).toBe(plain);
  expect(shift(plain, 0, 1)).toBe(plain);
  for (const hex of ['#013264', '#0588fe', '#90c1fe']) {
    const color = toLch(hex);
    for (const changed of [tint(color, toLch('#ff6600'), 0.1), shift(color, 40), shift(color, 0, 0.5)]) {
      expect(changed).not.toBe(color);
      expect(Math.abs(changed.L - color.L)).toBeLessThan(1e-9);
    }
  }
});

test('chroma at zero gives a grey of the same lightness', () => {
  const grey = shift(toLch('#0588fe'), 0, 0);
  expect(grey.C).toBeLessThan(1e-4);
  expect(grey.L).toBeCloseTo(toLch('#0588fe').L, 2);
});

test('bezier runs from its first to its last height', () => {
  expect(bezier([0.42, 0, 0.58, 1])(0.5)).toBeCloseTo(0.5);
  const curve = bezier([0.33, 0.5, 0.67, 0.5], 0.2, 0.9);
  expect([curve(0), curve(1)]).toEqual([0.2, expect.closeTo(0.9)]);
});

test('color text is hex or oklch, and comes back canonical', () => {
  expect(parseColor('#ABC')).toBe('#aabbcc');
  expect(parseColor('oklch(0.3 0.12 20)')).toBe('oklch(0.300 0.120 20.0)');
  expect(parseColor('OKLCH( 50% .1 380deg )')).toBe('oklch(0.500 0.100 20.0)');
  expect(parseColor('oklch(0.5 0.1 -20)')).toBe('oklch(0.500 0.100 340.0)');
  for (const bad of ['oklch(1.2 0 0)', 'oklch(0.5 0.5 0)', 'oklch(0.5 -0.1 0)', 'oklch(NaN 0 0)', 'oklch(0.5 0.1)', 'red', ''])
    expect(parseColor(bad)).toBeUndefined();
});

test('oklch text keeps its hue at zero chroma', () => {
  expect((toLch('oklch(0.500 0.000 120.0)').h * 180) / Math.PI).toBeCloseTo(120);
  expect(formatOklch(toLch('oklch(0.500 0.000 120.0)'))).toBe('oklch(0.500 0.000 120.0)');
});

test('sRGB tells hex colors from colors outside it', () => {
  expect(['#000000', '#ffffff', '#ff0000', '#0588fe'].every(hex => inSrgb(toLch(hex)))).toBe(true);
  expect(inSrgb(toLch('oklch(0.300 0.300 2.4)'))).toBe(false);
});
