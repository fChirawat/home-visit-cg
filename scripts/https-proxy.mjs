// Dev HTTPS front for the running app (pnpm start on :3000) so phones on the same Wi-Fi get a secure context —
// needed for GPS (navigator.geolocation). Certificate: run scripts/https-cert.ps1 first (self-signed: the phone
// shows a warning once; choose "Advanced → Proceed").  Usage: node scripts/https-proxy.mjs [httpsPort=3443] [target=3000]
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || 3443);
const target = Number(process.argv[3] || 3000);
const pfx = path.join(root, '.cert', 'dev.pfx');
if (!fs.existsSync(pfx)) {
  console.error('No certificate: run  powershell -ExecutionPolicy Bypass -File scripts/https-cert.ps1  first');
  process.exit(1);
}
const server = https.createServer(
  { pfx: fs.readFileSync(pfx), passphrase: fs.readFileSync(path.join(root, '.cert', 'pass.txt'), 'utf8').trim() },
  (req, res) => {
    const up = http.request(
      {
        host: '127.0.0.1',
        port: target,
        method: req.method,
        path: req.url,
        headers: { ...req.headers, 'x-forwarded-proto': 'https', 'x-forwarded-host': req.headers.host },
      },
      (r) => {
        res.writeHead(r.statusCode || 502, r.headers);
        r.pipe(res);
      },
    );
    up.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('แอปยังไม่ได้เปิด (pnpm start บนพอร์ต ' + target + ')');
    });
    req.pipe(up);
  },
);
server.listen(port, '0.0.0.0', () => {
  const ips = Object.values(os.networkInterfaces())
    .flat()
    .filter((a) => a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address);
  console.log(`HTTPS proxy → http://127.0.0.1:${target}`);
  for (const ip of ['localhost', ...ips]) console.log(`  https://${ip}:${port}`);
});
