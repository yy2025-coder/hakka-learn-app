import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: true,
    // Proxy 解決 CORS 跨域問題 — 把 /tts-api 和 /asr-api 轉發到交大伺服器
    proxy: {
      '/tts-api': {
        target: 'https://140.113.30.204:8461',
        changeOrigin: true,
        secure: false,  // 允許自簽 SSL 憑證
        rewrite: (path) => path.replace(/^\/tts-api/, ''),
      },
      '/asr-api': {
        target: 'https://140.113.30.204:8451',
        changeOrigin: true,
        secure: false,
        rewrite: (path) => path.replace(/^\/asr-api/, ''),
      },
      '/asr-ws': {
        target: 'wss://140.113.30.204:8451',
        changeOrigin: true,
        secure: false,
        ws: true,
        rewrite: (path) => path.replace(/^\/asr-ws/, ''),
      },
    },
  },
})
