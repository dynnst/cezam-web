import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages veya alt dizin yayınlarında RELATIVE veya repo adı bazlı base desteği
export default defineConfig({
  plugins: [react()],
  base: './',
});
