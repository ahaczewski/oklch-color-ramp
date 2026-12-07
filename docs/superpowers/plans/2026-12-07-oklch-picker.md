# OKLCH Color Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the native color input with an OKLCH popover picker. Store colors as OKLCH so they can sit outside sRGB, and add a "Show fallback colors" display toggle.

**Architecture:**
- Colors stay strings everywhere: `#rrggbb` or canonical `oklch(L C H)`.
- The ramp pipeline works on numeric `Lch` and rounds once, at the end. It returns a `Shown` per color: fallback hex, oklch text, and an outside flag.
- One pair of helpers, `paint` and `label`, applies the display rule.
- The picker is a native popover with three slider strips, whose gradients and sRGB edges come from a pure `strips.ts`.

**Tech Stack:** Vite 8, React 19, zustand 5 with immer and persist, TypeScript 7, vitest 5 with jsdom and testing-library. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-07-oklch-picker-design.md`

## Global Constraints

- **No new dependencies.**
- **Color strings:**
  - A color string is `#rrggbb` or `oklch(L C H)`, with L and C to 3 decimals and H to 1 decimal, e.g. `oklch(0.302 0.300 2.4)`.
  - Valid ranges: L 0 to 1, C 0 to 0.37, H 0 up to (not including) 360.
  - `pasted` stays hex only.
- **Strips:**
  - Ranges are L 0 to 1, C 0 to 0.37, H 0 to 360.
  - Arrow keys move L by 0.01, C by 0.005 and H by 1. Shift moves ten times as far.
  - A drag snaps to an sRGB edge within about 6 px. Arrow keys never snap.
  - A snapped value is rounded toward the inside of sRGB.
- **Display rule:**
  - With "Show fallback colors" off: in-sRGB colors are painted with their hex, and outside colors with their oklch text. Labels show oklch text.
  - With it on: everything is painted and labelled with the fallback hex.
  - The checkbox starts off and is saved per browser, next to `markOutside`.
- **Always the fallback hex:**
  - WCAG, APCA, Rel. L and `textOn`.
  - Every copy: a swatch click, a comparison slot click and "Copy colors".
- **Plain ramps don't change:** with no mix and flat hue and chroma curves, colors stay byte-identical. Ramps that use mix or shift may move one step in one channel.
- **Writing:**
  - Comments are rare and say why.
  - No em dashes in any text.
  - User-facing copy is plain English.
- **Checks:** `npx tsc && npx vitest run`, then `npm run build`.
- **Git:** commit locally after each task. Never push without the user's yes.

## Review Focus

1. **Oklch text that's close to valid**, typed or pasted:
   - `oklch(50% 0.1 400)` and `OKLCH( .5 .1 20deg )` are accepted and normalized.
   - C 0.5, a negative C, L 1.2 and `NaN` are rejected, and the field is marked invalid.
   - Tests go in Task 1.
2. **Hex ramps stored before this change** still load from localStorage and copy the same colors. Test goes in Task 2.
3. **A grey keeps its hue:** after C is taken to 0 and back up, the hue is still the one picked. Tests go in Tasks 1 and 5.
4. **Copies are hex only**, even for a color outside sRGB: Copy colors, a swatch click and a comparison slot click. Test goes in Task 3.
5. **The picker stays usable at the edges:** near the bottom or right edge and at 320 px wide it stays on screen, and Escape returns focus to the trigger. Checked in the browser in Task 6.

---

### Task 1: Color values that can be OKLCH

**Files:**
- Modify: `src/color.ts`, `src/ramp.ts` (`readSettings`), `src/ColorField.tsx`
- Test: `src/color.test.ts`, `src/App.test.tsx`

**Interfaces:**
- Produces, all in `src/color.ts`:
  - `export type Lch = { L: number; C: number; h: number }`, with h in radians, as today.
  - `export const parseColor = (text: string): string | undefined`. Returns canonical hex or canonical oklch, or undefined.
  - `export const formatOklch = (c: Lch): string`. Gives canonical text, with H normalized to [0, 360) and `-0` printed as `0`.
  - `export const toLch = (color: string): Lch`. Accepts both forms. For oklch it returns the numbers as written, including the hue at C = 0.
  - `export const inSrgb = (c: Lch): boolean`. Uses the existing `inGamut` tolerance.

