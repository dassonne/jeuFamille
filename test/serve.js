import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
export const serve = (port) => createServer(async (req, res) => {
  try {
    let path = normalize(new URL(req.url, 'http://x').pathname);
    path = path.replace(/^\/jeuFamille\//, '/'); // même sous-dossier que GitHub Pages
    if (path === '/') path = '/index.html';
    const body = await readFile(new URL(`../docs${path}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': `${TYPES[extname(path)] ?? 'text/plain'}; charset=utf-8`, 'Cache-Control': 'no-store' });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
}).listen(port);
if (process.argv[1]?.endsWith('serve.js')) { serve(process.env.PORT || 3000); console.log('http://localhost:3000'); }
