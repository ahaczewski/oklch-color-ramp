import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { toLch } from './color';

let copied = '';
Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => { copied = text; } } });
Element.prototype.scrollIntoView = () => {};
// jsdom has no Popover API, so open or close a popover when its trigger is clicked, as browsers do.
const shown = new WeakSet<Element>();
if (!HTMLElement.prototype.showPopover) document.addEventListener('click', e => {
  const trigger = (e.target as Element).closest('[popovertarget]');
  const popover = trigger && document.getElementById(trigger.getAttribute('popovertarget')!);
  if (!popover) return;
  const newState = shown.has(popover) ? 'closed' : 'open';
  if (newState === 'open') shown.add(popover);
  else shown.delete(popover);
  for (const type of ['beforetoggle', 'toggle']) popover.dispatchEvent(Object.assign(new Event(type), { newState }));
});

/** Opens the page like a new visit: only browser storage carries over. */
const open = async () => {
  cleanup();
  vi.resetModules();
  const { App } = await import('./App');
  render(<App />);
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const click = (name: string | RegExp) => act(async () => { fireEvent.click(button(name)); });
// Only inputs: each picker is also labelled with its field's name.
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label, { selector: 'input, select' });
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const strip = (name: string) => screen.getByRole('slider', { name, hidden: true });
const now = (name: string) => strip(name).getAttribute('aria-valuenow');
const copy = async (what: 'colors' | 'ramp') => { await click(`Copy ${what}`); return copied; };
const paste = async (what: 'colors' | 'ramp', text: string) => {
  if (!screen.queryByLabelText(`Paste ${what} here`)) await click(`Paste ${what}`);
  fireEvent.paste(screen.getByLabelText(`Paste ${what} here`), { clipboardData: { getData: () => text } });
};
const near = (actual: string, expected: string) => {
  const a = actual.split(','), e = expected.split(',');
  expect(a).toHaveLength(e.length);
  a.forEach((color, i) => [1, 3, 5].forEach(k => expect(Math.abs(parseInt(color.slice(k, k + 2), 16) - parseInt(e[i].slice(k, k + 2), 16))).toBeLessThanOrEqual(1)));
};
const fallbacks = () => fireEvent.click(screen.getByLabelText('Show fallback colors'));
const compared = () => within(screen.getByLabelText('Comparison')).getAllByRole('button').map(slot => slot.textContent);

beforeEach(async () => { copied = ''; localStorage.clear(); await open(); });
afterEach(cleanup);

// Copied from the first version of this tool, which stored numbers as text.
const oldRamp = {
  start: '#12351f', end: '#c9efcf', count: '8', mode: 'linear', bgMode: 'ends', bg: '#ffffff', bg2: '#121212', mix: '#0588fe', mixAmount: '0',
  points: [0.42, 0, 0.58, 1], hue: [0, 0.7425454545454546, 0.33, 0.5, 0.67, 0.5, 1, 0.19418181818181812], middles: [], moreBgs: [], pasted: null,
};

test('ramps copied from the first version give the same colors', async () => {
  await paste('ramp', JSON.stringify(oldRamp));
  near(await copy('colors'), '#003436,#114841,#2b5b4d,#446f5b,#5c8269,#779678,#92aa86,#aebe96,#ced1a6,#f0e4b8');
  const { hue, ...older } = oldRamp;
  await paste('ramp', JSON.stringify({ ...older, start: '#222222', end: '#ffffff', mix: '#ff6600', mixAmount: '6' }));
  near(await copy('colors'), '#27201d,#3d3532,#524a47,#6a615e,#827975,#9b928e,#b5aca8,#d0c6c2,#ebe1dd,#ffffff');
  await paste('ramp', JSON.stringify({ ...oldRamp, mode: 'curve' }));
  near(await copy('colors'), '#003436,#003a34,#14473a,#325d4a,#557b62,#7e9d7f,#a5be99,#c6d6ad,#dfe3b6,#f0e4b8');
});

