import { defineConfig } from 'vitest/config';
import { backofficePlugin } from './tools/vite-plugin-backoffice';

export default defineConfig({
  plugins: [backofficePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // Production ships the game only — backoffice.html is excluded.
    rollupOptions: {
      input: {
        main: 'index.html',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
