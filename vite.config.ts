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
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // libraries change rarely: separate files stay cached in visitors' browsers across website updates
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