test('the lightness curve resets to equal steps', async () => {
  const linear = await copy('colors');
  fireEvent.keyDown(screen.getByRole('slider', { name: /Lightness curve handle 1/ }), { key: 'ArrowUp' });
  expect(await copy('colors')).not.toBe(linear);
  await click('Reset lightness curve');
  expect(await copy('colors')).toBe(linear);
});

test('resetting a curve that is already reset keeps pasted colors', async () => {
  const list = '#111111,#7a3a7a,#0588fe,#eeeeee';
  await paste('colors', list);
  await open();
  await click('Reset lightness curve');
  expect(await copy('colors')).toBe(list);
});

test('a copied ramp restores every setting', async () => {
  type('Start color', '#123');
  await click('Add middle color');
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'custom' } });
  await click('Add background');
  fireEvent.keyDown(screen.getByRole('slider', { name: /Chroma at end/ }), { key: 'ArrowUp' });
  const ramp = await copy('ramp'), colors = await copy('colors');
  localStorage.clear();
  await open();
  expect(await copy('ramp')).not.toBe(ramp);
  await paste('ramp', ramp);
  expect([await copy('ramp'), await copy('colors')]).toEqual([ramp, colors]);
});

test('pasted colors show exactly until a setting reshapes the ramp', async () => {
  const list = '#111111,#7a3a7a,#0588fe,#eeeeee';
  await paste('colors', list);
  expect(await copy('colors')).toBe(list);
  type('Mix amount', '10');
  type('Mix amount', '0');
  expect(await copy('colors')).toBe(list);
  type('Colors in between', '3');
  expect((await copy('colors')).split(',')).toHaveLength(5);
});

test('text that is not a valid ramp changes nothing', async () => {
  const before = await copy('ramp');
  const bad = ['', 'x', 'null', '5', '[]', '{}', ...[
    { start: 'red' }, { bg: '"><img src=x>' }, { mix: 'url(//x)' }, { middles: null }, { middles: Array(101).fill('#ffffff') }, { moreBgs: ['#FFF'] },
    { count: 0 }, { count: 25 }, { count: 1.5 }, { mixAmount: 101 }, { points: [0, 0, 2, 1] }, { hue: [0.2, 0.5, 0.3, 0.5, 0.6, 0.5, 1, 0.5] }, { chroma: [0, 0.5, 0.3, 0.5, 0.6, 0.5, 1, 2] }, { chroma: null }, { pasted: ['#ffffff'] },
    { start: 'oklch(0.3 0.1 250)' }, { start: 'oklch(1.200 0.000 0.0)' }, { pasted: Array(10).fill('#000000').with(3, 'oklch(0.500 0.000 0.0)') },
  ].map(change => JSON.stringify({ ...oldRamp, ...change }))];
  for (const text of bad) {
    await paste('ramp', text);
    expect(screen.getByText('Paste the text you got from Copy ramp.')).toBeTruthy();
  }
  await paste('colors', '#fff,#000');
  expect(screen.getByText(/Paste 3 to 26/)).toBeTruthy();
  expect(await copy('ramp')).toBe(before);
});