- [ ] **Step 1: Write failing tests in `src/color.test.ts`**

```ts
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
```

- [ ] **Step 2: Write failing App tests in `src/App.test.tsx`**
  - `'a start color typed as oklch shapes the ramp'`:
    1. Type `oklch(0.3 0.1 250)` into "Start color".
    2. Expect the ramp to copy as JSON with `start` equal to `'oklch(0.300 0.100 250.0)'`.
    3. Expect "Copy colors" to have changed.
    4. Type `oklch(0.3 0.5 250)` and expect the field's `aria-invalid` to be `'true'`, with the stored start unchanged.
  - Extend `'text that is not a valid ramp changes nothing'` with:
    - `{ start: 'oklch(0.3 0.1 250)' }`, which is not canonical,
    - `{ start: 'oklch(1.200 0.000 0.0)' }`,
    - `{ pasted: Array(10).fill('#000000').with(3, 'oklch(0.500 0.000 0.0)') }`.
  - Add a passing case: pasting `{ ...oldRamp, start: 'oklch(0.300 0.100 250.0)' }` loads.

- [ ] **Step 3: Run the tests and see them fail**

Run: `npx vitest run`
Expected: the new tests FAIL, because `parseColor`, `formatOklch` and `inSrgb` don't exist yet.

- [ ] **Step 4: Implement**
  - **`src/color.ts`:**
    - Add the four functions.
    - `parseColor` accepts `oklch(` plus three space-separated numbers plus `)`, case-insensitive and tolerant of whitespace. L may be a `%` value, and H may end in `deg`.
    - `parseColor` normalizes H with `((h % 360) + 360) % 360`. It rejects L outside [0, 1], C outside [0, 0.37] and anything that isn't finite.
    - Update the file's top comment: colors are now hex or oklch strings.
  - **`src/ramp.ts`:**
    - In `readSettings`, check `isColor = v => typeof v === 'string' && parseColor(v) === v` for start, end, mix, bg, bg2, middles and moreBgs.
    - `pasted` keeps `isHex`.
  - **`src/ColorField.tsx`:** use `parseColor` in place of `parseHex`, in both `type` and `aria-invalid`.

- [ ] **Step 5: Run `npx tsc && npx vitest run`.** Expected: all pass.

- [ ] **Step 6: Commit:** `git commit -am "Read colors written as oklch"`, with a body that says why.

---

### Task 2: The pipeline works on true values

**Files:**
- Modify: `src/color.ts`, `src/ramp.ts`, `src/store.ts`, `src/App.tsx`, `src/Panels.tsx`, `src/Compare.tsx`, `src/CopySave.tsx`, `src/SettingsSection.tsx`, `src/Controls.tsx`
- Test: `src/color.test.ts`, `src/ramp.test.ts`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `Lch`, `toLch`, `inSrgb` and `formatOklch` from Task 1.
- Produces, in `src/color.ts`:
  - `lchToHex(c: Lch): string`. This is now an object parameter, and the pull-in counter is gone. Delete `checkGamut` and `pulledIn`.
  - `rampPath(stops: string[]): (fraction: number) => Lch`. It no longer clips.
  - `makeRamp(stops: string[], n: number, ease?): string[]`. Still hex in the middle, with stops returned as given.
  - `tint(color: Lch, mix: Lch, amount: number): Lch` and `shift(color: Lch, degrees: number, chroma = 1): Lch`. Both return `color` itself when they make no change.
- Produces, in `src/ramp.ts`:
  - `export type Shown = { hex: string; oklch: string; outside: boolean }`.
  - `export const shownOf = (c: Lch): Shown`, which is `{ hex: lchToHex(c), oklch: formatOklch(c), outside: !inSrgb(c) }`.
  - `colorsOf(s: Settings): Shown[]`, with `rampOf(s): string[]` giving the hexes.
  - `baseOf(s): Lch[]` and `finish(color: Lch, degrees, chroma, s): Lch`.
  - `backgroundsOf(s, colors: Shown[]): Shown[]`. Custom backgrounds become `shownOf(toLch(bg))`.
- Produces, in `src/store.ts`: `Pick = { color: Shown; source?: Source }`, and `pick(source): Shown`.

