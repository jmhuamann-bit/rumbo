/* Rumbo dentro de Claude.
   Como artefacto de Claude, Rumbo guarda el avance en la base de datos privada
   de la página (las reglas solo dejan leerla y escribirla a su dueño) y la
   sincroniza en vivo entre dispositivos, sin llaves. Cada registro es un campo
   con su JSON; los registros se reparten en documentos por quincena y por tipo
   para que ninguno crezca demasiado. */
import { gana } from './estado.js';

export const COLECCION = 'rumbo';
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** ¿Corre como artefacto de Claude? (o con el simulador local: ?claude en localhost) */
export function modoClaude() {
  if (typeof document !== 'undefined' && document.querySelector('meta[name="rumbo-modo"]')?.content === 'claude') return true;
  if (typeof location === 'undefined') return false;
  return LOCAL.includes(location.hostname) && new URLSearchParams(location.search).has('claude');
}

/** Enlace del artefacto en claude.ai (para el calendario), si la página lo conoce. */
export function enlaceArtefacto() {
  const u = typeof document !== 'undefined' ? document.querySelector('meta[name="rumbo-url"]')?.content || '' : '';
  return /^https:\/\/claude\.ai\//.test(u) ? u : '';
}

let simulador = null;
function prepararSimulador() {
  if (typeof window === 'undefined' || typeof window.claude?.use === 'function') return null;
  if (!LOCAL.includes(location.hostname) || !new URLSearchParams(location.search).has('claude')) return null;
  simulador ||= import('../herramientas/claude-simulado.js').catch((e) => console.warn('Sin simulador de Claude', e));
  return simulador;
}

const usos = new Map();
/** claude.use(nombre): el espacio de la capacidad, o null si esta vista no puede usarla. */
export function usar(nombre) {
  if (!usos.has(nombre)) {
    usos.set(nombre, (async () => {
      if (typeof window === 'undefined') return null;
      await prepararSimulador();
      for (let i = 0; i < 50 && typeof window.claude?.use !== 'function'; i++) await espera(200);
      if (typeof window.claude?.use !== 'function') return null;
      try { return (await window.claude.use(nombre)) || null; } catch { return null; }
    })());
  }
  return usos.get(nombre);
}

/** Código de error de la plataforma (los desconocidos cuentan como «unavailable»). */
export const codigoError = (e) => (e && typeof e === 'object' && typeof e.code === 'string' ? e.code : 'unavailable');

/* ---- reparto de registros en documentos ---- */

