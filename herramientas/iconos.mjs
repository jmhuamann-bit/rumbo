// Genera los íconos de Rumbo (SVG + PNG) sin dependencias.
// Uso: node herramientas/iconos.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'iconos');
fs.mkdirSync(dir, { recursive: true });

const FONDO_A = [70, 68, 212];   // #4644d4
const FONDO_B = [108, 92, 240];  // #6c5cf0

// Aguja de brújula girada 45° (apunta arriba a la derecha), en coordenadas 0..1
function aguja(escala = 1) {
  const c = 0.5;
  const rot = (x, y) => {
    const a = Math.PI / 4;
    return [c + (x * Math.cos(a) - y * Math.sin(a)) * escala, c + (x * Math.sin(a) + y * Math.cos(a)) * escala];
  };
  const norte = [rot(0, -0.33), rot(0.105, 0), rot(-0.105, 0)];
  const sur = [rot(0, 0.33), rot(-0.105, 0), rot(0.105, 0)];
  return { norte, sur };
}

function svg() {
  const { norte, sur } = aguja();
  const p = (pts) => pts.map(([x, y]) => `${(x * 512).toFixed(1)},${(y * 512).toFixed(1)}`).join(' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4644d4"/><stop offset="1" stop-color="#6c5cf0"/></linearGradient></defs>
<rect width="512" height="512" rx="112" fill="url(#g)"/>
<circle cx="256" cy="256" r="182" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="18"/>
<polygon points="${p(sur)}" fill="#fff" fill-opacity=".45"/>
<polygon points="${p(norte)}" fill="#fff"/>
<circle cx="256" cy="256" r="16" fill="#4f4adb"/>
</svg>
`;
}

function dentroTri(px, py, [a, b, c]) {
  const s = (p1, p2, p3) => (p1[0] - p3[0]) * (p2[1] - p3[1]) - (p2[0] - p3[0]) * (p1[1] - p3[1]);
  const pt = [px, py];
  const d1 = s(pt, a, b), d2 = s(pt, b, c), d3 = s(pt, c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function rasterizar(tam, { redondeo = 0.22, escala = 1, opaco = false } = {}) {
  const { norte, sur } = aguja(escala);
  const px = Buffer.alloc(tam * tam * 4);
  const N = 4;
  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const u = (x + (sx + 0.5) / N) / tam;
          const v = (y + (sy + 0.5) / N) / tam;
          // fondo redondeado
          let dentro = true;
          if (redondeo > 0) {
            const rr = redondeo;
            const cx = Math.min(Math.max(u, rr), 1 - rr);
            const cy = Math.min(Math.max(v, rr), 1 - rr);
            dentro = (u - cx) ** 2 + (v - cy) ** 2 <= rr * rr;
          }
          if (!dentro) continue;
          const t = (u + v) / 2;
          let col = FONDO_A.map((c0, i) => c0 + (FONDO_B[i] - c0) * t);
          const mezclar = (c2, al) => { col = col.map((c0, i) => c0 * (1 - al) + c2[i] * al); };
          const d = Math.hypot(u - 0.5, v - 0.5);
          if (Math.abs(d - 0.355 * escala) < 0.0176 * escala) mezclar([255, 255, 255], 0.28);
          if (dentroTri(u, v, sur)) mezclar([255, 255, 255], 0.45);
          if (dentroTri(u, v, norte)) mezclar([255, 255, 255], 1);
          if (d < 0.031 * escala) col = [79, 74, 219];
          r += col[0]; g += col[1]; b += col[2]; a += 255;
        }
      }
      const n = N * N;
      const i = (y * tam + x) * 4;
      const al = a / n;
      if (opaco) {
        const k = al / 255;
        px[i] = Math.round((r / n) * k + FONDO_A[0] * (1 - k));
        px[i + 1] = Math.round((g / n) * k + FONDO_A[1] * (1 - k));
        px[i + 2] = Math.round((b / n) * k + FONDO_A[2] * (1 - k));
        px[i + 3] = 255;
      } else {
        const k = a ? 255 / a : 0;
        px[i] = Math.round(r * k);
        px[i + 1] = Math.round(g * k);
        px[i + 2] = Math.round(b * k);
        px[i + 3] = Math.round(al);
      }
    }
  }
  return png(tam, tam, px);
}

const TABLA = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = TABLA[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function trozo(tipo, datos) {
  const t = Buffer.from(tipo, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(datos.length);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, datos])));
  return Buffer.concat([len, t, datos, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const filas = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { filas[y * (w * 4 + 1)] = 0; rgba.copy(filas, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', zlib.deflateSync(filas, { level: 9 })), trozo('IEND', Buffer.alloc(0))]);
}

fs.writeFileSync(path.join(dir, 'icono.svg'), svg());
fs.writeFileSync(path.join(dir, 'icono-192.png'), rasterizar(192));
fs.writeFileSync(path.join(dir, 'icono-512.png'), rasterizar(512));
fs.writeFileSync(path.join(dir, 'icono-maskable-512.png'), rasterizar(512, { redondeo: 0, escala: 0.8, opaco: true }));
fs.writeFileSync(path.join(dir, 'apple-touch-icon.png'), rasterizar(180, { redondeo: 0, escala: 0.9, opaco: true }));
console.log('Íconos listos en', dir);