- [ ] **Step 1: Write failing tests**
  - **`src/ramp.test.ts`: `'plain ramps keep their exact colors'`:**
    - `rampOf(defaults).join(',')` is `'#0a3d2e,#22503b,#386447,#4f7754,#688c61,#82a06e,#9db57b,#b9c988,#d7de97,#f6f2a6'`.
    - `rampOf({ ...defaults, start: '#003a8c', end: '#ffd84d', middles: ['#0588fe'], count: 5 }).join(',')` is `'#003a8c,#0152b3,#006cdc,#0588fe,#00b6e0,#37e092,#ffd84d'`.
  - **`src/ramp.test.ts`: `'a start color outside sRGB is marked and falls back'`:**
    - `colorsOf({ ...defaults, start: 'oklch(0.300 0.300 2.4)' })[0]` has `outside: true` and `oklch: 'oklch(0.300 0.300 2.4)'`.
    - Its `hex` has L within 0.003 of 0.3 and C below 0.3.
  - **Update the existing tests:**
    - The ramp test that reads gamut markers reads `.outside` and `.hex` in place of the tuple.
    - `color.test.ts` passes `toLch(...)` into `tint` and `shift`, and converts results with `lchToHex`.
  - **`src/App.test.tsx`, ramps from the first version:**
    - The fixtures with hue shift, mix and the curve may now differ by one step.
    - Assert with `near(actual, expected)`: same length, and every channel of every color within 1 of the old string.
    - Keep the old strings as the expected values.
  - **`src/App.test.tsx`: `'a ramp stored before oklch loads with the same colors'`:**
    1. Set `localStorage['oklch-color-ramp']` to `JSON.stringify({ state: { settings: { ...oldRamp with numbers, no hue }, markOutside: true }, version: 0 })`.
    2. Call `open()`.
    3. Expect "Copy colors" to equal the linear fixture string exactly.

- [ ] **Step 2: Run `npx vitest run`.** Expected: the new tests and the type changes FAIL.

- [ ] **Step 3: Implement**
  - **`src/color.ts`:**
    - `rampPath` returns `{ L, C, h }` in place of calling `lchToHex`.
    - `makeRamp` maps the middle points through `lchToHex`.
    - `findMiddles` keeps working on hex strings.
  - **`src/ramp.ts`:**
    - `baseAt` returns `toLch(pasted[i] ?? start/end)`, or `path(...)`.
    - `colorsOf` maps each color to `shownOf(finish(base(i), hue, chroma, s))`.
    - `finish` reads mix as `toLch(s.mix)`.
    - `ColorMap` cells become `lchToHex(finish(...))`.
  - **Components:** use `.hex` wherever a color string is drawn, compared, copied or put in a label, so the app behaves as before:
    - `App.tsx`: `colors = all.map(c => c.hex)` for `CopySave` and `SettingsSection`, and the `outside` mask from `.outside`.
    - `Panels.tsx`: `backgroundsOf(...)[p].hex`.
    - `Compare.tsx`: `pick.color.hex`.
    - `store.ts`: `colorAt` returns `Shown`.
    - `Controls.tsx`: the new-middle color stays `makeRamp(...)[1]`.

- [ ] **Step 4: Run `npx tsc && npx vitest run`.** Expected: all pass, with the plain-ramp parity exact.

- [ ] **Step 5: Commit:** `"Build ramps from true OKLCH values and round once"`. The body names the accepted one-step change for ramps that use mix or shift.

---

### Task 3: Show true colors or fallbacks

**Files:**
- Modify: `src/ramp.ts`, `src/store.ts`, `src/App.tsx`, `src/Panels.tsx`, `src/Compare.tsx`, `src/SettingsSection.tsx`, `src/style.css` (only if the checkbox needs it)
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes: `Shown`, `colorsOf` and `backgroundsOf` from Task 2.
- Produces:
  - In `src/ramp.ts`:
    - `export const paint = (c: Shown, fallback: boolean) => (fallback || !c.outside ? c.hex : c.oklch)`.
    - `export const label = (c: Shown, fallback: boolean) => (fallback ? c.hex : c.oklch)`.
  - In `src/store.ts`: `showFallback: boolean` (default `false`) and `setShowFallback(show: boolean)`. Both are persisted in `partialize` and validated in `merge`, like `markOutside`.

