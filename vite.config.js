import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { contentSecurityPolicy, securityHeaders } from './server/response-headers.js'

export default defineConfig({
  plugins: [vue()],
  server: {
    strictPort: true,
    headers: {
      ...securityHeaders,
      // Vite injects styles and connects its hot-reload WebSocket during development.
      'Content-Security-Policy': contentSecurityPolicy
        .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'")
        .replace("connect-src 'self'", "connect-src 'self' ws:"),
    },
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
})
