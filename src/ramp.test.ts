import { expect, test } from 'vitest';
import { toLch } from './color';
import { defaults, rampOf } from './ramp';

const flat = (height: number) => [0, height, 0.33, height, 0.67, height, 1, height];
const degrees = (color: string) => (toLch(color).h * 180) / Math.PI;

test('the hue shift turns the mixed color, not the other way round', () => {
  const red = degrees('#ff0000');
  // Fully mixed into red, then turned 45 degrees: every color ends up at red's hue plus 45.
  for (const color of rampOf({ ...defaults, mix: '#ff0000', mixAmount: 100, hue: flat(0.75) }).slice(1, -1)) {
    expect(degrees(color)).toBeCloseTo(red + 45, 0);
  }
});
