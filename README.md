# OKLCH color ramp

Build color ramps in OKLCH and check their contrast: https://ahaczewski.github.io/oklch-color-ramp/

- Colors picked in OKLCH by lightness, chroma and hue, inside or outside sRGB. Colors outside sRGB show as they are on screens that can, or as their sRGB fallback with "Show fallback colors"
- Lightness steps along a curve you drag (equal steps by default), through any number of middle colors
- Hue shift along the ramp, and a brand color mixed into it
- Relative lightness, WCAG and APCA contrast against backgrounds, neighbors and any other color

Your current ramp and saved ramps stay in your browser's local storage. Use "Copy ramp" and "Paste ramp" to move or share one.

## Development

```sh
npm install
npm run dev
npm test
```

Every push to `main` is tested and published to GitHub Pages.
