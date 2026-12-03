/* Simulador local de window.claude para probar Rumbo «dentro de Claude» sin publicar.
   Se carga solo en localhost con ?claude. Imita las capacidades db (con escucha en
   vivo entre pestañas), sample (respuestas de ejemplo que se escriben de a poco)
   y downloads (con la lista de extensiones permitidas).
   En la consola: __simulado.offline = true para cortar la conexión;
   __simulado.reiniciar() para vaciar la base. */

const CLAVE = 'rumbo.simulado.db';
const canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('rumbo-simulado') : null;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const error = (code, message) => Object.assign(new Error(message), { code });

const estado = { offline: false, latencia: 120 };

function leerBase() {
  try { return JSON.parse(localStorage.getItem(CLAVE) || '{}'); } catch { return {}; }
}
function escribirBase(b) {
  localStorage.setItem(CLAVE, JSON.stringify(b));
  avisar();
  canal?.postMessage('cambio');
}

function validar(path, par) {
  const seg = String(path).split('/');
  if (seg.some((s) => !/^[A-Za-z0-9_\-.~:@+]+$/.test(s) || s === '.' || s === '..')) throw new TypeError(`Ruta inválida: ${path}`);
  if ((seg.length % 2 === 0) !== par) throw new TypeError(`Ruta con ${seg.length} segmentos: ${path}`);
}

function mezclar(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? mezclar(out[k], v) : v;
  }
  return out;
}

const fotos = new Map(); // ruta → { version, foto }
function foto(path, reg) {
  const previa = fotos.get(path);
  if (previa && reg && previa.version === reg.version) return previa.foto;
  const datos = reg ? Object.freeze(structuredClone(reg.data)) : undefined;
  const f = Object.freeze({ id: path.split('/').pop(), exists: !!reg, data: () => datos, metadata: { fromCache: false, hasPendingWrites: false } });
  if (reg) fotos.set(path, { version: reg.version, foto: f });
  return f;
}

const oyentes = new Set();
function avisar() {
  if (estado.offline) return;
  for (const o of oyentes) o();
}
canal?.addEventListener('message', () => avisar());

async function escribir(path, fn) {
  await espera(estado.latencia);
  if (estado.offline) throw error('unavailable', 'sin conexión (simulada)');
  const b = leerBase();
  const actual = b[path];
  const nuevo = fn(actual);
  if (nuevo === undefined) delete b[path];
  else {
    if (JSON.stringify(nuevo).length > 256 * 1024) throw error('invalid_argument', 'documento de más de 256 KiB');
    b[path] = { data: nuevo, version: (actual?.version || 0) + 1 };
  }
  escribirBase(b);
}

function docRef(path) {
  validar(path, true);
  return {
    id: path.split('/').pop(),
    path,
    async get() { await espera(estado.latencia); if (estado.offline) throw error('unavailable', 'sin conexión (simulada)'); return foto(path, leerBase()[path]); },
    set(data) { return escribir(path, () => structuredClone(data)); },
    update(data) {
      return escribir(path, (actual) => {
        if (!actual) throw error('invalid_argument', 'el documento no existe');
        return mezclar(actual.data, structuredClone(data));
      });
    },
    delete() { return escribir(path, () => undefined); },
    collection(sub) { return colRef(`${path}/${sub}`); },
    onSnapshot(next) {
      const enviar = () => next(foto(path, leerBase()[path]));
      oyentes.add(enviar);
      setTimeout(enviar, estado.latencia);
      return () => oyentes.delete(enviar);
    },
  };
}

function colRef(path) {
  validar(path, false);
  const docs = () => {
    const b = leerBase();
    return Object.keys(b).filter((k) => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).sort().map((k) => foto(k, b[k]));
  };
  const snap = (lista, fromCache) => ({ docs: lista, size: lista.length, empty: !lista.length, docChanges: () => lista.map((d, i) => ({ type: 'added', doc: d, oldIndex: -1, newIndex: i })), metadata: { fromCache, hasPendingWrites: false } });
  return {
    path,
    doc(id) { return docRef(`${path}/${id || Math.random().toString(36).slice(2, 12)}`); },
    async get() { await espera(estado.latencia); return snap(docs(), false); },
    onSnapshot(next) {
      let vivo = true;
      let estabaOffline = false;
      const enviar = () => { if (vivo) next(snap(docs(), false)); };
      // Como en Claude: primero una copia guardada (fromCache) y luego la confirmada.
      setTimeout(() => { if (vivo) next(snap(docs(), true)); }, 30);
      setTimeout(() => {
        if (!vivo) return;
        oyentes.add(enviar);
        if (estado.offline) estabaOffline = true; else enviar();
      }, estado.latencia * 3);
      // Al volver la conexión, entrega lo que haya cambiado.
      const vigia = setInterval(() => {
        if (!vivo) return;
        if (estado.offline) { estabaOffline = true; return; }
        if (estabaOffline) { estabaOffline = false; enviar(); }
      }, 500);
      return () => { vivo = false; oyentes.delete(enviar); clearInterval(vigia); };
    },
  };
}

const db = Object.freeze({ doc: docRef, collection: colRef });

/* ---- sample: respuestas de ejemplo ---- */
function manana() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function sample(input, opts = {}) {
  const ultimo = Array.isArray(input) ? input[input.length - 1]?.content || '' : String(input);
  const pidioCambios = /reorganiza|priorizo|atras|cambia|ajust/i.test(ultimo.split('Mi mensaje:').pop());
  let texto = '**Respuesta simulada** (esto no es Claude: es el simulador local).\n\nVas bien si mantienes lo esencial cada día:\n- Inglés primero, en la mañana.\n- Una sola cosa del programa por día.\n- Camina aunque sea 20 minutos.';
  if (pidioCambios) {
    texto += `\n\nPropongo dos cambios:\n\n\`\`\`json\n${JSON.stringify({ tareas: [{ fecha: manana(), area: 'ingles', texto: 'Simulacro corto de listening (30 min)', min: 30, prio: 1, det: 'Prueba del simulador' }], metas: {}, notas: ['Nota de prueba del simulador'] }, null, 1)}\n\`\`\``;
  }
  let actual = '';
  for (const trozo of texto.match(/[\s\S]{1,12}/g)) {
    if (opts.signal?.aborted) throw Object.assign(new DOMException('Detenido', 'AbortError'), { text: actual });
    await espera(25);
    actual += trozo;
    opts.onText?.({ text: actual, delta: trozo });
  }
  return { text: actual, truncated: false };
}
sample.limits = async () => ({ images: false });
sample.json = async () => null;

/* ---- downloads ---- */
const PERMITIDAS = /\.(gif|png|jpe?g|webp|mp4|webm|mov|txt|json|md|docx|pptx|epub|csv|ttf|html|svg|pdf|xlsx|zip|fig)$/i;
const downloads = Object.freeze({
  async save({ filename, data }) {
    if (!PERMITIDAS.test(filename || '')) throw error('rejected_extension', 'extensión no permitida');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    return { status: 'saved' };
  },
});

const capacidades = { db, sample, downloads };
window.claude = Object.freeze({
  use: (nombre) => new Promise((r) => setTimeout(() => r(capacidades[nombre] || null), 50)),
});
estado.reiniciar = () => { localStorage.removeItem(CLAVE); fotos.clear(); avisar(); canal?.postMessage('cambio'); };
estado.base = leerBase;
window.__simulado = estado;
console.info('Rumbo: simulador de Claude activo (db, sample, downloads).');
