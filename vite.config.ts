import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { spawnSync } from 'node:child_process';

/**
 * Production builds only:
 *  - before bundling: TypeScript check (Vercel runs plain `vite build`, which does not type-check)
 *  - after bundling: one HTML file per public page with its own SEO tags (scripts/seo-build.mjs),
 *    then a safety check of the finished site (scripts/verify-build.mjs).
 * Any failure stops the build, so Vercel keeps the current live version online.
 */
const node = (args: string[]) => spawnSync(process.execPath, args, { stdio: 'inherit' }).status === 0;
const seoPages = (): Plugin => ({
  name: 'seo-pages',
  apply: 'build',
  buildStart() {
    if (!node(['node_modules/typescript/bin/tsc', '--noEmit', '-p', '.'])) this.error('TypeScript errors — fix them before deploying');
  },
  closeBundle() {
    if (!node(['scripts/seo-build.mjs'])) throw new Error('seo-build failed');
    if (!node(['scripts/verify-build.mjs'])) throw new Error('build safety check failed (see [verify] above)');
  },
});

export default defineConfig({
  plugins: [react(), seoPages()],
  build: {
    chunkSizeWarningLimit: 700,
    // lets scripts/seo-build.mjs preload each page's own code in its HTML (the file is removed after the build)
    manifest: true,
    rollupOptions: {
      output: {
        // libraries change rarely: separate files stay cached in visitors' browsers across website updates
        manualChunks(id: string) {
          // small helpers that every page needs: one file instead of four (each extra file is another wait on a slow phone)
          if (/\/src\/(lib\/(track\.ts|vehicle-url\.js|format\.ts)|i18n\/(I18nProvider\.tsx|dict\.ts))$/.test(id)) return 'core';
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@supabase')) return 'vendor-supabase';
          // all icons in one file: otherwise every page that opens later fetches a dozen tiny icon files one after another
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler)\//.test(id)) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
