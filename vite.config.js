import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

export default defineConfig({
  cacheDir: '.vite-cache',
  plugins: [react(), tailwind()],
  build: {
    assetsInlineLimit: 40_000,
    // Le bundle principal (banque de questions) est volumineux : on releve le seuil
    // d'avertissement et on isole les dependances dans un chunk "vendor".
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) return 'vendor'
        },
      },
    },
  },
})
