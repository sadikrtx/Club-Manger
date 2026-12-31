import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const buildId = process.env.BUILD_ID || Date.now().toString(36);
  const buildTime = new Date().toISOString();
  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'offline.html',
        ],
        manifest: {
          id: '/',
          name: 'Club Manager',
          short_name: 'Club Manager',
          description: 'বাংলাদেশের ক্লাব ও সংগঠনের সদস্য তালিকা, চাঁদা, হিসাব, নোটিশ, খেলাধুলা ও চ্যাট পরিচালনার নিরাপদ অ্যাপ।',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          theme_color: '#065F46',
          background_color: '#F6F9F7',
          lang: 'bn',
          icons: [
            {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
            {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
            {src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          globPatterns: [
            'assets/index-*.css',
          ],
          globIgnores: [
            '**/src/assets/**',
            '**/*.map',
            '**/index.html',
            '**/scanner-vendor-*.js',
            '**/qr-vendor-*.js',
            '**/firebase-vendor-*.js',
            '**/SuperAdminDashboardPage-*.js',
            '**/DemoProviders-*.js',
            '**/DemoWorkspaceEntry-*.js',
            '**/Tenant*.js',
          ],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          navigateFallback: null,
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: ({request, url}) =>
                request.mode === 'navigate' &&
                !url.pathname.startsWith('/api/') &&
                url.pathname !== '/version.json' &&
                url.pathname !== '/offline.html',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'html-shell-cache',
                networkTimeoutSeconds: 3,
                expiration: {maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 7},
                cacheableResponse: {statuses: [0, 200]},
                plugins: [
                  {
                    handlerDidError: async () => {
                      const offline = await caches.match('/offline.html', {ignoreSearch: true});
                      return offline || Response.error();
                    },
                  },
                ],
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {maxEntries: 16, maxAgeSeconds: 60 * 60 * 24 * 365},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const publicDir = path.resolve(__dirname, 'public');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(path.resolve(distDir, 'version.json'), JSON.stringify({buildId, builtAt: buildTime}), 'utf8');
          }
          for (const staticName of ['robots.txt', 'sitemap.xml']) {
            const srcFile = path.resolve(publicDir, staticName);
            const destFile = path.resolve(distDir, staticName);
            if (fs.existsSync(srcFile) && fs.existsSync(distDir)) {
              fs.copyFileSync(srcFile, destFile);
            }
          }
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          try {
            const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
            const distHtmlPath = path.resolve(distDir, 'index.html');
            if (!fs.existsSync(cfgPath) || !fs.existsSync(distHtmlPath)) return;
            const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
              projectId?: string;
              firestoreDatabaseId?: string;
            };
            if (!cfg.projectId) return;
            const dbId = cfg.firestoreDatabaseId || '(default)';
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), 3000);
            const res = await fetch(
              `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(dbId)}/documents/platformSettings/public`,
              {signal: ctrl.signal},
            );
            clearTimeout(timer);
            if (!res.ok) return;
            const data = (await res.json()) as {
              fields?: Record<string, {stringValue?: string}>;
            };
            const f = data.fields || {};
            const seoTitle = f.seoTitle?.stringValue?.trim();
            const seoDesc = f.seoDescription?.stringValue?.trim();
            const seoKw = f.seoKeywords?.stringValue?.trim();
            const appName = f.appName?.stringValue?.trim();
            const esc = (s: string) =>
              s
                .replace(/&/g, '&amp;')
                .replace(/"/g, '&quot;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;');
            let html = fs.readFileSync(distHtmlPath, 'utf8');
            if (seoTitle) {
              const t = esc(seoTitle);
              html = html
                .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
                .replace(/<meta[^>]*property=["']og:title["'][^>]*>/i, `<meta property="og:title" content="${t}" />`)
                .replace(/<meta[^>]*name=["']twitter:title["'][^>]*>/i, `<meta name="twitter:title" content="${t}" />`);
            }
            if (seoDesc) {
              const d = esc(seoDesc);
              html = html
                .replace(/<meta[^>]*name=["']description["'][^>]*>/i, `<meta name="description" content="${d}" />`)
                .replace(/<meta[^>]*property=["']og:description["'][^>]*>/i, `<meta property="og:description" content="${d}" />`)
                .replace(/<meta[^>]*name=["']twitter:description["'][^>]*>/i, `<meta name="twitter:description" content="${d}" />`);
            }
            if (seoKw) {
              html = html.replace(/<meta[^>]*name=["']keywords["'][^>]*>/i, `<meta name="keywords" content="${esc(seoKw)}" />`);
            }
            if (appName) {
              html = html.replace(/<meta[^>]*property=["']og:site_name["'][^>]*>/i, `<meta property="og:site_name" content="${esc(appName)}" />`);
            }
            fs.writeFileSync(distHtmlPath, html, 'utf8');
          } catch {
            // keep built static SEO fallback
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'firebase-vendor';
            }
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) {
              return 'react-vendor';
            }
            if (id.includes('/lucide-react/')) {
              return 'icons-vendor';
            }
            if (id.includes('/html5-qrcode/')) {
              return 'scanner-vendor';
            }
            if (id.includes('/qrcode/')) {
              return 'qr-vendor';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
