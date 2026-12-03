/* Almacén de Rumbo: guarda todo en el navegador (funciona sin conexión) y lo
   sincroniza con la nube. Hay tres modos:
   - claude: Rumbo es un artefacto de Claude y el avance vive en la base de datos
     privada de la página (sin llaves; ver claude.js).
   - github: el avance vive en un repositorio privado de GitHub (con una llave).
   - dev: igual que github, contra el servidor local de pruebas.
   Cada dato es un registro con marca de tiempo; al juntar dos dispositivos gana
   el cambio más reciente por registro, así nada se pisa entero. */
import { ClienteGitHub, ErrorGitHub } from './github.js';
import { NubeClaude, modoClaude, usar } from './claude.js';
import { estadoVacio, fusionar, serializar, huella, gana } from './estado.js';

export { estadoVacio, fusionar, serializar, huella, gana };

export const REPO = { duenio: 'jmhuamann-bit', repo: 'rumbo-datos', rama: 'main' };

const claves = (p) => ({
  llave: p + 'llave',
  plan: p + 'plan',
  planSha: p + 'plan.sha',
  estado: p + 'estado',
  estadoSha: p + 'estado.sha',
  pendiente: p + 'pendiente',
  dispositivo: p + 'dispositivo',
  ultima: p + 'ultima',
});
const K_DEV = 'rumbo.dev';

const leer = (k, def = null) => {
  try { const v = localStorage.getItem(k); return v === null ? def : JSON.parse(v); } catch { return def; }
};
let avisoGuardar = false;
const guardar = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {
    if (!avisoGuardar) console.warn('No se pudo guardar en el navegador (se sigue sin copia local)', e?.message || e);
    avisoGuardar = true;
  }
};
const quitar = (k) => {
  try { localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
};

function idAleatorio(n = 8) {
  const abc = 'abcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}

export function nuevoId() {
  return Date.now().toString(36) + idAleatorio(4);
}

export function modoDev() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!local) return false;
  if (new URLSearchParams(location.search).has('dev')) guardar(K_DEV, true);
  return !!leer(K_DEV, false);
}

export class Almacen {
  constructor() {
    this.modo = modoClaude() ? 'claude' : modoDev() ? 'dev' : 'github';
    this.dev = this.modo === 'dev';
    this.K = claves(this.modo === 'claude' ? 'rumbo.c.' : 'rumbo.');
    this.oyentes = {};
    this.plan = leer(this.K.plan, null);
    this.estado = leer(this.K.estado, null) || estadoVacio();
    this.versionLocal = 0;
    this.enCurso = null;
    this.temporizador = null;
    const inicial = this.enClaude ? 'conectando' : this.llave ? 'pendiente' : 'sin-llave';
    this.estadoSync = { estado: inicial, mensaje: '', ultima: leer(this.K.ultima, null) };
    let disp = leer(this.K.dispositivo, null);
    if (!disp) { disp = idAleatorio(6); guardar(this.K.dispositivo, disp); }
    this.dispositivo = disp;
    this.nube = this.enClaude ? new NubeClaude(this) : null;
    this.sample = null; // coach de Claude (solo dentro de Claude)
    this.sampleListo = false;
  }

  on(evento, fn) { (this.oyentes[evento] ||= []).push(fn); }
  emitir(evento, dato) { (this.oyentes[evento] || []).forEach((fn) => fn(dato)); }

  get enClaude() { return this.modo === 'claude'; }
  get nombreNube() { return this.enClaude ? 'Claude' : this.dev ? 'la copia de prueba' : 'GitHub'; }
  get llave() { return this.dev ? 'dev' : this.enClaude ? '' : leer(this.K.llave, ''); }
  get conectado() { return this.enClaude || !!this.llave; }
  get pendiente() { return this.enClaude ? this.nube.hayPendientes() : !!leer(this.K.pendiente, false); }

