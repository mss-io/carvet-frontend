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
  server: {
    proxy: {
      '/api': {
        // Shared dev backend by default; `API_ORIGIN=http://localhost:8000 npm run dev` for a local one.
        target: process.env.API_ORIGIN || 'http://10.100.10.105:30001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
