import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'

function resolveUpdatedAt() {
  try {
    const iso = execSync('git log -1 --format=%cI', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
    if (iso) return iso
  } catch { /* fallback au moment du build */ }
  return new Date().toISOString()
}

export default defineConfig({
  cacheDir: '.vite-cache',
  define: {
    __APP_UPDATED_AT__: JSON.stringify(resolveUpdatedAt()),
  },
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
