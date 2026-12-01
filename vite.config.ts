import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath, URL } from 'node:url'
import gdriveSessionHandler from './api/gdrive-session.ts'
import gdriveStreamHandler from './api/gdrive-stream.ts'

function googleDriveDevProxyPlugin(): Plugin {
  const attach = (middlewares: { use: (route: string, fn: (req: any, res: any) => void) => void }) => {
    middlewares.use('/api/gdrive-session', (req, res) => {
      void gdriveSessionHandler(req, res);
    });
    middlewares.use('/api/gdrive-stream', (req, res) => {
      void gdriveStreamHandler(req, res);
    });
  };
  return {
    name: 'gdrive-media-proxy',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), googleDriveDevProxyPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  base: './',
})
