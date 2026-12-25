import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { spawnSync } from 'node:child_process';

/** After a production build, write one HTML file per public page with its own SEO tags (scripts/seo-build.mjs). */
const seoPages = (): Plugin => ({
  name: 'seo-pages',
  apply: 'build',
  closeBundle() {
    const r = spawnSync(process.execPath, ['scripts/seo-build.mjs'], { stdio: 'inherit' });
    if (r.status !== 0) this.warn('seo-build failed — the site still works, pages just use the default tags');
  },
});

export default defineConfig({
  plugins: [react(), seoPages()],
  build: { chunkSizeWarningLimit: 700 },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