- [ ] **Step 1: Write failing tests in `src/App.test.tsx`**
  - **A helper:** `const fallbacks = () => fireEvent.click(screen.getByLabelText('Show fallback colors'))`.
  - **`'colors read as oklch until fallbacks are shown, and always copy as hex'`:**
    1. Find the first swatch button by name `/Copy and compare oklch\(/`.
    2. Click it, and expect `copied` to match `/^#[0-9a-f]{6}$/`.
    3. Call `fallbacks()`. Expect no button named `/oklch\(/` and a swatch named `/Copy and compare #22503b/`.
    4. Call `open()`, and expect fallbacks to still be shown.
  - **`'copies are hex even for colors outside sRGB'`:**
    1. Type `oklch(0.300 0.300 2.4)` into "Start color".
    2. Click "Copy colors" and expect the result to match `/^#[0-9a-f]{6}(,#[0-9a-f]{6})+$/`.
    3. Click the start background heading button, then the comparison slot. Expect `copied` to match `/^#[0-9a-f]{6}$/`.
  - **Update the existing tests that find buttons by hex label:** compare-follow, storage-full and the `/#330000/` lookups. Each calls `fallbacks()` first and keeps its assertions.

- [ ] **Step 2: Run `npx vitest run`.** Expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - **Read `showFallback` from `useRamp`** in `Panels`, `Compare` and `SettingsSection`.
  - **`Panels.tsx`:**
    - Panel `background` uses `paint`, and heading text uses `label`.
    - `textOn` takes `.hex`.
    - Swatch `background` uses `paint`, and its aria-label uses `label`.
    - The tooltip header uses `label`, and its chips use `paint`.
    - `compare` takes `.hex`.
  - **`App.tsx`:** pass `colors: Shown[]` to `Panels` with their true `outside` flags, plus `markOutside: boolean`, in place of hex plus a mask. `paint` uses the true flag. The red border, the ', outside sRGB' text and the tip note use `markOutside && c.outside`.
  - **`Compare.tsx`:** the slot uses `paint` for its background, `label` for its text and `Copy ${label}` for its aria-label. `copyColor` gets `.hex`. `compare` and `textOn` take `.hex`.
  - **`SettingsSection.tsx`:**
    - Lightness dots use `paint`. Pass `Shown[]` in, or the paint strings.
    - Add `<label className="check"><input type="checkbox" checked={showFallback} onChange={e => setShowFallback(e.target.checked)} /> Show fallback colors</label>` right after the outside-marker checkbox.

- [ ] **Step 4: Run `npx tsc && npx vitest run`.** Expected: all pass.

- [ ] **Step 5: Commit:** `"Show true colors, or their sRGB fallbacks on request"`.

---

### Task 4: Strip math

**Files:**
- Create: `src/strips.ts`
- Test: `src/strips.test.ts`

**Interfaces:**
- Consumes: `Lch`, `inSrgb`, `lchToHex` and `formatOklch` from Tasks 1 and 2.
- Produces, in `src/strips.ts`:
  - `export type Channel = 'L' | 'C' | 'H'`.
  - `export const ranges: Record<Channel, { name: string; max: number; step: number; digits: number }>`:
    - L: `{ name: 'Lightness', max: 1, step: 0.01, digits: 3 }`
    - C: `{ name: 'Chroma', max: 0.37, step: 0.005, digits: 3 }`
    - H: `{ name: 'Hue', max: 360, step: 1, digits: 1 }`
  - `export const valueOf = (c: Lch, ch: Channel): number`. H is in degrees, in [0, 360).
  - `export const withValue = (c: Lch, ch: Channel, v: number): Lch`.
  - `export const edgesOf = (c: Lch, ch: Channel): number[]`. Sorted channel values where `inSrgb` flips along the strip. Find them by sampling 128 points, then bisecting each flip to 1e-6 of the range.
  - `export const outsideSpans = (c: Lch, ch: Channel): [number, number][]`. Spans outside sRGB, as 0 to 1 fractions of the strip.
  - `export const gradientOf = (c: Lch, ch: Channel): string`. A CSS `linear-gradient(90deg, ...)` of 48 evenly spaced fallback hexes.
  - `export const snapTo = (c: Lch, ch: Channel, v: number, tolerance: number): number`:
    - If no edge is within `tolerance`, it returns `v`.
    - Otherwise it returns the nearest edge, rounded to `digits` on the side where `inSrgb(toLch(formatOklch(withValue(c, ch, result))))` is true.

