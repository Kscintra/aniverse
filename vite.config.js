import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // React em chunk próprio: fica em cache entre deploys e a home
        // não rebaixa o framework a cada atualização do AniVerse.
        manualChunks: { react: ['react', 'react-dom'] },
      },
    },
  },
});
