import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const apiTarget = process.env.BACKEND_PROXY_TARGET || 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [vue()],
  // Apply the User preference to fixed sizes in both shared and scoped Vue CSS.
  css: {
    postcss: {
      plugins: [{
        postcssPlugin: 'user-font-size',
        Once(root) {
          if (!root.source.input.file?.replaceAll('\\', '/').includes('/src/')) return
          root.walkDecls(/^font(-size)?$/, declaration => {
            declaration.value = declaration.value.replace(
              /(^|\s)(\d+(?:\.\d+)?px)(?=\s|\/|$)/,
              '$1calc($2 + var(--user-font-increase, 0px))',
            )
          })
        },
      }],
    },
  },
  resolve: { dedupe: ['decimal.js'] },
  base: process.env.VITE_BASE_PATH || '/',
  server: {
    allowedHosts: ['geekcalculus.com', 'geekcalculus.test'],
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
})