- [ ] **Step 1: Write failing tests in `src/strips.test.ts`**

```ts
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
```

- [ ] **Step 2: Run `npx vitest run src/strips.test.ts`.** Expected: FAIL, because the module doesn't exist.

- [ ] **Step 3: Implement `src/strips.ts`** with the interfaces above.

- [ ] **Step 4: Run `npx tsc && npx vitest run`.** Expected: all pass.

- [ ] **Step 5: Commit:** `"Find where sRGB ends along each OKLCH channel"`.

---

### Task 5: The picker

**Files:**
- Create: `src/Picker.tsx`
- Modify: `src/ColorField.tsx`, `src/style.css`, `README.md`
- Test: `src/App.test.tsx`

**Interfaces:**
- Consumes:
  - `ranges`, `valueOf`, `withValue`, `outsideSpans`, `gradientOf` and `snapTo` from Task 4.
  - `shownOf`, `paint` and `label` from Tasks 2 and 3.
  - `toLch` and `formatOklch` from Task 1.
- Produces: `export function Picker({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void })`.

**The picker:**
- **Trigger:**
  - A `<button className="pick">`, 56 px wide like the old input.
  - Painted with `paint(shownOf(toLch(value)), showFallback)`.
  - `aria-label={`Pick ${label.toLowerCase()}`}`, `popoverTarget={id}`, and `aria-expanded` kept in step with the popover's `toggle` event.
- **Popover:** a `<div popover="auto" id={id} className="picker" role="dialog" aria-label={label}>`.
  - When it opens, place it under the trigger (`position: fixed` from `getBoundingClientRect`). Flip it above when there isn't room below, and keep it at least 8 px inside the viewport.
- **Popover contents, top down:**
  - **Preview:**
    - Painted with `paint`.
    - Shows `label` text in the mono font.
    - Shows `Outside sRGB, so shown with less chroma` in `.outside-note` when outside, whatever `markOutside` says.
  - **Three `Strip`s:** L, C and H.
- **Each `Strip`:**
  - **Element:** `role="slider"`, `tabIndex={0}`, `aria-label={ranges[ch].name}`, `aria-valuemin={0}`, `aria-valuemax={max}`, `aria-valuenow` rounded to `digits`, and `aria-valuetext` as that number.
  - **Look:**
    - Background is `gradientOf`.
    - One `<i className="hatch">` per `outsideSpans` entry, positioned by `left` and `width` percentages.
    - A thumb at the current value.
    - The letter beside it, and an `<input type="number">` labelled `${name} value`, with `min={0}`, `max={max}`, `step={step}` and its value shown to `digits`.
  - **Number field:**
    - While it's being edited, keep a draft, as `ColorField` does.
    - A finite number in [0, max] sets the value exactly, with no snapping. For H, 360 is treated as 0.
    - Anything else sets `aria-invalid` and changes nothing.
    - On blur or Enter, the draft is dropped.
  - **Pointer:** use pointer capture, as `Curve.tsx` does. The value is `fraction * max`, then `snapTo(lch, ch, value, (6 / width) * max)`.
  - **Keys:** ArrowRight and ArrowUp add `step`, and ArrowLeft and ArrowDown subtract it. Shift multiplies by 10. Clamp to [0, max], or for H wrap modulo 360. No snapping.
- **State:**
  - While open, the picker holds its own `Lch`, read with `toLch(value)` when it opens.
  - Every change calls `onChange(formatOklch(lch))` and remembers the string it wrote.
  - When `value` differs from that string (typed in the text field, or a ramp pasted), it reads `toLch(value)` again.
- **`ColorField`:** replace `<input type="color">` with `<Picker label={label} value={value} onChange={onChange} />`.

