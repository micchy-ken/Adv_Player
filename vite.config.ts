import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const rawAppUrl = (process.env.VITE_APP_URL || '').trim();
  const normalizedAppUrl = rawAppUrl
    ? rawAppUrl.endsWith('/')
      ? rawAppUrl
      : `${rawAppUrl}/`
    : '';

  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-app-url-meta',
        transformIndexHtml(html) {
          if (!normalizedAppUrl) return html;
          return html.replaceAll('https://towaz-pfs.github.io/Adv_Player/', normalizedAppUrl);
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
