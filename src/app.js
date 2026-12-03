/* Rumbo: arranque, rutas y acciones. */
import { Almacen, nuevoId } from './almacen.js';
import { html, render, icono, aviso, abrirHoja, cerrarHoja, hayHoja, datosFormulario, copiarTexto, descargarArchivo, confirmar, hojaTexto } from './ui.js';
import { hoyISO, sumarDias, formatoLargo, formatoCorto } from './fechas.js';
import { valor, nivelUnidad, config, rutaIngles, construirDia } from './motor.js';
import { generarICS, generarCSV } from './ics.js';
import { textoParaClaude, extraerJSON, validarPropuesta } from './exportar.js';
import { ofrecerArchivo, enlaceArtefacto, codigoError } from './claude.js';
import { mensajesCoach, separarRespuesta, formatearCoach } from './coach.js';
import { hojaTarea, hojaRegistro, hojaResultado, hojaCierre, hojaPropuesta } from './hojas.js';
import { vistaDia } from './vistas/hoy.js';
import { vistaMes } from './vistas/mes.js';
import { vistaAreas } from './vistas/areas.js';
import { vistaIngles } from './vistas/ingles.js';
import { vistaPrograma } from './vistas/programa.js';
import { vistaFinanzas } from './vistas/finanzas.js';
import { vistaVida } from './vistas/vida.js';
import { vistaNutrir } from './vistas/nutrir.js';
import { vistaAjustes, vistaConectar, textoSync } from './vistas/ajustes.js';
import { urlSegura, fijarAreas, AREAS } from './vistas/comunes.js';
import { fijarNombres } from './graficos.js';

const VERSION = '1.1.0';
const almacen = new Almacen();
const ui = { semanaMes: null, filtroBitacora: 'todas', editarCheckin: false, propuesta: null, coach: { mensajes: [], pensando: false, error: '', control: null } };
const abiertos = new Set();
let ctx = null;
let ultimaVista = '';

/* ---------- contexto y rutas ---------- */

function contexto() {
  return { plan: almacen.plan, estado: almacen.estado, hoy: hoyISO(), almacen, ui, tareas: new Map(), consejos: new Map(), version: VERSION };
}

/* Rutas con nombre simple (#hoy, #dia-2026-12-05, #nutrir-revision): es lo único
   que pasa entre la dirección del artefacto de Claude y la página. También
   acepta la forma antigua (#/dia/2026-12-05). */
const VISTAS = ['hoy', 'dia', 'mes', 'areas', 'ingles', 'programa', 'finanzas', 'vida', 'nutrir', 'ajustes'];

