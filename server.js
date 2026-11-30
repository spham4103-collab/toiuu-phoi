/**
 * ============================================================================
 * PURE STATIC LOCAL WEB SERVER — xepphoi.cloud (CƠ KHÍ AN BÌNH)
 * Không Database, không Auth, không lưu trữ phía máy chủ.
 * ============================================================================
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ROOT_DIR = __dirname;
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3000);
const HOST = (process.env.HOST || '127.0.0.1').trim();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

const PUBLIC_ROOT_FILES = new Set([
  'index.html',
  'toi-uu-engine.js',
  'sw.js',
  'manifest.json',
  'logo_an_binh.jpg'
]);
const PUBLIC_ROOT_DIRS = new Set(['css', 'js']);

function resolveUnderBase(baseDir, relPath) {
  const absBase = path.resolve(baseDir);
  const absTarget = path.resolve(absBase, relPath);
  if (absTarget === absBase || absTarget.startsWith(absBase + path.sep)) {
    return absTarget;
  }
  return null;
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname = '/';
  try {
    pathname = decodeURIComponent(parsedUrl.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  const rawSegments = pathname.split('/').filter(Boolean);
  if (pathname.includes('\0') || rawSegments.some(seg => seg.startsWith('.') || seg.includes('..'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  const relPath = (pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  const topSeg = relPath.toLowerCase().split('/')[0] || '';
  if (!PUBLIC_ROOT_FILES.has(relPath) && !PUBLIC_ROOT_DIRS.has(topSeg)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 - Not Found');
    return;
  }

  let fullPath = null;
  for (const baseDir of [DIST_DIR, ROOT_DIR]) {
    const candidate = resolveUnderBase(baseDir, relPath);
    if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      fullPath = candidate;
      break;
    }
  }

  if (!fullPath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 - Not Found');
    return;
  }

  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext];
  if (!contentType) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('403 Forbidden');
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': 'no-cache'
  });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`xepphoi.cloud pure nesting server listening at http://${HOST}:${PORT}`);
});
