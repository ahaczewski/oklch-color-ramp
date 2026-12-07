# OKLCH color picker - design

## Why

The ramp is built and tuned in OKLCH, but colors are picked with the browser's sRGB picker and stored as sRGB hex. Two things follow:

- You can't choose a color by its lightness, chroma and hue.
- You can't place a color outside sRGB on purpose.

Such colors matter because sRGB runs out of chroma at the light and dark ends of a ramp. The user wants to:

1. see where sRGB ends while picking,
2. go past that edge on purpose, and
3. correct the loss with the lightness, hue and chroma curves, guided by the red outside-sRGB marker.

The picker is a small, stripped-down take on evilmartians/oklch-picker.

## Goals

- **One picker for every color field.** Replace the native `<input type="color">` in `ColorField` (start, middles, end, mix, backgrounds) with a popover. From top to bottom it shows:
  - the color,
  - an L strip (0 to 1),
  - a C strip (0 to 0.37),
  - an H strip (0 to 360).
- **Strips show the sRGB range.** Each strip paints the colors you get by moving only that value, with the other two held. The parts outside sRGB look clearly different. Moving any value redraws the other two strips.
- **Snapping.** Dragging near an sRGB edge snaps to it. Dragging further goes past it.
- **Live updates.** Every change applies to the whole app as you drag: ramp, backgrounds, curves and comparison.
- **True values are stored.** Colors are stored as OKLCH, so a stored color can be outside sRGB. A swatch click copies the sRGB fallback hex.
- **A "Show fallback colors" checkbox.** It sits next to "Mark colors outside sRGB" and decides what the screen paints and labels:
  - **Off:** each color is painted and labelled as its true value, `oklch(L C H)`. The browser handles anything outside the display's gamut, so a P3 display shows real P3 colors.
  - **On:** each color is painted and labelled as our fallback: the same L and h, with C lowered until it fits sRGB, shown as hex.

## Non-goals

- P3 or Rec2020 regions in the strips.
- Alpha.
- A hex field inside the popover. The text field next to it already takes hex.
- `oklch()` in "Paste colors". That stays a hex list, matching what "Copy colors" gives.

## Anti-goals

- **Lag while dragging.** The ramp has to follow the pointer smoothly.
- **Changing plain hex ramps.** Ramps with no mix and flat hue and chroma curves must give byte-identical colors.
- **Copying anything other than hex on swatch click.**

## Approaches

**Stored color format**
- **Chosen:** a string, either `#rrggbb` or `oklch(L C H)`. Colors keep flowing as strings everywhere, they paint straight from CSS, and old hex values stay untouched.
- **Rejected:** a numeric `[L, C, H]` triple. It touches every color site and forces a rounding conversion of old hex values.

**Strip painting**
- **Chosen:** CSS gradients built from our own color math. The in-sRGB spans show the color. The outside spans show our fallback under a diagonal hatch.
- **Rejected:** a canvas. Same result, more code.
- **Rejected:** browser `oklch()` gradients. They use the browser's own fallback and can't mark the sRGB edge.

**Popover**
- **Chosen:** the native `popover="auto"` attribute. Light dismiss, Escape and the top layer come for free. It is positioned under its trigger with JS, or above it when there is no room below.
- **Rejected:** a hand-built overlay.

## Decided

**Color values**
- A color is `#rrggbb` or `oklch(L C H)`.
- Canonical text is L and C to 3 decimals and H to 1 decimal, e.g. `oklch(0.302 0.300 2.4)`.
- Valid ranges: L 0 to 1, C 0 to 0.37, H 0 up to (not including) 360.
- `readSettings` accepts both forms in every color field (start, end, middles, mix, bg, bg2, moreBgs). `pasted` stays hex only.
- The picker always writes the oklch form. A hex typed in the text field is stored as hex, so it stays exact.
- `oklch(...)` keeps its hue at C = 0, so a grey keeps the hue you picked it with.

**Pipeline**
- The pipeline (base path, mix, hue shift, chroma) works on true L, C, h and does not clip between stages.
- Each ramp color comes out as:
  - its true value,
  - its fallback hex (`lchToHex`, chroma bisection as today),
  - whether the true value is outside sRGB.
- This replaces the `checkGamut` counter: "outside" just means the true value is outside sRGB.
- A color the settings leave unchanged keeps its stored string, so pasted and hex colors stay exact.
- Rounding to hex and clipping happen once, at the end. Today each stage rounds to hex before the next one. Two kinds of ramp will therefore change, and both changes were accepted:
  - Ramps that use mix, hue shift or chroma: about half their colors move by one step in one channel.
  - Ramps that left sRGB partway through: these move more.
- Ramps with mix at 0% and flat hue and chroma curves stay byte-identical.

**Display rule, used everywhere**

| | Checkbox off | Checkbox on |
|---|---|---|
| Painted as | the true color, as CSS `oklch()` (in-sRGB colors paint the same as their hex) | the fallback hex |
| Labelled as | `oklch(...)`, canonical rounding | the fallback hex |

Where the rule applies:
- swatches
- panel backgrounds and headings
- tooltip header and its column chips
- comparison slots
- lightness curve dots
- the picker trigger and preview

The hue and chroma color maps always paint fallbacks: they are previews.

**Always the fallback hex:**
- WCAG, APCA and Rel. L figures, and `textOn`, since that's what an sRGB screen shows.
- Swatch click, comparison slot click and "Copy colors".

**"Copy ramp" and saved ramps** carry the stored strings, so true values round-trip.

**The new checkbox** is a browser preference stored next to `markOutside`, not part of the ramp. It defaults to off.

**Picker**
- The trigger is a swatch button in place of the native input. It keeps the label `Pick <field>`, and has `aria-expanded` and `popovertarget`.
- While the popover is open, the picker keeps its own L, C and H, read from the value when it opens. It writes `oklch(...)` on every change, so hue survives C = 0 and hex rounding never moves the thumbs. If the value changes from outside while it's open (the text field), it reads the value again.
- Each strip:
  - is a `role="slider"` with `aria-valuemin`, `aria-valuemax`, `aria-valuenow` and `aria-valuetext`,
  - is dragged with pointer capture, like `Curve`,
  - moves with arrow keys, L by 0.01, C by 0.005 and H by 1, with Shift for ten times that,
  - has its letter and an editable number field beside it, showing the current value (L and C to 3 decimals, H to 1). Typing a number in range sets that value exactly, with no snapping. A number out of range or not a number marks the field invalid and changes nothing.
- Snapping: during a drag, a value within about 6 px of an sRGB edge on its strip snaps to the exact edge, found by bisection. Arrow keys don't snap.
- A snapped value is rounded toward the inside of sRGB, so the stored text doesn't land just outside the edge and set off the marker. (Builder's call.)
- The preview shows the color using the display rule, its text, and a note when it's outside sRGB.

## Left to the builder

- Sizes, how many gradient samples, the hatch look and the thumb look.
- Whether to throttle updates to animation frames, if that's needed to avoid lag.
- Accepting `oklch()` text variants in the field: `%` for L, `deg` for H, other spacing.
- Where the gamut-edge search lives.
- How the pipeline returns its three outputs.
- Tests:
  - parse and format,
  - pipeline outside flags and hex parity,
  - strip gamut spans and snapping,
  - App-level: open the picker, use the keyboard on a strip, see the ramp update, toggle the fallback, check that a click copies hex,
  - plus a browser check.
