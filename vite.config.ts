import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // GitHub Pages serves the app from a subfolder
  plugins: [react()],
  test: { environment: 'jsdom' },
});