  /** Arranque. En Claude: carga el plan del artefacto y escucha la base de datos. */
  async iniciar() {
    if (!this.enClaude) {
      if (this.conectado) await this.sincronizar();
      return;
    }
    usar('sample').then((s) => { this.sample = typeof s === 'function' ? s : null; this.sampleListo = true; this.emitir('capacidades'); });
    const plan = this.cargarPlan();
    await this.nube.iniciar();
    await plan;
  }

  /** Plan publicado junto a la página (modo Claude). */
  async cargarPlan() {
    try {
      const r = await fetch('plan.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error(`respuesta ${r.status}`);
      const plan = await r.json();
      if (!plan || !Array.isArray(plan.areas)) throw new Error('el archivo no es un plan');
      if (JSON.stringify(plan) !== JSON.stringify(this.plan)) {
        this.plan = plan;
        guardar(this.K.plan, plan);
        this.emitir('plan', plan);
      }
    } catch (e) {
      if (!this.plan) this.ponerSync('error', `No pude cargar tu plan (${e.message}). Revisa tu conexión y vuelve a intentar.`);
    }
  }

  cliente() {
    const api = this.dev ? `${location.origin}/__gh` : 'https://api.github.com';
    return new ClienteGitHub({ api, duenio: REPO.duenio, repo: REPO.repo, rama: REPO.rama, llave: this.dev ? '' : this.llave });
  }

  /** Prueba la llave antes de guardarla. */
  async probar(llave) {
    const c = new ClienteGitHub({ duenio: REPO.duenio, repo: REPO.repo, rama: REPO.rama, llave });
    const archivos = await c.listar();
    if (!archivos.some((f) => f.name === 'plan.json')) throw new ErrorGitHub('El repositorio no tiene plan.json.', { tipo: 'noexiste' });
    return true;
  }

  conectar(llave) {
    guardar(this.K.llave, llave.trim());
    this.ponerSync('pendiente');
  }

  desconectar() {
    for (const k of Object.values(this.K)) if (k !== this.K.dispositivo) quitar(k);
    this.plan = null;
    this.estado = estadoVacio();
    this.ponerSync('sin-llave');
  }

  ponerSync(estado, mensaje = '') {
    if (this.estadoSync.estado === estado && this.estadoSync.mensaje === mensaje) return;
    this.estadoSync = { ...this.estadoSync, estado, mensaje };
    this.emitir('sync', this.estadoSync);
  }

  marcarGuardado() {
    const ahora = new Date().toISOString();
    guardar(this.K.ultima, ahora);
    this.estadoSync = { ...this.estadoSync, ultima: ahora };
  }

  /* ---- cambios locales ---- */

  /* Cada cambio crea un objeto items nuevo: el motor usa esa identidad para
     reutilizar cálculos mientras nada cambie. */
  cambiar(clave, valor) {
    this.cambiarVarios([[clave, valor]]);
  }

  cambiarVarios(pares) {
    const t = Date.now();
    const items = { ...this.estado.items };
    for (const [clave, valor] of pares) {
      if (valor === null) items[clave] = { del: true, t, d: this.dispositivo };
      else {
        const { t: _t, d: _d, ...limpio } = valor;
        items[clave] = { ...limpio, t, d: this.dispositivo };
      }
    }
    this.estado = { ...this.estado, items };
    this.trasCambio();
  }

  borrar(clave) {
    this.cambiarVarios([[clave, null]]);
  }

  /** Valor vigente de una clave (sin borrados). */
  valor(clave) {
    const it = this.estado.items[clave];
    return it && !it.del ? it : undefined;
  }

  trasCambio() {
    this.versionLocal++;
    guardar(this.K.estado, this.estado);
    this.emitir('estado', this.estado);
    if (this.enClaude) { this.nube.revisar(); return; }
    guardar(this.K.pendiente, true);
    if (this.estadoSync.estado !== 'sin-llave') this.ponerSync('pendiente');
    this.programar(2500);
  }

  /** Registros que llegaron de la nube (modo Claude): gana el más reciente. */
  aplicarRemoto(items) {
    let nuevos = null;
    for (const [k, v] of Object.entries(items)) {
      const actual = (nuevos || this.estado.items)[k];
      if (actual && !gana(v, actual)) continue;
      if (actual && JSON.stringify(actual) === JSON.stringify(v)) continue;
      nuevos ||= { ...this.estado.items };
      nuevos[k] = v;
    }
    if (!nuevos) return;
    this.estado = { ...this.estado, items: nuevos };
    guardar(this.K.estado, this.estado);
    this.emitir('estado', this.estado);
  }

  importarEstado(otro) {
    this.estado = fusionar(this.estado, otro);
    this.trasCambio();
  }

  programar(ms = 2500) {
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.sincronizar(), ms);
  }

