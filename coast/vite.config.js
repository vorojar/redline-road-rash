import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  resolve: { alias: [{ find: /^three$/, replacement: 'three/webgpu' }] },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/@dimforge/rapier3d-compat/')) return 'rapier'
          if (id.includes('/node_modules/three/')) return 'three'
        },
      },
    },
  },
})
