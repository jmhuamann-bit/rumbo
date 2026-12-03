// Servidor local para probar Rumbo sin GitHub.
// Sirve la app y simula la API de contenidos de GitHub sobre una carpeta de datos de prueba.
// Uso: node herramientas/servidor-dev.mjs [--puerto 5190] [--datos carpeta] [--semilla ruta/plan.json] [--lento]
// Luego abre http://localhost:5190/?dev (GitHub simulado) o http://localhost:5190/?claude (Claude simulado)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (n, def) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const puerto = Number(arg('--puerto', 5190));
const datos = path.resolve(arg('--datos', path.join(raiz, '.datos-dev')));
const semilla = arg('--semilla', path.join(raiz, '..', 'rumbo-datos', 'plan.json'));
const lento = args.includes('--lento');

fs.mkdirSync(datos, { recursive: true });
if (!fs.existsSync(path.join(datos, 'plan.json')) && fs.existsSync(semilla)) fs.copyFileSync(semilla, path.join(datos, 'plan.json'));

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};

const shaBlob = (buf) => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const json = (res, codigo, obj) => { res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
const leerCuerpo = (req) => new Promise((ok, mal) => { const t = []; req.on('data', (c) => t.push(c)); req.on('end', () => ok(Buffer.concat(t))); req.on('error', mal); });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(req, res, url) {
  const m = url.pathname.match(/^\/__gh\/repos\/[^/]+\/[^/]+\/contents\/?(.*)$/);
  if (!m) return json(res, 404, { message: 'Not Found' });
  if (lento) await espera(400);
  const rel = decodeURIComponent(m[1] || '');
  if (rel.includes('..')) return json(res, 400, { message: 'Bad path' });
  const archivo = path.join(datos, rel);
  if (req.method === 'GET') {
    if (!rel) {
      const lista = fs.readdirSync(datos, { withFileTypes: true }).filter((d) => d.isFile()).map((d) => {
        const b = fs.readFileSync(path.join(datos, d.name));
        return { name: d.name, path: d.name, sha: shaBlob(b), size: b.length, type: 'file' };
      });
      console.log(`[gh] GET / → ${lista.length} archivos`);
      return json(res, 200, lista);
    }
    if (!fs.existsSync(archivo)) { console.log(`[gh] GET ${rel} → 404`); return json(res, 404, { message: 'Not Found' }); }
    const b = fs.readFileSync(archivo);
    console.log(`[gh] GET ${rel} → 200`);
    if ((req.headers.accept || '').includes('raw')) { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(b); }
    const b64 = b.toString('base64').replace(/(.{60})/g, '$1\n');
    return json(res, 200, { name: rel, path: rel, sha: shaBlob(b), size: b.length, type: 'file', encoding: 'base64', content: b64 });
  }
  if (req.method === 'PUT') {
    const cuerpo = JSON.parse((await leerCuerpo(req)).toString('utf8') || '{}');
    const existe = fs.existsSync(archivo);
    if (existe) {
      const actual = shaBlob(fs.readFileSync(archivo));
      if (!cuerpo.sha) { console.log(`[gh] PUT ${rel} → 422 sin sha`); return json(res, 422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' }); }
      if (cuerpo.sha !== actual) { console.log(`[gh] PUT ${rel} → 409 conflicto`); return json(res, 409, { message: `${rel} does not match ${cuerpo.sha}` }); }
    }
    const b = Buffer.from(cuerpo.content || '', 'base64');
    fs.writeFileSync(archivo, b);
    const sha = shaBlob(b);
    console.log(`[gh] PUT ${rel} → ${existe ? 200 : 201} «${cuerpo.message}»`);
    return json(res, existe ? 200 : 201, { content: { name: rel, path: rel, sha }, commit: { message: cuerpo.message } });
  }
  return json(res, 405, { message: 'Method not allowed' });
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (url.pathname.startsWith('/__gh/')) return await api(req, res, url);
    if (url.pathname === '/__dev/escribir' && req.method === 'PUT') {
      const nombre = path.basename(url.searchParams.get('archivo') || 'estado.json');
      fs.writeFileSync(path.join(datos, nombre), await leerCuerpo(req));
      console.log(`[dev] ${nombre} reemplazado desde fuera`);
      return json(res, 200, { ok: true });
    }
    // Modo Claude simulado (?claude): el plan se sirve junto a la página, como en el artefacto.
    if (url.pathname === '/plan.json') {
      const p = path.join(datos, 'plan.json');
      if (!fs.existsSync(p)) return json(res, 404, { message: 'Sin plan.json en los datos de prueba' });
      res.writeHead(200, { 'Content-Type': TIPOS['.json'], 'Cache-Control': 'no-store' });
      return fs.createReadStream(p).pipe(res);
    }
    let ruta = decodeURIComponent(url.pathname);
    if (ruta.endsWith('/')) ruta += 'index.html';
    const archivo = path.resolve(path.join(raiz, ruta));
    if (!archivo.startsWith(raiz) || archivo.includes(`${path.sep}.datos-dev`) || !fs.existsSync(archivo) || fs.statSync(archivo).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('No encontrado');
    }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(archivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(archivo).pipe(res);
  } catch (e) {
    console.error(e);
    json(res, 500, { message: e.message });
  }
});

servidor.listen(puerto, () => console.log(`Rumbo en http://localhost:${puerto}/?dev (o /?claude) · datos de prueba: ${datos}`));
