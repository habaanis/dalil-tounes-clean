import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * Rend le <link rel="stylesheet"> généré par Vite non bloquant via la technique
 * preload + onload swap. Le CSS critique du Hero est inline dans index.html,
 * donc l'affichage initial reste correct avant que la feuille complète n'arrive.
 */
const nonBlockingCssPlugin = {
  name: 'non-blocking-css',
  transformIndexHtml(html: string) {
    if (html.includes('name="dalil-private-loyalty"')) return html;
    return html.replace(
      /<link rel="stylesheet"([^>]*?)>/g,
      (match: string) => {
        const attrs = match.slice('<link rel="stylesheet"'.length, -1);
        return (
          `<link rel="preload" as="style" fetchpriority="low"${attrs} onload="this.onload=null;this.rel='stylesheet'">` +
          `<noscript><link rel="stylesheet"${attrs}></noscript>`
        );
      }
    );
  },
};

/**
 * Injecte uniquement des informations publiques nécessaires à l'activation des
 * outils de mesure. VERCEL_ENV vaut "production", "preview" ou "development"
 * sur Vercel. En dehors de Vercel, le suivi reste désactivé par défaut.
 */
const analyticsEnvironmentPlugin = {
  name: 'analytics-environment',
  transformIndexHtml(html: string) {
    const vercelEnvironment = process.env.VERCEL_ENV || 'development';
    const metaPixelId = process.env.VITE_META_PIXEL_ID || '';

    return html
      .replace('__DALIL_VERCEL_ENV__', JSON.stringify(vercelEnvironment))
      .replace('__DALIL_META_PIXEL_ID__', JSON.stringify(metaPixelId));
  },
};

// Same immutable identifier is embedded in JS and emitted as a small, uncached
// version manifest. Unlike the service-worker script, it changes on EVERY build.
const dalilBuildVersion = process.env.VERCEL_GIT_COMMIT_SHA
  || process.env.GITHUB_SHA
  || `local-${Date.now()}`;
const dalilVersionManifestPlugin = {
  name: 'dalil-version-manifest',
  generateBundle(this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void }) {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: dalilBuildVersion }) });
  },
};

export default defineConfig({
  define: { __DALIL_BUILD_VERSION__: JSON.stringify(dalilBuildVersion) },
  plugins: [react(), analyticsEnvironmentPlugin, nonBlockingCssPlugin, dalilVersionManifestPlugin],
  esbuild: {
    drop: ['console', 'debugger'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['lucide-react'],
    include: ['cookie'],
  },
  server: {
    hmr: { overlay: true },
    watch: { usePolling: false },
  },
  build: {
    rollupOptions: {
      input: { index: path.resolve(__dirname, 'index.html'), fidelite: path.resolve(__dirname, 'fidelite.html') },
      output: {
        manualChunks(id) {
          // Contextes React globaux : DOIVENT rester dans le chunk principal
          // (l'entrée), sinon un lazy chunk pourrait importer une seconde copie
          // du module et obtenir un Symbol distinct de celui du Provider,
          // provoquant « useLanguage must be used within LanguageProvider ».
          // Retourner undefined garde ces modules dans l'entry chunk.
          if (id.includes('/src/context/')) {
            return undefined;
          }
          // Bibliothèques critiques au démarrage — chunk dédié pour le cache long terme
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/react-router-dom/') || id.includes('node_modules/react-router/')) {
            return 'vendor-router';
          }
          // Supabase chargé de façon asynchrone — chunk séparé
          if (id.includes('node_modules/@supabase/')) {
            return 'vendor-supabase';
          }
          // Carte leaflet — rarement utilisée, chunk paresseux
          if (id.includes('node_modules/leaflet') || id.includes('node_modules/react-leaflet')) {
            return 'vendor-map';
          }
          // Framer-motion — animations, non critique au FCP
          if (id.includes('node_modules/framer-motion')) {
            return 'vendor-motion';
          }
          // Icônes lucide — volumineuses, isolées pour tree-shaking optimal
          if (id.includes('node_modules/lucide-react')) {
            return 'vendor-icons';
          }
          // QR code — très rarement utilisé
          if (id.includes('node_modules/qrcode')) {
            return 'vendor-qrcode';
          }
        },
        assetFileNames: 'assets/[name]-[hash][extname]',
        chunkFileNames: 'assets/[name]-[hash].js',
        entryFileNames: 'assets/[name]-[hash].js',
      },
    },
    // Empêche le preload automatique du chunk Supabase : il reste chargé
    // dynamiquement au premier besoin (focus recherche, fetch Home, auth).
    modulePreload: {
      resolveDependencies: (_filename, deps) =>
        deps.filter((d) => !d.includes('vendor-supabase')),
    },
    chunkSizeWarningLimit: 600,
    sourcemap: false,
    minify: 'esbuild',
    target: 'esnext',
    cssCodeSplit: true,
  },
});
