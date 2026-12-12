import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// The game rules live in ../shared and are used by both client and server
const sharedDir = fileURLToPath(new URL('../shared', import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@shared': sharedDir
    }
  },
  server: {
    port: 3000,
    host: true,
    fs: {
      // Allow the dev server to serve files from ../shared
      allow: ['..']
    }
  },
  build: {
    outDir: 'dist',
    sourcemap: true
  }
})
