import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: {
    port: 5173,
    // Windows refuses to watch asset files another program has open, and that
    // error takes the dev server down. These files are still served; they just
    // are not watched.
    watch: { ignored: ['**/public/assets/**'] },
  },
  build: {
    target: 'es2022',
    // Phaser ships as one bundle. This keeps a normal build from looking failed.
    chunkSizeWarningLimit: 1600,
  },
});