- [ ] **Step 1: Write failing tests in `src/App.test.tsx`**
  - **A helper:** `const strip = (name: string) => screen.getByRole('slider', { name, hidden: true })`. Use `hidden` because jsdom may not open popovers, and the strips are reachable either way. Click the "Pick start color" trigger first.
  - **`'the picker moves the start color live'`:**
    1. Press ArrowUp on "Lightness".
    2. Expect the "Start color" field value to match `/^oklch\(0\.\d{3} 0\.\d{3} \d+\.\d\)$/`, with L 0.01 above the default's L as `toLch` reads it, rounded to 3 decimals.
    3. Expect "Copy colors" to have changed.
    4. Press Shift+ArrowUp on "Hue", and expect `aria-valuenow` to go up by 10.
  - **`'a grey keeps its hue'`:**
    1. Press ArrowDown on "Chroma" until its `aria-valuenow` is 0.
    2. Press ArrowUp once.
    3. Expect "Hue" `aria-valuenow` to be unchanged, and the field text to end in the same hue.
    4. Call `open()`, and expect the field to still hold that hue.
  - **`'the number beside a strip sets its value'`:**
    1. Type `0.123` into "Chroma value".
    2. Expect the "Start color" field to contain `0.123`, and "Chroma" `aria-valuenow` to be 0.123.
    3. Type `0.5`, and expect `aria-invalid` to be `'true'`, with the start color unchanged.
    4. Type `-1` and `abc`, with the same result.
    5. Press ArrowUp on "Chroma", and expect "Chroma value" to read `0.128`.
  - **`'typing a color moves the strips'`:** type `oklch(0.4 0.1 200)` into "Start color", and expect "Hue" `aria-valuenow` to be 200 and "Lightness" to be 0.4.
  - **`'every color field has the picker'`:** for Start color, End color, Mix in color, an added middle color, and Background 1 and 2 in custom mode, expect a button named `Pick <label lowercased>`.

- [ ] **Step 2: Run `npx vitest run`.** Expected: the new tests FAIL.

- [ ] **Step 3: Implement `src/Picker.tsx` and wire it into `ColorField`.** Add CSS for:
  - `.pick`,
  - `.picker`: popover box using `--bg`, `--ink` and `--line`, about 260 px wide,
  - `.strip`: about 28 px tall, with a 44 px tall hit area,
  - `.hatch`: `repeating-linear-gradient(45deg, rgb(0 0 0 / .45) 0 2px, rgb(255 255 255 / .25) 2px 4px, transparent 4px 8px)`,
  - the thumb,
  - a visible focus ring.

  Remove the `input[type=color]` rule from `src/style.css`.

- [ ] **Step 4: Update `README.md`.** Change the feature list to say colors are picked in OKLCH and can go outside sRGB, and mention "Show fallback colors".

- [ ] **Step 5: Run `npx tsc && npx vitest run && npm run build`.** Expected: all pass, and the build succeeds.

- [ ] **Step 6: Commit:** `"Pick colors in OKLCH, inside or outside sRGB"`.

---

### Task 6: Browser check and review

**Files:** none, unless a check fails. Fix the cause in the owning file and add a test for it there.

- [ ] **Step 1: Start the preview.** Run `preview_start` with name `app`, at 1280x800.
- [ ] **Step 2: Drag the start color's C strip toward the right.**
  - Expect a snap at the sRGB edge, then further movement past it.
  - Expect the ramp to update with no visible lag.
  - Expect the red borders to appear on outside colors.
  - In the console, record `performance.now()` deltas across 30 pointermoves. Every frame should be under 16 ms. If not, batch `onChange` to `requestAnimationFrame` inside `Picker`.
- [ ] **Step 3: Check the strips.** The L strip at a vivid color shows hatched ends, and the H strip shows hatched hue bands. Moving any value redraws the other two strips.
- [ ] **Step 4: Toggle "Show fallback colors".**
  - Labels switch between oklch text and hex.
  - Outside swatches change paint.
  - A swatch click still reports `Copied #......`.
- [ ] **Step 5: Check the popover at the edges.**
  - Open the picker on "Background 2", near the bottom, and at 320x700. It stays fully on screen.
  - Escape closes it and returns focus to the trigger.
  - Opening another picker closes the first.
- [ ] **Step 6: Run an independent review** of the whole diff with a `feature-dev:code-reviewer` subagent, against the spec and this plan. Fix the confirmed findings with tests.
- [ ] **Step 7: Run `npx tsc && npx vitest run && npm run build`, then commit any fixes.** Ask the user before pushing.
