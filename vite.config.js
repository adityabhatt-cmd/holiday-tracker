import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes the real app. `npm run build:demo` makes one HTML file
// that runs without a server, with made-up people.
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  return {
    root: 'web',
    plugins: [react(), demo && viteSingleFile()],
    define: { __DEMO__: JSON.stringify(demo) },
    build: { outDir: demo ? '../dist-demo' : '../dist', emptyOutDir: true },
    server: { proxy: { '/api': 'http://localhost:3000' } },
  };
});
