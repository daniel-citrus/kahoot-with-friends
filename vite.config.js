import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));

// Two pages: the phone controller (index.html) and the big screen (host.html).
// The server runs Vite as middleware in dev (npm run dev) and serves dist/ otherwise.
export default defineConfig({
  root: here('./client'),
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@lib': here('./lib') }, // question rules shared with the server
  },
  server: {
    fs: { allow: [here('.')] },
  },
  build: {
    outDir: here('./dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: { player: here('./client/index.html'), host: here('./client/host.html') },
    },
  },
});
