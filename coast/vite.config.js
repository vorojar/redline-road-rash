import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
})
