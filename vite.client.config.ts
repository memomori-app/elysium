import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    lib: {
      entry: 'src/client-entry.ts',
      formats: ['es'],
      fileName: () => 'docs.js',
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
