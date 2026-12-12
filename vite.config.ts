import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/Daily_Finance/',
  server: {
    port: 5173,
    strictPort: true,
  },
})
