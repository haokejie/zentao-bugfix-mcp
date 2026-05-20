import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [vue()],
  base: process.env.ADMIN_WEB_BASE || '/',
  server: {
    host: '127.0.0.1',
    port: 51740,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4333',
        changeOrigin: true
      }
    }
  }
})
