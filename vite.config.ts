import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

import config from './firebase.json';

const headers = Object.fromEntries(config.hosting.headers[0].headers.map(h => [h.key, h.value]));

export default defineConfig(() => {
  return {
    base: './',
    // Only explicitly published files belong in the production bundle.
    publicDir: 'static',
    preview: { headers, host: '127.0.0.1' },
    plugins: [react(), tailwindcss(), {
      name: 'production-security-policy',
      apply: 'build',
      transformIndexHtml() {
        const content = headers['Content-Security-Policy'].replace("; frame-ancestors 'none'", '');
        return [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content }, injectTo: 'head-prepend' }];
      },
    }],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: '127.0.0.1',
      fs: { deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/public/**', '**/*.rules', '**/*.md', '**/tests/**', '**/scripts/**'] },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
