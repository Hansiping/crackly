import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath } from 'node:url'

/**
 * The film needs the camera of the real engine. Production code stays untouched: this plugin adds one
 * read-only handle to the object that createToy() returns, in the promo build only.
 */
function exposeEngine(): Plugin {
  const anchor = '    advance, render,\n'
  return {
    name: 'crackly-promo-expose-engine', enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0].endsWith('/src/toy/engine.ts')) return
      if (code.split(anchor).length !== 2) throw new Error('promo: src/toy/engine.ts changed, update the anchor in promo/vite.config.ts')
      return code.replace(anchor, anchor + '    film: { scene, camera, renderer, stage, lights, ground, soft, sync, model: () => model },\n')
    },
  }
}
const here = fileURLToPath(new URL('.', import.meta.url))
export default defineConfig({
  root: here, base: './', publicDir: false, plugins: [exposeEngine()],
  build: { outDir: 'dist', rollupOptions: { input: [here + 'index.html', here + 'audio/index.html'] }, target: 'esnext', chunkSizeWarningLimit: 4000 },
  server: { fs: { allow: ['..'] } },
})
