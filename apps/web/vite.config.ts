import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Read VITE_* variables from the single root .env (TECH_STACK.md section 11).
const ENV_DIR = '../../'

/**
 * Production build safety (Phase 4A, docs/operations/SECURITY.md):
 *  - a production build in mock sign-in mode fails, unless the operator explicitly builds an offline demo
 *    (ALLOW_MOCK_BUILD=true), so mock authentication can never reach a real deployment by accident;
 *  - the mock demo password is injected only into mock-mode builds;
 *  - dist/_headers (understood by Cloudflare Pages and Netlify; other hosts: copy the values) carries the web app's
 *    security headers, with a Content Security Policy whose connect-src is the configured API origin only.
 */
function securityBuild(mode: string, env: Record<string, string>): Plugin {
  const mock = env.VITE_AUTH_MODE === 'mock'
  return {
    name: 'jrp-security-build',
    apply: 'build',
    configResolved() {
      if (mode === 'production' && mock && process.env.ALLOW_MOCK_BUILD !== 'true')
        throw new Error('Refusing to build for production with VITE_AUTH_MODE=mock (in-browser demo sign-in). Unset it, or set ALLOW_MOCK_BUILD=true for an offline demo build only.')
      if (mode === 'production' && !mock && !env.VITE_API_URL)
        throw new Error('VITE_API_URL must be set for a production build (the https:// URL of the API, ending in /api).')
    },
    generateBundle() {
      const apiOrigin = env.VITE_API_URL ? new URL(env.VITE_API_URL).origin : "'self'"
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        // 'unsafe-inline' for styles only: sonner (toasts) and react-style-singleton (dialog scroll lock) inject <style>
        // elements at runtime, and a static host cannot add per-response nonces. Scripts stay strictly same-origin, which
        // is what blocks script injection.
        // Google Fonts (src/index.css) is the only third-party origin: stylesheet and font files. Self-hosting the two
        // fonts would remove it (backlog B-11).
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data:",
        "font-src 'self' data: https://fonts.gstatic.com",
        `connect-src 'self' ${apiOrigin}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
      ].join('; ')
      const headers = [
        '/*',
        `  Content-Security-Policy: ${csp}`,
        '  X-Frame-Options: DENY',
        '  X-Content-Type-Options: nosniff',
        '  Referrer-Policy: strict-origin-when-cross-origin',
        '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
        '  Cross-Origin-Opener-Policy: same-origin',
        '  Strict-Transport-Security: max-age=31536000; includeSubDomains',
        '/index.html',
        '  Cache-Control: no-cache',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
        '',
      ].join('\n')
      this.emitFile({ type: 'asset', fileName: '_headers', source: headers })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, path.resolve(__dirname, ENV_DIR), 'VITE_')
  const mock = env.VITE_AUTH_MODE === 'mock'
  return {
    plugins: [react(), tailwindcss(), securityBuild(mode, env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    envDir: ENV_DIR,
    define: {
      __MOCK_DEMO_PASSWORD__: JSON.stringify(mock ? 'demo1234' : ''),
    },
    build: {
      // Never publish source maps: they would expose the full source and comments of the deployed app.
      sourcemap: false,
    },
  }
})