function ruta() {
  let h = location.hash.replace(/^#\/?/, '');
  try { h = decodeURIComponent(h); } catch { /* se queda como vino */ }
  if (h.includes('/')) {
    const [vista = 'hoy', param = ''] = h.split('/');
    return { vista: vista || 'hoy', param };
  }
  const m = h.match(/^([a-z]+)(?:-(.+))?$/);
  if (m && VISTAS.includes(m[1])) return { vista: m[1], param: m[2] || '' };
  return { vista: 'hoy', param: '' };
}

/** Normaliza un destino (#/nutrir/revision → #nutrir-revision). */
const destino = (ir) => '#' + String(ir || '').replace(/^#\/?/, '').replace('/', '-');

const TITULOS = { hoy: 'Hoy', dia: 'Día', mes: 'Mes', areas: 'Áreas', nutrir: 'Nutrir', ajustes: 'Ajustes' };
const nombreMes = () => almacen.plan?.textos?.mesNav || 'Mes';
const tituloDe = (vista) => (vista === 'mes' ? nombreMes() : TITULOS[vista] || AREAS[vista] || 'Hoy');

/* ---------- armazón ---------- */

function armazon() {
  const enlaces = [
    ['hoy', 'Hoy', 'hoy'], ['mes', nombreMes(), 'mes'],
    ['ingles', AREAS.ingles, 'ingles'], ['programa', AREAS.programa, 'programa'], ['finanzas', AREAS.finanzas, 'finanzas'], ['vida', AREAS.vida, 'vida'],
    ['nutrir', 'Nutrir', 'nutrir'], ['ajustes', 'Ajustes', 'ajustes'],
  ];
  const inferior = [['hoy', 'Hoy', 'hoy'], ['mes', 'Mes', 'mes'], ['areas', 'Áreas', 'areas'], ['nutrir', 'Nutrir', 'nutrir'], ['ajustes', 'Ajustes', 'ajustes']];
  return html`
    <a class="saltar" href="#hoy" data-accion="saltar">Ir al contenido</a>
    <aside class="lateral">
      <a class="marca" href="#hoy"><img src="iconos/icono.svg" alt="" width="30" height="30"><span>Rumbo</span></a>
      <nav aria-label="Secciones">
        ${enlaces.slice(0, 2).map(([r, n, i]) => html`<a href="#${r}" data-nav="${r}">${icono(i)}<span data-nombre="${r}">${n}</span></a>`)}
        <p class="nav-grupo">Áreas</p>
        ${enlaces.slice(2, 6).map(([r, n, i]) => html`<a href="#${r}" data-nav="${r}"><span class="punto punto-${r}" aria-hidden="true"></span><span data-nombre="${r}">${n}</span></a>`)}
        <p class="nav-grupo">Plan</p>
        ${enlaces.slice(6).map(([r, n, i]) => html`<a href="#${r}" data-nav="${r}">${icono(i)}<span>${n}</span></a>`)}
      </nav>
      <button class="sync" data-accion="sincronizar" data-sync></button>
    </aside>
    <div class="principal">
      <header class="barra-movil">
        <a class="marca" href="#hoy"><img src="iconos/icono.svg" alt="" width="26" height="26"><span>Rumbo</span></a>
        <button class="sync" data-accion="sincronizar" data-sync></button>
      </header>
      <main id="vista" tabindex="-1"></main>
    </div>
    <nav class="inferior" aria-label="Secciones">
      ${inferior.map(([r, n, i]) => html`<a href="#${r}" data-nav="${r}">${icono(i)}<span>${n}</span></a>`)}
    </nav>
    <button class="fab" data-accion="registro" aria-label="Registrar algo que hiciste" data-tip="Registrar algo que hiciste">${icono('mas')}</button>`;
}

function actualizarSync() {
  const s = almacen.estadoSync;
  const ico = s.estado === 'ok' ? 'nubeOk' : s.estado === 'error' || s.estado === 'sin-conexion' ? 'nubeNo' : s.estado === 'sincronizando' ? 'girar' : 'nube';
  for (const b of document.querySelectorAll('[data-sync]')) {
    b.className = `sync sync-${s.estado}`;
    b.innerHTML = '';
    const texto = textoSync(s.estado, almacen);
    render(b, html`${icono(ico, s.estado === 'sincronizando' || s.estado === 'conectando' ? 'girando' : '')}<span>${texto}</span>`);
    b.title = s.mensaje || texto;
    b.setAttribute('aria-label', `${texto}. Guardar ahora`);
  }
}

/* ---------- pintar ---------- */

let pendientePintar = false;
function programarPintado() {
  if (pendientePintar) return;
  pendientePintar = true;
  requestAnimationFrame(() => { pendientePintar = false; pintar(); });
}

function pintar() {
  const main = document.getElementById('vista');
  if (!main) return;
  const r = ruta();
  ctx = contexto();
  if (ctx.plan) {
    fijarAreas(ctx.plan);
    fijarNombres(ctx.plan);
    for (const s of document.querySelectorAll('[data-nombre]')) {
      const n = s.dataset.nombre === 'mes' ? nombreMes() : AREAS[s.dataset.nombre];
      if (n && s.textContent !== n) s.textContent = n;
    }
  }
  const sinSesion = !almacen.conectado || !almacen.plan;
  document.body.classList.toggle('sin-sesion', sinSesion);
  let plantilla;
  try {
    if (!almacen.conectado) plantilla = vistaConectar(ctx);
    else if (!almacen.plan) plantilla = vistaCargando();
    else {
      switch (r.vista) {
        case 'dia': plantilla = vistaDia(ctx, /^\d{4}-\d{2}-\d{2}$/.test(r.param) ? r.param : ctx.hoy); break;
        case 'mes': plantilla = vistaMes(ctx); break;
        case 'areas': plantilla = vistaAreas(ctx); break;
        case 'ingles': plantilla = vistaIngles(ctx); break;
        case 'programa': plantilla = vistaPrograma(ctx); break;
        case 'finanzas': plantilla = vistaFinanzas(ctx); break;
        case 'vida': plantilla = vistaVida(ctx); break;
        case 'nutrir': plantilla = vistaNutrir(ctx); break;
        case 'ajustes': plantilla = vistaAjustes(ctx); break;
        default: plantilla = vistaDia(ctx, ctx.hoy);
      }
    }
  } catch (e) {
    console.error(e);
    plantilla = html`<div class="vacio"><p>Algo falló al mostrar esta pantalla: ${e.message}</p><p><a class="btn" href="#hoy">Volver a Hoy</a></p></div>`;
  }
  render(main, plantilla);
  for (const d of main.querySelectorAll('details[data-id]')) if (abiertos.has(d.dataset.id)) d.open = true;
  const activa = r.vista === 'dia' ? (r.param === ctx.hoy || !r.param ? 'hoy' : 'mes') : r.vista;
  const grupoAreas = ['ingles', 'programa', 'finanzas', 'vida'].includes(activa);
  for (const a of document.querySelectorAll('[data-nav]')) {
    const n = a.dataset.nav;
    const on = n === activa || (n === 'areas' && (grupoAreas || activa === 'areas'));
    a.classList.toggle('activo', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = sinSesion ? 'Rumbo' : `${tituloDe(r.vista)} · Rumbo`;
  actualizarSync();
}

function vistaCargando() {
  const s = almacen.estadoSync;
  if (s.estado === 'error' || s.estado === 'sin-conexion') {
    return html`
      <div class="conectar">
        <div class="conectar-marca"><img src="iconos/icono.svg" alt="" width="56" height="56"><h1>No pude cargar tu plan</h1><p>${s.mensaje || 'Revisa tu conexión.'}</p></div>
        <div class="botones centrado">
          <button class="btn" data-accion="sincronizar">Reintentar</button>
          ${almacen.enClaude ? '' : html`<button class="btn btn-sec" data-accion="desconectar">Usar otra llave</button>`}
        </div>
      </div>`;
  }
  return html`<div class="cargando" role="status"><span class="girador" aria-hidden="true"></span><p>Cargando tu plan${almacen.enClaude ? '' : ' desde GitHub'}…</p></div>`;
}

function alCambiarRuta() {
  cerrarHoja();
  const r = ruta();
  const cambioVista = r.vista + r.param !== ultimaVista;
  ultimaVista = r.vista + r.param;
  pintar();
  if (cambioVista) window.scrollTo(0, 0);
  if (r.vista === 'nutrir' && r.param) {
    const el = document.getElementById(r.param);
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  }
  if (r.vista === 'ingles' && r.param === 'resultado' && almacen.plan) {
    try { history.replaceState(null, '', '#ingles'); } catch { /* algunos marcos no lo permiten */ }
    ultimaVista = 'ingles';
    acciones.resultado();
  }
}

/* ---------- utilidades de acciones ---------- */

const hoy = () => hoyISO();
const sin = (o) => { if (!o) return {}; const { t, d, ...r } = o; return r; };
const alternar = (clave, valorSi) => (almacen.valor(clave)?.v ? almacen.borrar(clave) : almacen.cambiar(clave, valorSi));

function marcarTarea(t, f) {
  const rec = { v: true, m: t.min || 0, f };
  if (t.area && t.area !== 'sistema') rec.a = t.area;
  if (t.id === 'social') rec.s = 'social';
  if (t.ref !== undefined && String(t.clave).startsWith('chk:')) rec.ref = t.ref;
  const pares = [];
  if (t.tipo === 'unidad' && t.unidad) {
    const prev = nivelUnidad(almacen.estado, t.unidad.id);
    rec.prev = prev;
    if (prev < 2) pares.push(['uni:' + t.unidad.id, { n: 2 }]);
  }
  pares.unshift([t.clave, rec]);
  almacen.cambiarVarios(pares);
  if (t.tipo === 'unidad') aviso(`Unidad ${t.unidad.id} marcada como practicada. La próxima sesión sigue con la siguiente.`, 'ok');
}

function desmarcarTarea(t) {
  const reg = almacen.valor(t.clave);
  const pares = [[t.clave, null]];
  if (t.tipo === 'unidad' && reg && reg.prev !== undefined && reg.ref) {
    if (nivelUnidad(almacen.estado, reg.ref) === Math.max(reg.prev, 2)) pares.push(['uni:' + reg.ref, reg.prev ? { n: reg.prev } : null]);
  }
  almacen.cambiarVarios(pares);
}

function celebrar(fecha) {
  if (fecha !== hoy()) return;
  const dia = construirDia(almacen.plan, almacen.estado, fecha, hoy());
  if (dia.prioridades.length && dia.prioridades.every((t) => t.hecho)) aviso('Lo esencial de hoy está listo. Todo lo demás es extra.', 'ok', 4000);
}

/* ---------- acciones (clic) ---------- */

const acciones = {
  'cerrar-hoja': () => cerrarHoja(),

  marcar(el) {
    const { clave, fecha } = el.dataset;
    const t = ctx?.tareas.get(`${fecha}|${clave}`);
    if (!t) return;
    if (t.derivada) { cerrarHoja(); location.hash = destino(t.ir); return; }
    if (t.hecho) desmarcarTarea(t);
    else { marcarTarea(t, el.dataset.hoy ? hoy() : fecha); celebrar(fecha); }
    if (hayHoja()) cerrarHoja();
  },

  tarea(el) {
    const { clave, fecha } = el.dataset;
    const t = ctx?.tareas.get(`${fecha}|${clave}`);
    if (!t) return;
    abrirHoja(t.texto.length > 60 ? 'Detalle' : t.texto, hojaTarea(t, hoy()));
  },

  item(el) {
    const { clave, area, min } = el.dataset;
    alternar(clave, { v: true, a: area, m: Number(min) || 0, f: hoy() });
  },

  deseo(el) {
    alternar(el.dataset.clave, { v: true, a: 'vida', m: 0, f: hoy() });
  },

  alternar(el) {
    alternar(el.dataset.clave, { v: true, f: hoy() });
  },

  ocultar(el) {
    almacen.cambiar(el.dataset.clave, { v: true });
  },

  fijar(el) {
    const clave = `pin:${el.dataset.fecha}:${el.dataset.id}`;
    alternar(clave, { v: true });
    cerrarHoja();
  },

  mover(el) {
    const { clave, a } = el.dataset;
    almacen.cambiar('mov:' + clave, { a });
    cerrarHoja();
    aviso(a === hoy() ? 'Pasó a hoy.' : `Movida al ${formatoLargo(a)}.`, 'ok');
  },

  descartar(el) {
    almacen.cambiar('dsc:' + el.dataset.clave, { v: true });
    cerrarHoja();
    aviso('Descartada. Sin culpa.', 'info');
  },

  'no-aplica'(el) {
    almacen.cambiar(el.dataset.clave, { v: true, na: true, f: hoy() });
    cerrarHoja();
  },

  'modo-minimo'(el) {
    const f = el.dataset.fecha;
    const activo = !!almacen.valor('min:' + f)?.v;
    if (activo) almacen.borrar('min:' + f);
    else almacen.cambiar('min:' + f, { v: true });
    aviso(activo ? 'Modo mínimo desactivado.' : 'Modo mínimo: solo lo esencial para no cortar el hilo.', 'info');
  },

  checkin(el) {
    const clave = 'cin:' + hoy();
    const actual = sin(almacen.valor(clave));
    const nuevo = { ...actual, [el.dataset.campo]: Number(el.dataset.valor) };
    if (['energia', 'sueno', 'animo'].every((k) => nuevo[k] !== undefined)) ui.editarCheckin = false;
    almacen.cambiar(clave, nuevo);
  },

  'editar-checkin'() {
    ui.editarCheckin = true;
    pintar();
  },

  consejo(el) {
    const c = ctx?.consejos.get(el.dataset.id);
    if (!c?.accion?.hacer) return;
    if (c.accion.hacer === 'modo-minimo') {
      almacen.cambiar('min:' + c.accion.fecha, { v: true });
      aviso('Modo mínimo activado para hoy.', 'ok');
    } else if (c.accion.hacer === 'meta') {
      almacen.cambiar('ctx:meta.' + c.accion.area, { v: c.accion.valor });
      aviso('Meta actualizada.', 'ok');
    }
  },

  registro(el) {
    abrirHoja('Registrar algo que hiciste', hojaRegistro(el?.dataset?.fecha || hoy(), almacen.plan));
  },

  resultado() {
    abrirHoja('Registrar resultado de inglés', hojaResultado(hoy()));
  },

  cierre(el) {
    const f = el.dataset.fecha;
    abrirHoja(`Cierre · ${formatoCorto(f)}`, hojaCierre(f, almacen.valor('cie:' + f)));
  },

  async borrar(el) {
    const clave = el.dataset.clave;
    if (el.dataset.confirmar && !(await confirmar(el.dataset.confirmar, { si: 'Borrar', peligro: true }))) return;
    almacen.borrar(clave);
  },

  saltar() {
    document.getElementById('vista')?.focus();
  },

  async 'copiar-texto'(el) {
    const ta = el.closest('.hoja')?.querySelector('textarea');
    if (!ta) return;
    ta.focus();
    ta.select();
    try {
      await copiarTexto(ta.value);
      aviso('Copiado.', 'ok');
    } catch {
      aviso('Texto seleccionado: cópialo con Ctrl+C (o mantén pulsado en el celular).', 'info', 4000);
    }
  },

  nivel(el) {
    const n = Number(el.dataset.n);
    almacen.cambiar('uni:' + el.dataset.id, { n });
  },

  ajuste(el) {
    almacen.cambiar(el.dataset.clave, { v: el.dataset.valor });
  },

  'semana-grafico'(el) {
    ui.semanaMes = el.dataset.lunes;
    pintar();
  },

  'filtro-bitacora'(el) {
    ui.filtroBitacora = el.dataset.valor;
    pintar();
  },

  'quitar-clases'() {
    const c = config(almacen.plan, almacen.estado).clases || {};
    almacen.cambiar('ctx:clases', { v: { ...c, activo: false } });
    aviso('Listo: tu inglés vuelve a organizarse sin clases.', 'info');
  },

  async 'exportar-claude'() {
    const texto = textoParaClaude(almacen.plan, almacen.estado, hoy());
    try {
      await copiarTexto(texto);
      aviso('Resumen copiado. Pégalo en Claude.', 'ok');
    } catch {
      abrirHoja('Resumen para Claude', hojaTexto(texto, 'Copia este texto y pégalo en Claude.'), { ancho: true });
    }
  },

  async 'descargar-claude'() {
    await guardarArchivo(`rumbo-para-claude-${hoy()}.md`, textoParaClaude(almacen.plan, almacen.estado, hoy()), 'text/markdown', 'Resumen para Claude');
  },

  /* ---- coach de Claude (dentro de Claude) ---- */

  'coach-sugerencia'(el) {
    const area = document.querySelector('form[data-form="coach"] textarea[name="texto"]');
    if (!area) return;
    area.value = el.dataset.texto || '';
    area.focus();
  },

  'coach-nueva'() {
    ui.coach.control?.abort();
    ui.coach = { mensajes: [], pensando: false, error: '', control: null };
    pintar();
  },

  'coach-detener'() {
    ui.coach.control?.abort();
  },

  'coach-revisar'(el) {
    const m = ui.coach.mensajes[Number(el.dataset.i)];
    if (!m?.propuesta) return;
    ui.propuesta = m.propuesta;
    abrirHoja('Cambios que propone Claude', hojaPropuesta(m.propuesta, almacen.plan, config(almacen.plan, almacen.estado).metas), { ancho: true });
  },

  'aplicar-claude'() {
    const p = ui.propuesta;
    if (!p) return;
    const pares = [];
    const ahora = Date.now();
    p.tareas.forEach((t, i) => pares.push(['ent:' + nuevoId() + i, { tipo: 'tarea', area: t.area, texto: t.texto, det: t.det, fecha: t.fecha, min: t.min, prio: t.prio, autor: 'claude', creado: ahora + i }]));
    for (const [k, v] of Object.entries(p.metas)) pares.push(['ctx:meta.' + k, { v }]);
    p.notas.forEach((n, i) => pares.push(['ent:' + nuevoId() + 'n' + i, { tipo: 'nota', area: 'vida', texto: n, autor: 'claude', creado: ahora + 100 + i }]));
    almacen.cambiarVarios(pares);
    for (const m of ui.coach.mensajes) if (m.propuesta === p) m.aplicada = true;
    ui.propuesta = null;
    cerrarHoja();
    aviso(`Aplicado: ${p.tareas.length} tareas, ${Object.keys(p.metas).length} metas y ${p.notas.length} notas.`, 'ok', 4500);
  },

  async sincronizar() {
    if (!almacen.conectado) return;
    await almacen.sincronizar();
    const s = almacen.estadoSync;
    if (s.estado === 'ok') aviso(`Todo guardado en ${almacen.nombreNube}.`, 'ok', 1800);
    else if (s.mensaje) aviso(s.mensaje, 'error', 4500);
    if (!almacen.plan || ruta().vista === 'ajustes') pintar();
  },

  async desconectar() {
    if (almacen.enClaude) return;
    const msg = almacen.pendiente
      ? 'Hay cambios que aún no llegan a GitHub y se perderán en este dispositivo. ¿Desconectar igual?'
      : '¿Desconectar este dispositivo? Tu avance sigue en GitHub; para volver necesitarás tu llave o tu enlace personal.';
    if (!(await confirmar(msg, { si: 'Desconectar', peligro: true }))) return;
    almacen.desconectar();
    location.hash = '#hoy';
    pintar();
  },

  async 'copiar-enlace'() {
    const llave = almacen.llave;
    if (!llave || almacen.dev) return;
    const enlace = `${location.origin}${location.pathname}#llave=${encodeURIComponent(llave)}`;
    await copiarTexto(enlace);
    aviso('Enlace copiado. Ábrelo solo en tus dispositivos.', 'ok', 4000);
  },

  async 'descargar-ics'() {
    if (almacen.enClaude) {
      const { texto, eventos } = generarCSV(almacen.plan, almacen.estado, hoy(), enlaceArtefacto());
      const r = await guardarArchivo('rumbo-calendario.csv', texto, 'text/csv', 'Calendario (CSV)');
      if (r === 'guardado') aviso(`Calendario con ${eventos} eventos listo para importar.`, 'ok');
      return;
    }
    const base = `${location.origin}${location.pathname}`;
    const { texto, eventos } = generarICS(almacen.plan, almacen.estado, hoy(), base);
    descargarArchivo('rumbo.ics', texto, 'text/calendar');
    aviso(`Calendario con ${eventos} eventos descargado.`, 'ok');
  },

  async 'copiar-ics'() {
    const { texto } = generarICS(almacen.plan, almacen.estado, hoy(), enlaceArtefacto());
    try {
      await copiarTexto(texto);
      aviso('Calendario (.ics) copiado.', 'ok');
    } catch {
      abrirHoja('Calendario (.ics)', hojaTexto(texto, 'Copia este texto y guárdalo en un archivo llamado rumbo.ics.'), { ancho: true });
    }
  },

  tema(el) {
    const v = el.dataset.valor;
    try {
      if (v === 'auto') localStorage.removeItem('rumbo.tema');
      else localStorage.setItem('rumbo.tema', v);
    } catch { /* sin almacenamiento: vale solo por esta visita */ }
    temaElegido = v === 'auto' ? '' : v;
    aplicarTema();
    pintar();
  },

  async 'descargar-respaldo'() {
    const r = await guardarArchivo(`rumbo-respaldo-${hoy()}.json`, almacen.respaldo(), 'application/json', 'Respaldo');
    if (r === 'guardado' && almacen.enClaude) aviso('Respaldo descargado.', 'ok');
  },
};

/** Descarga un archivo; dentro de Claude, con su permiso de descargas (o lo muestra para copiar). */
async function guardarArchivo(nombre, contenido, tipo, titulo) {
  if (!almacen.enClaude) { descargarArchivo(nombre, contenido, tipo); return 'guardado'; }
  const r = await ofrecerArchivo(nombre, contenido);
  if (r === 'cancelado') aviso('Descarga cancelada.', 'info');
  else if (r === 'ocupado') aviso('Ya hay una descarga esperando tu respuesta.', 'info');
  else if (r === 'no-disponible') abrirHoja(titulo || nombre, hojaTexto(contenido, `Aquí no se puede descargar. Copia el texto y guárdalo como «${nombre}».`), { ancho: true });
  return r;
}

/* ---------- coach de Claude ---------- */

async function preguntarCoach(texto) {
  const sample = almacen.sample;
  const c = ui.coach;
  if (!sample || c.pensando) return;
  c.error = '';
  c.mensajes.push({ rol: 'tu', texto });
  const respuesta = { rol: 'claude', texto: '', escribiendo: true };
  c.mensajes.push(respuesta);
  c.pensando = true;
  c.control = new AbortController();
  pintar();
  const nodo = () => document.querySelector('[data-coach-vivo]');
  try {
    const entrada = mensajesCoach(almacen.plan, almacen.estado, hoy(), c.mensajes.slice(0, -1));
    const r = await sample(entrada, {
      modelTier: 'default',
      cache: false,
      signal: c.control.signal,
      onText: ({ text }) => {
        respuesta.texto = text || '';
        const n = nodo();
        if (n) n.innerHTML = formatearCoach(separarRespuesta(respuesta.texto).visible) || '<p>Pensando…</p>';
      },
    });
    respuesta.texto = r?.text || respuesta.texto;
    if (r?.truncated) respuesta.cortada = true;
  } catch (e) {
    const codigo = codigoError(e);
    if (e?.name === 'AbortError' || codigo === 'aborted') respuesta.cortada = true;
    else if (codigo === 'not_granted') { almacen.sample = null; c.error = 'Rumbo no tiene permiso para hablar con Claude en esta vista. Usa «Copiar resumen» y pégalo en un chat.'; }
    else if (codigo === 'rate_limited') c.error = 'Claude está ocupado ahora. Intenta de nuevo en un momento.';
    else c.error = e?.message || 'No pude hablar con Claude.';
    if (e?.text && !respuesta.texto) respuesta.texto = e.text;
  } finally {
    respuesta.escribiendo = false;
    const { propuesta } = separarRespuesta(respuesta.texto);
    if (propuesta) {
      try { respuesta.propuesta = validarPropuesta(propuesta, almacen.plan, hoy()); } catch { /* sin cambios aplicables */ }
      if (respuesta.propuesta && !respuesta.propuesta.tareas.length && !Object.keys(respuesta.propuesta.metas).length && !respuesta.propuesta.notas.length) respuesta.propuesta = null;
    }
    if (!respuesta.texto) c.mensajes.splice(c.mensajes.indexOf(respuesta), 1);
    c.pensando = false;
    c.control = null;
    pintar();
  }
}

/* ---------- formularios ---------- */

function errorForm(form, texto) {
  let p = form.querySelector('.error-form');
  if (!p) { p = document.createElement('p'); p.className = 'error-form texto-alerta'; p.setAttribute('role', 'alert'); form.querySelector('button[type=submit]')?.before(p); }
  p.textContent = texto;
}

const esFecha = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const num = (v) => (v === null || v === '' || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

const formularios = {
  async conectar(d, form) {
    const llave = (d.llave || '').trim();
    if (!llave) return errorForm(form, 'Pega tu llave.');
    if (/\s/.test(llave)) return errorForm(form, 'La llave no debe tener espacios.');
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Probando la llave…';
    try {
      await almacen.probar(llave);
      almacen.conectar(llave);
      pintar();
      await almacen.sincronizar();
      location.hash = '#hoy';
      pintar();
      aviso('Conectado. Tu avance se guarda en GitHub.', 'ok');
    } catch (e) {
      btn.disabled = false;
      btn.textContent = 'Conectar';
      errorForm(form, e.message || 'No se pudo conectar.');
    }
  },

  entrada(d, form) {
    const tipo = d.tipo || 'nota';
    const texto = (d.texto || '').trim();
    if (!texto) return errorForm(form, 'Escribe qué quieres agregar.');
    const e = { tipo, texto, creado: Date.now() };
    if (tipo !== 'viaje') e.area = d.area || 'vida';
    if (['tarea', 'decision', 'info', 'nota'].includes(tipo) && d.det) e.det = d.det;
    if (tipo === 'tarea') {
      e.min = Math.max(0, Math.min(600, num(d.min) || 0));
      e.prio = Number(d.prio) || 2;
      if (!d.sinFecha) { if (!esFecha(d.fecha)) return errorForm(form, 'Elige una fecha o marca «Sin fecha».'); e.fecha = d.fecha; }
    }
    if (tipo === 'evento' || tipo === 'logro') { if (!esFecha(d.fecha)) return errorForm(form, 'Elige la fecha.'); e.fecha = d.fecha; }
    if (tipo === 'viaje') {
      if (!esFecha(d.desde)) return errorForm(form, 'Elige desde cuándo.');
      const hasta = esFecha(d.hasta) ? d.hasta : d.desde;
      if (hasta < d.desde) return errorForm(form, '«Hasta» no puede ser antes de «Desde».');
      e.desde = d.desde;
      e.hasta = hasta;
    }
    if (tipo === 'recurso' || tipo === 'info') {
      if (d.url) { const u = urlSegura(d.url); if (!u) return errorForm(form, 'El enlace debe empezar con https://'); e.url = u; }
      else if (tipo === 'recurso') return errorForm(form, 'Pega el enlace del recurso.');
    }
    almacen.cambiar('ent:' + nuevoId(), e);
    const msg = {
      tarea: e.fecha ? `Tarea agregada al ${formatoLargo(e.fecha)}.` : 'Tarea agregada a tus pendientes sin fecha.',
      viaje: `Viaje registrado: del ${formatoCorto(e.desde)} al ${formatoCorto(e.hasta)} será modo viaje.`,
      evento: `Evento agregado al ${formatoLargo(e.fecha || hoy())}.`,
      logro: 'Logro guardado. Aparece en tu balance.',
    }[tipo] || 'Guardado en tu bitácora.';
    aviso(msg, 'ok', 3800);
  },

  revision(d) {
    const sem = d.semana;
    almacen.cambiar('rev:' + sem, { bien: d.bien, mal: d.mal, cambio: d.cambio, foco: d.foco });
    const cfg = config(almacen.plan, almacen.estado);
    const pares = [];
    for (const a of almacen.plan.areas) {
      const v = num(d['meta_' + a.id]);
      if (v === null) continue;
      const nuevo = a.unidad === 'act' ? Math.round(v) : Math.round(v * 60);
      if (nuevo !== cfg.metas[a.id]) pares.push(['ctx:meta.' + a.id, { v: nuevo }]);
    }
    if (pares.length) almacen.cambiarVarios(pares);
    aviso(pares.length ? 'Revisión guardada y metas ajustadas.' : 'Revisión guardada.', 'ok');
  },

  clases(d, form) {
    const dias = (d.dias || []).map(Number).filter((w) => w >= 1 && w <= 7);
    if (d.activo && !dias.length) return errorForm(form, 'Elige al menos un día de clase.');
    const v = { activo: !!d.activo, instituto: d.instituto, dias, hora: d.hora, minutos: num(d.minutos) || 120, desde: esFecha(d.desde) ? d.desde : hoy(), hasta: esFecha(d.hasta) ? d.hasta : '' };
    const pares = [['ctx:clases', { v }]];
    if (v.activo && !almacen.valor('ick:instituto')?.v) pares.push(['ick:instituto', { v: true, a: 'ingles', m: 30, f: hoy() }]);
    almacen.cambiarVarios(pares);
    aviso(v.activo ? 'Clases guardadas: ya aparecen en tus días.' : 'Guardado.', 'ok');
  },

  metas(d) {
    const pares = [];
    for (const a of almacen.plan.areas) {
      const v = num(d['meta_' + a.id]);
      if (v === null) continue;
      pares.push(['ctx:meta.' + a.id, { v: a.unidad === 'act' ? Math.round(v) : Math.round(v * 60) }]);
    }
    almacen.cambiarVarios(pares);
    aviso('Metas guardadas.', 'ok');
  },

  'semana-tipo'(d) {
    const pares = [];
    for (const k of ['diasFinanzas', 'diasCorrer', 'diasFuerza', 'diasSocial']) pares.push(['ctx:' + k, { v: (d[k] || []).map(Number) }]);
    const s = num(d.suenoMeta);
    if (s !== null) pares.push(['ctx:suenoMeta', { v: s }]);
    almacen.cambiarVarios(pares);
    aviso('Semana tipo guardada. Los próximos días ya se recalcularon.', 'ok');
  },

  presupuesto(d) {
    const v = {};
    for (const [k, x] of Object.entries(d)) v[k] = num(x);
    almacen.cambiar('ctx:presupuesto', { v });
    aviso('Presupuesto guardado.', 'ok');
  },

  operacion(d, form) {
    const ticker = String(d.ticker || '').toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    const cantidad = num(d.cantidad);
    const precio = num(d.precio);
    if (!ticker) return errorForm(form, 'Escribe el código (nemónico) del valor.');
    if (!cantidad || cantidad <= 0) return errorForm(form, 'La cantidad debe ser mayor que cero.');
    if (precio === null || precio < 0) return errorForm(form, 'Escribe el precio.');
    almacen.cambiar('pf:' + nuevoId(), { fecha: esFecha(d.fecha) ? d.fecha : hoy(), tipo: d.tipo === 'venta' ? 'venta' : 'compra', ticker, cantidad, precio, comision: num(d.comision) || 0, nota: d.nota, creado: Date.now() });
    aviso('Operación simulada registrada.', 'ok');
  },

  precio(d) {
    const p = num(d.precio);
    if (p === null || p < 0) return;
    almacen.cambiar('pfp:' + d.ticker, { precio: p, fecha: hoy() });
  },

  deseo(d) {
    if (!d.texto) return;
    almacen.cambiar('ent:' + nuevoId(), { tipo: 'deseo', area: 'vida', texto: d.texto, creado: Date.now() });
  },

  registro(d, form) {
    if (!esFecha(d.fecha)) return errorForm(form, 'Elige la fecha.');
    almacen.cambiar('log:' + nuevoId(), { fecha: d.fecha, area: d.area || 'vida', clase: d.clase || 'otro', min: Math.max(0, Math.min(600, num(d.min) || 0)), km: num(d.km), nota: d.nota });
    cerrarHoja();
    aviso('Registrado. Cuenta para tu semana.', 'ok');
  },

  resultado(d, form) {
    if (!esFecha(d.fecha)) return errorForm(form, 'Elige la fecha.');
    const total = String(d.total || '').replace(',', '.').trim();
    if (!total && !d.nivel) return errorForm(form, 'Escribe el puntaje o el nivel.');
    if (total && !Number.isFinite(Number(total))) return errorForm(form, 'El puntaje debe ser un número (ej. 115 o 6.5).');
    const antes = rutaIngles(almacen.plan, almacen.estado).id;
    const tipo = d.examen === 'colocacion' ? 'clasificacion' : d.tipo;
    const r = { fecha: d.fecha, examen: d.examen, tipo, total, nivel: (d.nivel || '').toUpperCase(), nota: d.nota };
    for (const k of ['L', 'R', 'W', 'S']) if (d[k]) r[k] = d[k];
    almacen.cambiar('res:' + nuevoId(), r);
    cerrarHoja();
    const despues = rutaIngles(almacen.plan, almacen.estado);
    const nombre = almacen.plan.ingles.rutas[despues.id]?.nombre;
    aviso(antes !== despues.id ? `Tu ruta de inglés ahora es ${despues.id}: ${nombre}. Los bloques cambian desde hoy.` : `Resultado guardado. Sigues en la ruta ${despues.id}: ${nombre}.`, 'ok', 5000);
  },

  cierre(d) {
    const f = d.fecha;
    const pares = [['cie:' + f, { bien: d.bien, estorbo: d.estorbo, manana: d.manana }]];
    if (d.crearTarea && d.manana) pares.push(['ent:' + nuevoId(), { tipo: 'tarea', area: 'vida', texto: d.manana, fecha: sumarDias(f, 1), prio: 1, min: 0, creado: Date.now() }]);
    almacen.cambiarVarios(pares);
    cerrarHoja();
    aviso('Día cerrado. Descansa.', 'ok');
  },

  coach(d, form) {
    const texto = (d.texto || '').trim();
    if (!texto) return errorForm(form, 'Escribe qué quieres contarle o preguntarle.');
    if (!almacen.sample) return errorForm(form, 'El coach no está disponible aquí. Usa «Copiar resumen» y pégalo en un chat con Claude.');
    if (ui.coach.pensando) return;
    form.reset();
    return preguntarCoach(texto);
  },

  'importar-claude'(d, form) {
    try {
      const o = extraerJSON(d.texto || '');
      const p = validarPropuesta(o, almacen.plan, hoy());
      ui.propuesta = p;
      abrirHoja('Cambios propuestos por Claude', hojaPropuesta(p, almacen.plan, config(almacen.plan, almacen.estado).metas), { ancho: true });
    } catch (e) {
      errorForm(form, e.message);
    }
  },

  mover(d) {
    if (!esFecha(d.a)) return;
    almacen.cambiar('mov:' + d.clave, { a: d.a });
    cerrarHoja();
    aviso(`Movida al ${formatoLargo(d.a)}.`, 'ok');
  },
};

const cambios = {
  // Al cambiar el área del registro, propone el tipo de actividad más probable.
  'area-registro'(sel) {
    const form = sel.form;
    const marcado = form?.querySelector('input[name="clase"]:checked')?.value;
    const sugerido = sel.value === 'vida' ? (marcado === 'estudio' || marcado === 'clase' ? 'caminar' : null) : (['caminar', 'correr', 'fuerza', 'descanso'].includes(marcado) ? 'estudio' : null);
    const radio = sugerido && form.querySelector(`input[name="clase"][value="${sugerido}"]`);
    if (radio) radio.checked = true;
  },
  async 'importar-respaldo'(el) {
    const f = el.files?.[0];
    if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      const est = o.estado || o;
      if (!est || typeof est.items !== 'object') throw new Error('El archivo no es un respaldo de Rumbo.');
      almacen.importarEstado(est);
      aviso(`Respaldo combinado: ${Object.keys(est.items).length} registros.`, 'ok');
    } catch (e) {
      aviso(e.message || 'No se pudo leer el archivo.', 'error');
    }
    el.value = '';
  },
};

/* ---------- tema ---------- */

let temaElegido = (() => { try { return localStorage.getItem('rumbo.tema') || ''; } catch { return ''; } })();

/** Tema elegido en Ajustes; si es «Automático», sigue al visor de Claude (data-theme) o al sistema. */
function aplicarTema() {
  const raiz = document.documentElement;
  const visor = raiz.dataset.theme === 'dark' ? 'oscuro' : raiz.dataset.theme === 'light' ? 'claro' : '';
  const t = temaElegido === 'claro' || temaElegido === 'oscuro' ? temaElegido : visor;
  if (t) raiz.dataset.tema = t;
  else delete raiz.dataset.tema;
}

/* ---------- ayudas flotantes ---------- */

function iniciarAyudas() {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let actual = null;
  const mostrar = (el) => {
    actual = el;
    tip.textContent = el.dataset.tip;
    tip.classList.add('visible');
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - t.width / 2;
    x = Math.max(8, Math.min(window.innerWidth - t.width - 8, x));
    let y = r.top - t.height - 8;
    if (y < 8) y = r.bottom + 8;
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  };
  const ocultar = () => { actual = null; tip.classList.remove('visible'); };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest('[data-tip]');
    if (el) mostrar(el);
  });
  document.addEventListener('pointerout', (e) => { if (e.pointerType === 'mouse' && e.target.closest('[data-tip]')) ocultar(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('[data-tip]'); if (el && el.matches(':focus-visible')) mostrar(el); });
  document.addEventListener('focusout', ocultar);
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest('[data-tip]');
    if (el && !el.closest('a, [data-accion]') && el !== actual) mostrar(el);
    else ocultar();
  });
  window.addEventListener('scroll', ocultar, { passive: true });
}

/* ---------- arranque ---------- */

function leerEnlaceMagico() {
  if (almacen.enClaude) return;
  const m = location.hash.match(/[#&]llave=([^&]+)/);
  if (!m) return;
  const llave = decodeURIComponent(m[1]).trim();
  history.replaceState(null, '', `${location.pathname}${location.search}#hoy`);
  if (llave) almacen.conectar(llave);
}

function iniciar() {
  aplicarTema();
  new MutationObserver(aplicarTema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  document.body.classList.toggle('en-claude', almacen.enClaude);
  leerEnlaceMagico();
  render(document.getElementById('app'), armazon());

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-accion]');
    if (!el || el.disabled) return;
    const fn = acciones[el.dataset.accion];
    if (!fn) return;
    e.preventDefault();
    Promise.resolve(fn(el, e)).catch((err) => { console.error(err); aviso(err.message || 'Algo falló.', 'error'); });
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const fn = formularios[form.dataset.form];
    if (fn) Promise.resolve(fn(datosFormulario(form), form)).catch((err) => { console.error(err); errorForm(form, err.message || 'Algo falló.'); });
  });
  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-cambio]');
    if (el && cambios[el.dataset.cambio]) cambios[el.dataset.cambio](el);
  });
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.tagName === 'DETAILS' && d.dataset.id) { if (d.open) abiertos.add(d.dataset.id); else abiertos.delete(d.dataset.id); }
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && hayHoja()) cerrarHoja(); });
  window.addEventListener('hashchange', () => { if (/llave=/.test(location.hash)) { leerEnlaceMagico(); almacen.sincronizar(); } alCambiarRuta(); });

  almacen.on('estado', programarPintado);
  almacen.on('plan', programarPintado);
  almacen.on('capacidades', () => { if (ruta().vista === 'nutrir') programarPintado(); });
  almacen.on('sync', () => { actualizarSync(); if (!almacen.plan) programarPintado(); });

  // Dentro de Claude los cambios llegan en vivo: aquí solo se guarda lo pendiente.
  document.addEventListener('visibilitychange', () => {
    if (!almacen.conectado) return;
    if (document.visibilityState === 'visible') { if (!almacen.enClaude) almacen.sincronizar(); programarPintado(); }
    else if (almacen.pendiente) almacen.sincronizar();
  });
  window.addEventListener('online', () => almacen.sincronizar());
  if (!almacen.enClaude) setInterval(() => { if (almacen.conectado && document.visibilityState === 'visible') almacen.sincronizar(); }, 60000);
  // Cambio de día con la página abierta: vuelve a pintar «Hoy».
  let dia = hoy();
  setInterval(() => { if (hoy() !== dia) { dia = hoy(); programarPintado(); } }, 60000);

  iniciarAyudas();
  ultimaVista = ruta().vista + ruta().param;
  alCambiarRuta();
  almacen.iniciar();

  if (!almacen.enClaude && 'serviceWorker' in navigator && location.protocol === 'https:' && !almacen.dev) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

iniciar();