test('a start color typed as oklch shapes the ramp', async () => {
  const before = await copy('colors');
  type('Start color', 'oklch(0.3 0.1 250)');
  expect(JSON.parse(await copy('ramp')).start).toBe('oklch(0.300 0.100 250.0)');
  expect(await copy('colors')).not.toBe(before);
  expect(await copy('colors')).toMatch(/^#[0-9a-f]{6}(,#[0-9a-f]{6})+$/);
  type('Start color', 'oklch(0.3 0.5 250)');
  expect(field('Start color').getAttribute('aria-invalid')).toBe('true');
  expect(JSON.parse(await copy('ramp')).start).toBe('oklch(0.300 0.100 250.0)');
});

test('a pasted ramp may start with an oklch color', async () => {
  await paste('ramp', JSON.stringify({ ...oldRamp, start: 'oklch(0.300 0.100 250.0)' }));
  expect(JSON.parse(await copy('ramp')).start).toBe('oklch(0.300 0.100 250.0)');
});

test('compared colors follow the ramp and stay when their source is gone', async () => {
  expect(screen.queryByLabelText('Comparison')).toBeNull();
  fireEvent.change(screen.getByLabelText('Background'), { target: { value: 'custom' } });
  await click('Add background');
  await click('Add background');
  type('Background 3', '#330000');
  type('Background 4', '#003300');
  fallbacks();
  await click(/#330000/);
  expect(compared()).toEqual(['#330000', '']);
  expect(copied).toBe('#330000');
  await click('On background color #003300');
  type('Background 3', '#440000');
  expect(compared()).toEqual(['#440000', '#003300']);
  await click('Remove background 3');
  type('Background 3', '#005500');
  expect(compared()).toEqual(['#440000', '#005500']);
});

test('the current ramp and saved ramps survive a reload', async () => {
  expect(screen.getByText('No saved ramps yet.')).toBeTruthy();
  type('Start color', '#112233');
  await click('Save ramp');
  type('Start color', '#445566');
  await click('Save ramp');
  await open();
  expect(field('Start color')).toHaveProperty('value', '#445566');
  await click('Load #112233 to #f6f2a6');
  expect(field('Start color')).toHaveProperty('value', '#112233');
  await click('Delete #112233 to #f6f2a6');
  await click('Confirm deleting #112233 to #f6f2a6');
  await open();
  expect(screen.getAllByRole('button', { name: /^Load/ }).map(load => load.title)).toEqual(['Load #445566 to #f6f2a6']);
});

test('saving keeps ramps that another tab saved', async () => {
  await click('Save ramp');
  const first = localStorage.getItem('oklch-color-ramp-saved')!;
  const other = JSON.parse(first);
  other.state.ramps.push({ ...other.state.ramps[0], id: 'other tab' });
  localStorage.setItem('oklch-color-ramp-saved', JSON.stringify(other));
  await click('Save ramp');
  await open();
  expect(screen.getAllByRole('button', { name: /^Load/ })).toHaveLength(3);
});

test('damaged storage does not break the page', async () => {
  for (const damaged of ['{', '{"state":{"settings":{"start":5},"ramps":[null,{"id":1}]},"version":0}']) {
    localStorage.setItem('oklch-color-ramp', damaged);
    localStorage.setItem('oklch-color-ramp-saved', damaged);
    await open();
    expect(field('Start color')).toHaveProperty('value', '#0a3d2e');
  }
});

test('everything but saving works when storage is full', async () => {
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
  try {
    fallbacks();
    await click('On start color #0a3d2e');
    expect(copied).toBe('#0a3d2e');
    expect(compared()).toEqual(['#0a3d2e', '']);
    await click('Save ramp');
    expect(screen.getByText(/did not store this ramp/)).toBeTruthy();
  } finally {
    full.mockRestore();
  }
});

test('colors outside sRGB are marked until the marks are turned off', async () => {
  const marked = () => screen.queryAllByRole('button', { name: /outside sRGB/ }).length;
  expect(marked()).toBe(0);
  for (const end of ['Chroma at start', 'Chroma at end']) {
    for (let i = 0; i < 25; i++) fireEvent.keyDown(screen.getByRole('slider', { name: new RegExp(end) }), { key: 'ArrowUp' });
  }
  expect(marked()).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText('Mark colors outside sRGB'));
  expect(marked()).toBe(0);
  await open();
  expect(marked()).toBe(0);
  fireEvent.click(screen.getByLabelText('Mark colors outside sRGB'));
  expect(marked()).toBeGreaterThan(0);
});

test('a ramp stored before oklch loads with the same colors', async () => {
  const { hue, ...older } = oldRamp;
  localStorage.setItem('oklch-color-ramp', JSON.stringify({
    state: { settings: { ...older, count: 8, mixAmount: 0 }, markOutside: true }, version: 0,
  }));
  await open();
  expect(await copy('colors')).toBe('#12351f,#254730,#375a41,#4b6e54,#5e8267,#73977b,#88ac8f,#9dc2a4,#b3d8b9,#c9efcf');
});

test('colors read as oklch until fallbacks are shown, and always copy as hex', async () => {
  const swatch = screen.getAllByRole('button', { name: /Copy and compare oklch\(/ })[0];
  await act(async () => { fireEvent.click(swatch); });
  expect(copied).toMatch(/^#[0-9a-f]{6}$/);
  fallbacks();
  expect(swatch.getAttribute('aria-label')).toBe(`Copy and compare ${copied}`);
  expect(screen.queryAllByRole('button', { name: /oklch\(/ })).toHaveLength(0);
  expect(screen.getAllByRole('button', { name: /Copy and compare #22503b/ }).length).toBeGreaterThan(0);
  await open();
  expect(screen.queryAllByRole('button', { name: /oklch\(/ })).toHaveLength(0);
});

test('the fallback choice is read back only when it is true or false', async () => {
  const oklchLabels = () => screen.queryAllByRole('button', { name: /Copy and compare oklch\(/ }).length;
  for (const [stored, labels] of [['yes', true], [1, true], [null, true], [true, false], [false, true]] as const) {
    localStorage.setItem('oklch-color-ramp', JSON.stringify({ state: { showFallback: stored }, version: 0 }));
    await open();
    expect(oklchLabels() > 0, String(stored)).toBe(labels);
  }
});

test('copies are hex even for colors outside sRGB', async () => {
  type('Start color', 'oklch(0.300 0.300 2.4)');
  expect(await copy('colors')).toMatch(/^#[0-9a-f]{6}(,#[0-9a-f]{6})+$/);
  await click(/^On start color/);
  await click(/^Copy oklch\(/);
  expect(copied).toMatch(/^#[0-9a-f]{6}$/);
});

test('the picker moves the start color live', async () => {
  const colors = await copy('colors');
  await click('Pick start color');
  fireEvent.keyDown(strip('Lightness'), { key: 'ArrowUp' });
  expect(field('Start color').value).toMatch(/^oklch\(0\.\d{3} 0\.\d{3} \d+\.\d\)$/);
  expect(field('Start color').value.split(/[( ]/)[1]).toBe((toLch('#0a3d2e').L + 0.01).toFixed(3));
  expect(await copy('colors')).not.toBe(colors);
  const hue = Number(now('Hue'));
  fireEvent.keyDown(strip('Hue'), { key: 'ArrowUp', shiftKey: true });
  expect(Number(now('Hue'))).toBeCloseTo(hue + 10, 5);
});

test('a grey keeps its hue', async () => {
  await click('Pick start color');
  for (let i = 0; i < 100 && now('Chroma') !== '0'; i++) fireEvent.keyDown(strip('Chroma'), { key: 'ArrowDown' });
  expect(now('Chroma')).toBe('0');
  const hue = now('Hue'), end = field('Start color').value.split(' ')[2];
  fireEvent.keyDown(strip('Chroma'), { key: 'ArrowUp' });
  expect(now('Hue')).toBe(hue);
  expect(field('Start color').value).toMatch(/ 0\.005 /);
  expect(field('Start color').value.endsWith(` ${end}`)).toBe(true);
  await open();
  expect(field('Start color').value.endsWith(` ${end}`)).toBe(true);
});

test('the number beside a strip sets its value', async () => {
  await click('Pick start color');
  type('Chroma value', '0,123');
  expect(field('Start color').value).toContain(' 0.123 ');
  expect(now('Chroma')).toBe('0.123');
  expect(field('Chroma value').getAttribute('inputmode')).toBe('decimal');
  const start = field('Start color').value;
  for (const bad of ['0.5', '-1', 'abc']) {
    type('Chroma value', bad);
    expect(field('Chroma value').getAttribute('aria-invalid')).toBe('true');
    expect(field('Start color').value).toBe(start);
  }
  fireEvent.blur(field('Chroma value'));
  fireEvent.keyDown(strip('Chroma'), { key: 'ArrowUp' });
  expect(field('Chroma value').value).toBe('0.128');
});

test('typing a color moves the strips', async () => {
  await click('Pick start color');
  type('Start color', 'oklch(0.4 0.1 200)');
  expect(now('Hue')).toBe('200');
  expect(now('Lightness')).toBe('0.4');
});

test('every color field has the picker', async () => {
  await click('Add middle color');
  fireEvent.change(field('Background'), { target: { value: 'custom' } });
  for (const name of ['Start color', 'End color', 'Mix in color', 'Middle color 1', 'Background 1', 'Background 2']) {
    expect(button(`Pick ${name.toLowerCase()}`)).toBeTruthy();
  }
});

test('Home, End and Page keys move a strip far', async () => {
  await click('Pick start color');
  const key = (name: string, k: string) => fireEvent.keyDown(strip(name), { key: k });
  key('Hue', 'End');
  expect(now('Hue')).toBe('359.9');
  key('Hue', 'Home');
  expect(now('Hue')).toBe('0');
  key('Chroma', 'End');
  expect(now('Chroma')).toBe('0.37');
  key('Lightness', 'Home');
  key('Lightness', 'PageUp');
  expect(now('Lightness')).toBe('0.1');
  key('Lightness', 'PageDown');
  expect(now('Lightness')).toBe('0');
});

test('dragging hue to the right end stays at the right end', async () => {
  await click('Pick start color');
  const hue = strip('Hue');
  Object.assign(hue, { setPointerCapture: () => {}, hasPointerCapture: () => true });
  vi.spyOn(hue, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, width: 200 }));
  fireEvent.pointerDown(hue, { pointerId: 1, clientX: 250 });
  expect(Number(now('Hue'))).toBeGreaterThan(355);
});

test('a strip move that changes no stored digit writes nothing', async () => {
  await click('Pick start color');
  type('Chroma value', '0');
  const write = vi.spyOn(Storage.prototype, 'setItem');
  try {
    fireEvent.keyDown(strip('Chroma'), { key: 'ArrowDown' });
    expect(write).not.toHaveBeenCalled();
  } finally {
    write.mockRestore();
  }
});

test('the picker closes from its button', async () => {
  await click('Pick start color');
  expect(button('Pick start color').getAttribute('aria-expanded')).toBe('true');
  await click('Pick start color');
  expect(button('Pick start color').getAttribute('aria-expanded')).toBe('false');
});

test('an open picker follows its button on scroll and resize, inside the page without its scrollbar', async () => {
  const page = document.documentElement, rect = (x: number, y: number, width: number, height: number) => DOMRect.fromRect({ x, y, width, height });
  Object.defineProperties(page, { clientWidth: { value: 1000, configurable: true }, clientHeight: { value: 800, configurable: true } });
  try {
    const trigger = button('Pick start color'), popover = document.getElementById(trigger.getAttribute('popovertarget')!)!;
    const at = vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(rect(50, 100, 56, 44));
    vi.spyOn(popover, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 260, 300));
    await click('Pick start color');
    await new Promise(requestAnimationFrame);
    expect([popover.style.top, popover.style.bottom, popover.style.left]).toEqual(['148px', 'auto', '50px']);
    at.mockReturnValue(rect(900, 700, 56, 44));
    fireEvent.scroll(document);
    expect([popover.style.top, popover.style.bottom, popover.style.left]).toEqual(['auto', '104px', '732px']);
    at.mockReturnValue(rect(60, 100, 56, 44));
    fireEvent(window, new Event('resize'));
    expect(popover.style.left).toBe('60px');
    await click('Pick start color');
    at.mockReturnValue(rect(70, 100, 56, 44));
    fireEvent(window, new Event('resize'));
    expect(popover.style.left).toBe('60px');
  } finally {
    for (const size of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(page, size);
  }
});

test('the outside note sits in the preview, so showing it moves nothing below', async () => {
  await click('Pick start color');
  const preview = document.getElementById(button('Pick start color').getAttribute('popovertarget')!)!.querySelector('.preview')!;
  const note = () => preview.querySelector('[aria-live="polite"]');
  expect(note()?.textContent).toBe('');
  fireEvent.keyDown(strip('Chroma'), { key: 'End' });
  expect(note()?.textContent).toBe('Outside sRGB, so shown with less chroma');
});
