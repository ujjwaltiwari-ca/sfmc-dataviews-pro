import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleStagingRequest } from './api/staging';
import { generateLegalStaticAssets } from './src/build/generateLegalStatic';
import { generateSeoStaticAssets } from './src/build/generateSeoStatic';
import { copySelfHostedFontsToPublic } from './src/build/selfHostedFonts';
import { createSeoStaticDevMiddleware } from './src/build/seoStaticDevMiddleware';

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');

async function handleLocalApiRoutes(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): Promise<void> {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (pathname !== '/api/staging') {
    next();
    return;
  }

  try {
    await handleStagingRequest(req, res);
  } catch (error) {
    if (!res.headersSent) {
      const message = error instanceof Error ? error.message : 'Local API route failed';
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: message }));
      return;
    }

    res.end();
  }
}

function localApiPlugin(): Plugin {
  return {
    name: 'vite-plugin-local-api-routes',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleLocalApiRoutes(req, res, next);
      });
    },
  };
}

function seoStaticPagesPlugin(): Plugin {
  return {
    name: 'vite-plugin-seo-static-pages',
    buildStart() {
      copySelfHostedFontsToPublic();
      const { tableCount, pageCount } = generateSeoStaticAssets();
      const legalCount = generateLegalStaticAssets();
      console.log(
        `[seo] Generated ${pageCount} view pages, guides, and sitemap for ${tableCount} tables; ${legalCount} legal pages.`,
      );
    },
  };
}

/** Serves `/views/...` HTML in dev (Vite otherwise falls through to the React SPA). */
function seoStaticDevServePlugin(): Plugin {
  return {
    name: 'vite-plugin-seo-static-dev-serve',
    apply: 'serve',
    configureServer(server) {
      const middleware = createSeoStaticDevMiddleware(PUBLIC_DIR);
      server.middlewares.use(middleware);
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => {
  return {
    plugins: [seoStaticPagesPlugin(), seoStaticDevServePlugin(), react(), localApiPlugin()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@codemirror') || id.includes('codemirror')) {
                return 'codemirror';
              }
              if (id.includes('lucide-react')) {
                return 'icons';
              }
            }
          },
        },
      },
    },
  };
});
