import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {},
  preload: {
    // sandbox（画面側を隔離する仕組み）で動かすため、CommonJS形式で出力する
    build: { rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } }
  },
  renderer: {
    plugins: [react()],
    // Dockerでは、パソコン側でのファイルの変更が伝わらないため、定期的に見に行く
    server: { watch: process.env['WORKDESK_DOCKER'] ? { usePolling: true, interval: 500 } : undefined }
  }
})
