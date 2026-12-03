// Arma la carpeta que se publica como artefacto de Claude: la app + el plan privado.
// Dentro de Claude no hay service worker, ni manifiesto, ni CSP propia (el visor pone la suya),
// y la página se marca con <meta name="rumbo-modo" content="claude">.
// Uso: node herramientas/construir-artefacto.mjs [--salida carpeta] [--plan ruta/plan.json] [--url https://claude.ai/...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const arg = (n, def) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : def; };
const salida = path.resolve(arg('--salida', path.join(raiz, '..', 'rumbo-datos', 'artefacto')));
const plan = path.resolve(arg('--plan', path.join(raiz, '..', 'rumbo-datos', 'plan.json')));
const url = arg('--url', '');

if (!fs.existsSync(plan)) throw new Error(`No encuentro el plan: ${plan}`);
if (url && !/^https:\/\/claude\.ai\/[\w\-/]+$/.test(url)) throw new Error('--url debe ser el enlace https://claude.ai/... del artefacto');
JSON.parse(fs.readFileSync(plan, 'utf8')); // que sea JSON válido

fs.rmSync(salida, { recursive: true, force: true });
fs.mkdirSync(salida, { recursive: true });
const copiados = [];
const copiar = (rel, destino = rel) => {
  const a = path.join(raiz, rel);
  const b = path.join(salida, destino);
  fs.mkdirSync(path.dirname(b), { recursive: true });
  fs.copyFileSync(a, b);
  copiados.push(destino.replace(/\\/g, '/'));
};

for (const dir of ['src', 'src/vistas']) {
  for (const f of fs.readdirSync(path.join(raiz, dir)).sort()) {
    if (f.endsWith('.js') && fs.statSync(path.join(raiz, dir, f)).isFile()) copiar(`${dir}/${f}`);
  }
}
copiar('estilos.css');
copiar('iconos/icono.svg');
fs.copyFileSync(plan, path.join(salida, 'plan.json'));
copiados.push('plan.json');

let indice = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const quitar = [
  /<meta http-equiv="Content-Security-Policy"[^>]*>\n?/,
  /<link rel="manifest"[^>]*>\n?/,
  /<link rel="icon" href="iconos\/icono-192\.png"[^>]*>\n?/,
  /<link rel="apple-touch-icon"[^>]*>\n?/,
  /<meta name="apple-mobile-web-app-capable"[^>]*>\n?/,
  /<meta name="mobile-web-app-capable"[^>]*>\n?/,
  /<meta name="apple-mobile-web-app-title"[^>]*>\n?/,
];
for (const r of quitar) {
  if (!r.test(indice)) throw new Error(`index.html cambió: no encuentro ${r}`);
  indice = indice.replace(r, '');
}
const metas = `<meta name="rumbo-modo" content="claude">\n${url ? `<meta name="rumbo-url" content="${url}">\n` : ''}`;
indice = indice.replace('<title>Rumbo</title>\n', () => `<title>Rumbo</title>\n${metas}`);
if (!indice.includes('name="rumbo-modo"')) throw new Error('No pude marcar el modo Claude en index.html');
fs.writeFileSync(path.join(salida, 'index.html'), indice);
copiados.unshift('index.html');

fs.writeFileSync(path.join(salida, 'archivos.json'), JSON.stringify(copiados, null, 1));
console.log(`Artefacto listo en ${salida}: ${copiados.length} archivos${url ? ` · enlace ${url}` : ''}`);
