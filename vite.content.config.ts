import path from 'node:path'

import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [],
  publicDir: false,
  define: {
    // Library builds leave Node environment checks in bundled Tippy code.
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    target: ['chrome137', 'firefox109'],
    emptyOutDir: false,
    outDir: path.resolve(import.meta.dirname, 'public'),
    lib: {
      // Both manifests load the content stylesheet from /style.css.
      cssFileName: 'style',
      formats: ['iife'],
      entry: path.resolve(import.meta.dirname, 'src', 'content-script', 'index.tsx'),
      name: 'ShotGridRodeoFx'
    },
    rolldownOptions: {
      output: {
        entryFileNames: 'contentScript/index.js',
        extend: true,
      }
    }
  }
})