  /* ---- sincronización ---- */

  async sincronizar() {
    if (this.enClaude) {
      if (!this.plan) await this.cargarPlan();
      return this.nube.subir();
    }
    if (!this.conectado) { this.ponerSync('sin-llave'); return; }
    if (this.enCurso) { this.repetir = true; return this.enCurso; }
    this.enCurso = this._sincronizar().finally(() => {
      this.enCurso = null;
      if (this.repetir) { this.repetir = false; this.programar(500); }
    });
    return this.enCurso;
  }

  async _sincronizar() {
    const K = this.K;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { this.ponerSync('sin-conexion', 'Sin internet: tus cambios quedan guardados en este dispositivo.'); return; }
    this.ponerSync('sincronizando');
    const c = this.cliente();
    try {
      for (let intento = 0; intento < 4; intento++) {
        const archivos = await c.listar();
        const sha = Object.fromEntries(archivos.map((f) => [f.name, f.sha]));

        if (sha['plan.json'] && (sha['plan.json'] !== leer(K.planSha) || !this.plan)) {
          const p = await c.leer('plan.json');
          if (p) {
            this.plan = JSON.parse(p.texto);
            guardar(K.plan, this.plan);
            guardar(K.planSha, p.sha);
            this.emitir('plan', this.plan);
          }
        }

        const version = this.versionLocal;
        let remotoSha = sha['estado.json'] || null;
        let remotoHuella = null;
        if (remotoSha && remotoSha !== leer(K.estadoSha)) {
          const r = await c.leer('estado.json');
          if (r) {
            const remoto = JSON.parse(r.texto);
            remotoSha = r.sha;
            remotoHuella = huella(remoto);
            const unido = fusionar(this.estado, remoto);
            if (huella(unido) !== huella(this.estado)) {
              this.estado = unido;
              guardar(K.estado, this.estado);
              this.emitir('estado', this.estado);
            }
            guardar(K.estadoSha, remotoSha);
          }
        }
        const necesitaSubir = !remotoSha || this.pendiente || (remotoHuella !== null && remotoHuella !== huella(this.estado));
        if (!necesitaSubir) break;
        try {
          const nuevo = await c.escribir('estado.json', serializar(this.estado), remotoSha, `Avance desde ${this.dispositivo} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`);
          guardar(K.estadoSha, nuevo);
          if (this.versionLocal === version) guardar(K.pendiente, false);
          else this.repetir = true;
          break;
        } catch (e) {
          if (e.tipo === 'conflicto' && intento < 3) { quitar(K.estadoSha); continue; }
          throw e;
        }
      }
      this.marcarGuardado();
      this.ponerSync(this.pendiente ? 'pendiente' : 'ok');
    } catch (e) {
      const msg = e instanceof ErrorGitHub ? e.message : `Error inesperado: ${e.message}`;
      this.ponerSync(e.tipo === 'red' ? 'sin-conexion' : 'error', msg);
      if (e.tipo !== 'llave' && e.tipo !== 'permiso') this.programar(30000);
    }
  }

  respaldo() {
    return JSON.stringify({ exportado: new Date().toISOString(), estado: this.estado }, null, 1);
  }
}