const FECHA = /(\d{4})-(\d{2})-(\d{2})/;
const SEMANA = /(\d{4})-W(\d{2})/;
const POR_ID = /^(?:chk:)?(ent|log|res|pf):([0-9a-z]{8})/;
const DESDE = Date.UTC(2025, 0, 1);
const HASTA = Date.UTC(2040, 0, 1);
const quincena = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${Number(d) <= 15 ? 'a' : 'b'}`;

/** Documento donde vive una clave. Siempre el mismo para la misma clave. */
export function grupoDe(clave) {
  const id = clave.match(POR_ID);
  if (id) {
    const ms = parseInt(id[2], 36);
    if (ms > DESDE && ms < HASTA) {
      const f = new Date(ms);
      return `i-${id[1]}-${quincena(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate())}`;
    }
  }
  const f = clave.match(FECHA);
  if (f) return `d-${quincena(f[1], f[2], f[3])}`;
  const s = clave.match(SEMANA);
  if (s) return `s-${s[1]}-${Number(s[2]) <= 26 ? 'a' : 'b'}`;
  const pref = (clave.split(':')[0] || '').replace(/[^a-z0-9]/gi, '').slice(0, 24);
  return `g-${pref || 'otros'}`;
}

/** Nombre de campo seguro para una clave (reversible). */
export function campoDe(clave) {
  let s = 'k';
  for (const b of new TextEncoder().encode(clave)) {
    const c = String.fromCharCode(b);
    s += /[A-Za-z0-9-]/.test(c) ? c : '_' + b.toString(16).padStart(2, '0');
  }
  return s;
}

export function claveDe(campo) {
  if (typeof campo !== 'string' || campo[0] !== 'k' || campo.length < 2) return null;
  const bytes = [];
  for (let i = 1; i < campo.length; i++) {
    if (campo[i] === '_') {
      const n = parseInt(campo.slice(i + 1, i + 3), 16);
      if (!Number.isFinite(n)) return null;
      bytes.push(n);
      i += 2;
    } else bytes.push(campo.charCodeAt(i));
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes)); } catch { return null; }
}

const TERMINALES = new Set(['revoked', 'not_granted', 'capability_disabled', 'capability_removed']);

/**
 * Sincroniza el estado del almacén con la base de datos del artefacto.
 * El almacén aporta: estado, aplicarRemoto(items), ponerSync(estado, mensaje), marcarGuardado().
 */
export class NubeClaude {
  constructor(almacen) {
    this.a = almacen;
    this.db = null;
    this.remoto = new Map(); // documento → Map(clave → JSON)
    this.docs = new Map(); // documento → última foto procesada
    this.textos = new WeakMap(); // registro → JSON
    this.listo = false; // ya llegó una foto confirmada por el servidor
    this.parado = false;
    this.enCurso = null;
    this.repetir = false;
    this.temporizador = null;
    this.reloj = null;
    this.cancelar = null;
    this.reintentos = 0;
  }

  async iniciar() {
    this.a.ponerSync('conectando');
    this.db = await usar('db');
    if (!this.db) {
      this.parar('Abre Rumbo con tu sesión de Claude iniciada para guardar tu avance. Por ahora, lo que marques queda solo en este dispositivo.');
      return;
    }
    this.escuchar();
  }

  parar(mensaje) {
    this.parado = true;
    clearTimeout(this.temporizador);
    clearTimeout(this.reloj);
    try { this.cancelar?.(); } catch { /* ya estaba cerrada */ }
    this.cancelar = null;
    this.a.ponerSync('sin-acceso', mensaje);
  }

  escuchar() {
    clearTimeout(this.reloj);
    this.reloj = setTimeout(() => {
      if (!this.listo && !this.parado) this.a.ponerSync('sin-conexion', 'Todavía no llego a tu cuenta de Claude. Lo que marques queda en este dispositivo y se guarda apenas vuelva la conexión.');
    }, 10000);
    try {
      this.cancelar = this.db.collection(COLECCION).onSnapshot((s) => this.recibir(s), (e) => this.fallo(e));
    } catch (e) {
      this.fallo(e);
    }
  }

  recibir(snap) {
    const items = {};
    const vivos = new Set();
    for (const doc of snap?.docs || []) {
      vivos.add(doc.id);
      if (this.docs.get(doc.id) === doc) continue; // sin cambios desde la última foto
      this.docs.set(doc.id, doc);
      const mapa = new Map();
      const datos = (doc.exists !== false && doc.data?.()) || {};
      for (const [campo, texto] of Object.entries(datos)) {
        const clave = claveDe(campo);
        if (clave === null || typeof texto !== 'string') continue;
        let it;
        try { it = JSON.parse(texto); } catch { continue; }
        if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
        mapa.set(clave, texto);
        items[clave] = it;
      }
      this.remoto.set(doc.id, mapa);
    }
    const confirmada = !snap?.metadata?.fromCache;
    if (confirmada) {
      for (const id of [...this.remoto.keys()]) if (!vivos.has(id)) { this.remoto.delete(id); this.docs.delete(id); }
      if (!this.listo) this.a.marcarGuardado();
      this.listo = true;
      this.reintentos = 0;
      clearTimeout(this.reloj);
    }
    if (Object.keys(items).length) this.a.aplicarRemoto(items);
    this.revisar();
  }

  fallo(e) {
    const c = codigoError(e);
    console.warn('Rumbo: la escucha de Claude se detuvo', c, e?.message || e);
    this.cancelar = null;
    if (TERMINALES.has(c)) { this.parar('Esta vista ya no tiene acceso a tus datos de Claude. Vuelve a abrir Rumbo desde tu cuenta.'); return; }
    if (c === 'invalid_argument') { this.a.ponerSync('error', 'Claude rechazó la lectura de tus datos.'); return; }
    this.a.ponerSync('sin-conexion', 'Se cortó la conexión con Claude. Reintento solo; tus cambios quedan en este dispositivo.');
    setTimeout(() => { if (!this.parado && !this.cancelar) this.escuchar(); }, c === 'resource_exhausted' ? 60000 : 4000 + Math.random() * 4000);
  }

  texto(item) {
    let t = this.textos.get(item);
    if (t === undefined) { t = JSON.stringify(item); this.textos.set(item, t); }
    return t;
  }

  /** Registros locales que la nube aún no tiene (o tiene en una versión que pierde). */
  pendientes() {
    const out = new Map();
    for (const [clave, item] of Object.entries(this.a.estado.items || {})) {
      if (!item || typeof item !== 'object') continue;
      const g = grupoDe(clave);
      const texto = this.texto(item);
      const remoto = this.remoto.get(g)?.get(clave);
      if (remoto === texto) continue;
      if (remoto !== undefined) {
        let r = null;
        try { r = JSON.parse(remoto); } catch { /* lo reemplazo */ }
        if (r && !gana(item, r)) continue;
      }
      if (!out.has(g)) out.set(g, { campos: {}, textos: new Map() });
      const p = out.get(g);
      p.campos[campoDe(clave)] = texto;
      p.textos.set(clave, texto);
    }
    return out;
  }

  hayPendientes() {
    return this.pendientes().size > 0;
  }

  /** Tras un cambio local o remoto: decide si hay algo que subir. */
  revisar() {
    if (this.parado) return;
    const hay = this.hayPendientes();
    if (!this.listo) { if (hay) this.a.ponerSync('pendiente'); return; }
    if (hay) { this.a.ponerSync('pendiente'); this.programar(1200); } else if (!this.enCurso) this.a.ponerSync('ok');
  }

  programar(ms) {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.subir(), ms);
  }

  /** Sube ya lo pendiente (una escritura a la vez). */
  subir() {
    clearTimeout(this.temporizador);
    if (!this.db || this.parado || !this.listo) return Promise.resolve();
    if (this.enCurso) { this.repetir = true; return this.enCurso; }
    this.enCurso = this._subir().finally(() => {
      this.enCurso = null;
      if (this.repetir) { this.repetir = false; this.programar(400); }
    });
    return this.enCurso;
  }

  async _subir() {
    const grupos = this.pendientes();
    if (!grupos.size) { this.a.ponerSync('ok'); return; }
    this.a.ponerSync('sincronizando');
    try {
      for (const [g, { campos, textos }] of grupos) {
        await this.escribir(g, campos);
        const mapa = new Map(this.remoto.get(g) || []);
        for (const [k, t] of textos) mapa.set(k, t);
        this.remoto.set(g, mapa);
      }
      this.reintentos = 0;
      this.a.marcarGuardado();
      if (this.hayPendientes()) { this.repetir = true; this.a.ponerSync('pendiente'); } else this.a.ponerSync('ok');
    } catch (e) {
      this.errorAlSubir(e);
    }
  }

  /** Mezcla los campos en el documento; si aún no existe, lo crea. */
  async escribir(g, campos) {
    const ref = this.db.doc(`${COLECCION}/${g}`);
    try {
      await ref.update(campos);
      return;
    } catch (e) {
      if (codigoError(e) !== 'invalid_argument') throw e;
      const foto = await ref.get();
      if (foto?.exists) throw e; // existe: el rechazo fue por otro motivo
    }
    await ref.set(campos);
  }

  errorAlSubir(e) {
    const c = codigoError(e);
    console.warn('Rumbo: no se pudo guardar en Claude', c, e?.message || e);
    if (TERMINALES.has(c)) { this.parar('Esta vista ya no tiene acceso a tus datos de Claude. Vuelve a abrir Rumbo desde tu cuenta.'); return; }
    if (c === 'quota_exceeded') { this.a.ponerSync('error', 'Tu espacio de datos en Claude está lleno. Pídele a Claude Code que archive meses antiguos.'); return; }
    if (c === 'invalid_argument') { this.a.ponerSync('error', 'Claude no aceptó un cambio (quizá un texto demasiado largo).'); return; }
    if (c === 'resource_exhausted') { this.a.ponerSync('pendiente', 'Muchos cambios seguidos: los guardo en unos segundos.'); this.programar(20000); return; }
    this.reintentos++;
    this.a.ponerSync('sin-conexion', 'No pude guardar en Claude. Reintento solo; tus cambios quedan en este dispositivo.');
    this.programar(this.reintentos === 1 ? 1500 + Math.random() * 2000 : 30000);
  }
}

/* ---- descargas y coach ---- */

const EXT_PERMITIDAS = /\.(txt|json|md|csv|html|pdf|zip|svg|png|jpg|jpeg)$/i;

/**
 * Ofrece un archivo con la capacidad de descargas de Claude.
 * Devuelve 'guardado', 'cancelado' o 'no-disponible' (el que llama ofrece copiar).
 */
export async function ofrecerArchivo(nombre, datos) {
  if (!EXT_PERMITIDAS.test(nombre)) return 'no-disponible';
  const descargas = await usar('downloads');
  if (!descargas?.save) return 'no-disponible';
  try {
    await descargas.save({ filename: nombre, data: datos });
    return 'guardado';
  } catch (e) {
    const c = codigoError(e);
    if (c === 'declined') return 'cancelado';
    if (c === 'rate_limited') return 'ocupado';
    return 'no-disponible';
  }
}
