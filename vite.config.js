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

export function createConfig({ itch = false } = {}) {
  // Le build itch est un ZIP statique : s’il doit garder les salons et le
  // classement, il appelle le serveur Node déployé (Railway/Render) en HTTPS.
  // VITE_ONLINE_ORIGIN='' permet de produire une version itch 100 % solo.
  const onlineOrigin = itch ? (process.env.VITE_ONLINE_ORIGIN ?? 'https://www.boulard.site') : ''
  return defineConfig({
    base: itch ? './' : '/',
    cacheDir: '.vite-cache',
    define: {
      __APP_UPDATED_AT__: JSON.stringify(resolveUpdatedAt()),
      __ITCH_BUILD__: JSON.stringify(itch),
      __ONLINE_ORIGIN__: JSON.stringify(onlineOrigin),
    },
    plugins: [react(), tailwind()],
    build: {
      outDir: itch ? 'dist-itch' : 'dist',
      emptyOutDir: true,
      assetsInlineLimit: 40_000,
      // Le bundle principal (banque de questions) est volumineux : on releve le seuil
      // d'avertissement et on isole les dependances dans un chunk "vendor" pour le site.
      chunkSizeWarningLimit: 2500,
      rollupOptions: {
        output: itch
          ? {}
          : {
              manualChunks(id) {
                if (id.includes('node_modules')) return 'vendor'
              },
            },
      },
    },
  })
}

export default createConfig()
