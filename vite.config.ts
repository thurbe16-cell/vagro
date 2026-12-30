import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({ base: './', plugins: [react()], optimizeDeps: { exclude: ['@electric-sql/pglite'] }, build: { outDir: mode === 'previa' ? 'dist-previa' : 'dist', chunkSizeWarningLimit: 1200 } }))
