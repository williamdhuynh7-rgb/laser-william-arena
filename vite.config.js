import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

// LASER ARENA: the GAME: proof line names the build. Cloudflare Pages builds
// from a git checkout, so the last commit message is read with git (what the
// learner typed, or GitHub's default "Update game.js"). Fallbacks: the short
// CF_PAGES_COMMIT_SHA, then "local".
function buildLabel() {
  try {
    const msg = execSync('git log -1 --pretty=%s', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (msg) return msg.replace(/\s+/g, ' ').slice(0, 40);
  } catch { /* no git: fall through */ }
  const sha = process.env.CF_PAGES_COMMIT_SHA ?? process.env.GITHUB_SHA; // Cloudflare, or the GitHub Pages fallback
  if (sha) return sha.slice(0, 7);
  return 'local';
}

// MOD KIT: the learner's files live in /mods at the top of the repo (easy to
// find on GitHub). They are NOT bundled: the dev server serves them as they
// are, and the build copies them into dist/mods, so the game loads them at
// runtime and a typo shows a message instead of breaking the build.
function modsFolder() {
  const dir = resolve('mods');
  return {
    name: 'laser-arena-mods',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = req.url && req.url.match(/^\/mods\/([a-z0-9_-]+\.js)(\?.*)?$/i);
        if (!m) return next();
        const file = join(dir, m[1]);
        if (!existsSync(file)) { res.statusCode = 404; return res.end('not found'); }
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readFileSync(file));
      });
    },
    writeBundle(opts) {
      const out = join(opts.dir ?? 'dist', 'mods');
      mkdirSync(out, { recursive: true });
      for (const f of readdirSync(dir)) if (f.endsWith('.js') && !f.startsWith('._')) copyFileSync(join(dir, f), join(out, f));
    },
  };
}

export default defineConfig({
  // '/' on Cloudflare Pages; the GitHub Pages fallback builds with LA_BASE=/<repo>/
  base: process.env.LA_BASE ?? '/',
  plugins: [modsFolder()],
  define: { __BUILD_SHA__: JSON.stringify(process.env.LA_BUILD_LABEL ?? buildLabel()) },
  // Bind IPv4 explicitly: the default `localhost` binds ::1 only on macOS,
  // which the capture harness (127.0.0.1) cannot reach.
  // `hmr: false` when the capture harness owns the server (OW_NO_HMR=1): a file
  // saved by a concurrently-working agent otherwise reloads the page mid-capture
  // and playwright fails with "Execution context was destroyed".
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    hmr: process.env.OW_NO_HMR ? false : undefined,
  },
  preview: { host: '127.0.0.1' },
  // sourcemap off: a 6.6 MB map is not needed on Cloudflare Pages.
  build: { target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 4096 },
  // Large binary game assets served verbatim.
  assetsInclude: ['**/*.ktx2', '**/*.hdr', '**/*.exr', '**/*.bin', '**/*.glb'],
});
