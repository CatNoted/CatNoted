import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) {
            return undefined;
          }
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('/scheduler/')
          ) {
            return 'vendor-react';
          }
          if (id.includes('/lucide-react/')) {
            if (id.includes('/lucide-react/dist/esm/icons/')) {
              const fileName = id.split('/icons/')[1] ?? '';
              if (fileName !== 'index.js') {
                return fileName.charAt(0).toLowerCase() <= 'l'
                  ? 'vendor-lucide'
                  : 'vendor-lucide-ext';
              }
            }
            if (
              id.endsWith('/lucide-react.js') ||
              id.endsWith('/icons/index.js')
            ) {
              return 'vendor-lucide-ext';
            }
            return 'vendor-lucide-core';
          }
          if (
            id.includes('/yjs/') ||
            id.includes('/y-indexeddb/') ||
            id.includes('/y-protocols/') ||
            id.includes('/lib0/')
          ) {
            return 'vendor-yjs';
          }
          if (id.includes('/@supabase/')) {
            return 'vendor-supabase';
          }
          if (id.includes('/katex/')) {
            return 'vendor-katex';
          }
          return undefined;
        }
      }
    }
  }
});
