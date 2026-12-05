import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  /**
   * Target backend Spring Boot.
   * Di mode development, semua request /api diteruskan lewat proxy Vite
   * sehingga tidak perlu mengatur CORS di sisi backend.
   */
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:8080'

  return {
    plugins: [svelte()],
    resolve: {
      alias: {
        $lib: fileURLToPath(new URL('./src/lib', import.meta.url)),
        $routes: fileURLToPath(new URL('./src/routes', import.meta.url)),
      },
    },
    server: {
      port: Number(env.VITE_DEV_PORT || 5173),
      strictPort: false,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: false,
        },
        // Aktifkan bila backend memakai Spring Security OAuth2 / form login
        '/oauth2': { target: proxyTarget, changeOrigin: true, secure: false },
        '/login/oauth2': { target: proxyTarget, changeOrigin: true, secure: false },
      },
    },
    preview: {
      port: Number(env.VITE_PREVIEW_PORT || 4173),
    },
    build: {
      target: 'es2022',
      cssCodeSplit: true,
      sourcemap: env.VITE_BUILD_SOURCEMAP === 'true',
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/svelte')) return 'svelte'
            return undefined
          },
        },
      },
    },
  }
})
