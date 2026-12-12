import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { generateLegalStaticAssets } from './src/build/generateLegalStatic';
import { generateSeoStaticAssets } from './src/build/generateSeoStatic';
import { copySelfHostedFontsToPublic } from './src/build/selfHostedFonts';
import { createSeoStaticDevMiddleware } from './src/build/seoStaticDevMiddleware';

const PROJECT_ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(PROJECT_ROOT, 'public');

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
    plugins: [seoStaticPagesPlugin(), seoStaticDevServePlugin(), react()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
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
