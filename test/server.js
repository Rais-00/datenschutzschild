// Kleiner Test-Server für die Test-Roboter: liefert die App aus und nimmt das Selbsttest-Ergebnis an.
// Aufruf: node test/server.js [port]   -> schreibt test-ergebnis.json, sobald der Selbsttest fertig ist
const http = require('http'), fs = require('fs'), path = require('path');
const WURZEL = path.resolve(__dirname, '..'), PORT = +process.argv[2] || 8080;
const ARTEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.pdf': 'application/pdf', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8', '.ttf': 'font/ttf', '.pfb': 'application/octet-stream', '.bcmap': 'application/octet-stream' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/__ergebnis')) {
    let b = ''; req.on('data', d => b += d); req.on('end', () => { fs.writeFileSync(path.join(WURZEL, 'test-ergebnis.json'), b); console.log('Ergebnis erhalten'); res.end('ok'); });
    return;
  }
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = path.join(WURZEL, u.endsWith('/') ? u + 'index.html' : u);
  if (!f.startsWith(WURZEL) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nicht gefunden'); return; }
  res.writeHead(200, { 'Content-Type': ARTEN[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('Test-Server auf Port ' + PORT));
