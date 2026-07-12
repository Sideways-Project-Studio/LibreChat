import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(rootDir, '..');
const { createAnalyticsQuestMiddleware } = require(path.join(repoRoot, 'config/analytics-quest/service.js'));

const analysisFile = path.resolve(repoRoot, 'analysis/chat-analysis.json');
const exportFile = path.resolve(repoRoot, 'analysis/chats-by-day.json');
const questMiddleware = createAnalyticsQuestMiddleware(repoRoot);

function serveAnalysisDataPlugin() {
  return {
    name: 'serve-analysis-data',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url?.startsWith('/api/quests')) {
          void questMiddleware(request, response, next);
          return;
        }
        next();
      });

      server.middlewares.use((request, response, next) => {
        if (request.url === '/' || request.url === '/index.html') {
          request.url = '/analytics-preview.html';
        }
        next();
      });

      server.middlewares.use('/data/chat-analysis.json', (_request, res) => {
        if (!fs.existsSync(analysisFile)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(
            'analysis/chat-analysis.json not found. Run npm run export-chats-by-day and npm run analyze-chats-by-day first.',
          );
          return;
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(fs.readFileSync(analysisFile, 'utf8'));
      });

      server.middlewares.use('/data/chats-by-day.json', (_request, res) => {
        if (!fs.existsSync(exportFile)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end('analysis/chats-by-day.json not found. Run export first.');
          return;
        }

        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(fs.readFileSync(exportFile, 'utf8'));
      });
    },
  };
}

export default defineConfig({
  root: rootDir,
  plugins: [react(), serveAnalysisDataPlugin()],
  server: {
    host: 'localhost',
    port: 3095,
    strictPort: false,
    open: '/analytics-preview.html',
    fs: {
      allow: [repoRoot],
    },
  },
  resolve: {
    alias: {
      '~': path.join(rootDir, 'src/'),
    },
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'lucide-react'],
  },
  build: {
    outDir: './dist-analytics-preview',
    emptyOutDir: true,
    rollupOptions: {
      input: path.join(rootDir, 'analytics-preview.html'),
    },
  },
});
