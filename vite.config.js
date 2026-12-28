import { defineConfig } from 'vite';

export default defineConfig({
  base: './',                 // 相对路径：可放在任意子目录 / 小程序 WebView / 反代域名下
  server: { host: '0.0.0.0', allowedHosts: true, port: 5173 },
  preview: { host: '0.0.0.0', allowedHosts: true, port: 4173 },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2018',
    cssCodeSplit: false,
    assetsInlineLimit: 4096,
    reportCompressedSize: true,
  },
});
