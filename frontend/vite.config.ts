import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // three.js is large, but it loads only for visitors who enter the 3D cinema.
  build: { chunkSizeWarningLimit: 1500 },
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:8080' } },
})
