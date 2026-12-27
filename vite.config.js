import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  publicDir: 'public',
  server: {
    host: true,
    port: 5173
  },
  build: {
    outDir: 'dist',
    target: 'es2020'
  },
  test: {
    // Several tests play minutes of traffic, which takes a while on a slow or busy computer.
    testTimeout: 60_000
  }
});
