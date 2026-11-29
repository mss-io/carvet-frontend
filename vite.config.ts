import { reactRouter } from '@react-router/dev/vite'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// React Compiler runs after reactRouter() so it sees plain TSX.
export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    babel({
      include: /\/app\/.*\.[jt]sx?$/,
      plugins: [['babel-plugin-react-compiler', {}]],
    }),
  ],
  // React Router prerenders through Vite's preview server, which would otherwise inherit
  // the dev /api proxy and send /api/health (a prerendered page) to the local API.
  preview: { proxy: {} },
  server: {
    proxy: {
      '/api': {
        target: 'http://10.100.10.105:30001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
        // Mirror the Worker: a browser opening /api/health gets the dashboard page, not JSON.
        bypass: (req) =>
          req.url?.split('?')[0] === '/api/health' && req.headers.accept?.includes('text/html') ? req.url : undefined,
      },
    },
  },
})
