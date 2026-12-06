import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import mkcert from 'vite-plugin-mkcert'
import path from 'path'

/**
 * Browser Support Configuration
 *
 * Hardcoded esbuild targets for modern browser support.
 * These targets ensure compatibility with ~95% of global users while supporting
 * modern features like optional chaining, nullish coalescing, and dynamic imports.
 */
const BROWSER_TARGETS = [
  'chrome109',  // Jan 2023
  'firefox115', // Jul 2023 (ESR)
  'safari16',   // Sep 2022
  'edge109'     // Jan 2023
]

const vercelProxyConfig = {
  target: 'https://www.vyxelflow.com', // Added www to avoid 307 redirects the browser fails to handle cross-origin
  changeOrigin: true,
  secure: false, // Ignore self-signed/TLS issues in the proxy chain
  xfwd: false,   // CRITICAL: Disable X-Forwarded-* headers which trigger Cloudflare/Vercel WAF blocks
  configure: (proxy: any) => {
    // Handle errors gracefully so the browser gets a 502 instead of a hard connection drop (Failed to fetch)
    proxy.on('error', (err: any, req: any, res: any) => {
      console.error('[Vite Proxy Error]', err.message);
      if (res && !res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Proxy connection failed', details: err.message }));
      }
    });
    
    proxy.on('proxyReq', (proxyReq: any, req: any) => {
      // Impersonate production completely to bypass WAF protections
      proxyReq.setHeader('Origin', 'https://www.vyxelflow.com');
      proxyReq.setHeader('Referer', 'https://www.vyxelflow.com/');
      proxyReq.setHeader('Host', 'www.vyxelflow.com');
      
      // Explicitly remove any remaining forwarded headers just to be safe
      proxyReq.removeHeader('x-forwarded-for');
      proxyReq.removeHeader('x-forwarded-host');
      proxyReq.removeHeader('x-forwarded-proto');
    });
    
    proxy.on('proxyRes', (proxyRes: any) => {
      // Prevent cross-origin redirects from pulling the browser out of localhost
      const location = proxyRes.headers['location'];
      if (location && location.includes('vyxelflow.com')) {
        let newLocation = location.replace(/https?:\/\/(www\.)?vyxelflow\.com/, '');
        if (newLocation === '') {
          newLocation = '/';
        }
        proxyRes.headers['location'] = newLocation;
      }
    });
  }
};

const buildTime = Date.now();

export default defineConfig(({ mode }) => {
  const publicEnv = loadEnv(mode, process.cwd(), [
    'VITE_',
    'NEXT_PUBLIC_TURNSTILE_SITE_KEY',
  ]);
  const turnstileSiteKey = publicEnv.VITE_TURNSTILE_SITE_KEY
    || publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY
    || '';

  return {
    define: {
      __APP_VERSION__: buildTime,
      'import.meta.env.VITE_TURNSTILE_SITE_KEY': JSON.stringify(turnstileSiteKey),
    },
  envPrefix: ['VITE_'],
  plugins: [
    react(),
    ...(mode !== 'production' ? [mkcert()] : []),
    {
      name: 'generate-version',
      configureServer(server) {
        server.middlewares.use('/version.json', (req, res) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ version: buildTime }));
        });
      },
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify({ version: buildTime }),
        });
      },
    }
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    include: ['@supabase/supabase-js'],
    esbuildOptions: {
      target: BROWSER_TARGETS,
    },
  },
  build: {
    target: BROWSER_TARGETS,
    commonjsOptions: {
      include: [/node_modules/],
      transformMixedEsModules: true,
    },
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-animation': ['framer-motion', 'gsap'],
        },
      },
    },
  },
  // Strip console.log/warn in production builds — keep them only on localhost
  ...(mode === 'production' ? {
    esbuild: {
      drop: ['console', 'debugger'],
    },
  } : {}),
  ssr: {
    noExternal: ['@supabase/supabase-js'],
  },
  server: {
    // HTTPS is enabled automatically by vite-plugin-mkcert in dev mode.
    // Provides a trusted local SSL cert so OAuth redirect_uri works on localhost.
    host: true,        // Expose to network
    strictPort: false, // Use next available port if occupied
    open: false,       // Don't auto-open browser
    proxy: {
      // Proxy edge-sync-fb-pages to avoid localhost adblock/CORS issues
      '/edge-sync-fb-pages': {
        target: 'https://vyxel-edge-sync-fb-pages.confirmily-mcp.workers.dev',
        changeOrigin: true,
        secure: false, // Don't reject self-signed certs in proxy chain
        rewrite: (path) => path.replace(/^\/edge-sync-fb-pages/, '')
      },
      // All dashboard_agent endpoints and api routes proxy to production Vercel functions
      '/api/dashboard_agent': vercelProxyConfig,
      '/api': vercelProxyConfig,
      '/public-api': vercelProxyConfig,
    }
  },
  };
});
