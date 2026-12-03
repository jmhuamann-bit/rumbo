/* Motor de Rumbo: arma cada día a partir del plan (plan.json) y de lo que vas
   registrando (estado.json). No toca el DOM: se puede probar con Node.

   Claves del estado (todas con t = marca de tiempo; del = borrado):
     chk:<fecha>:<id>   tarea del día hecha            {v, a, m, f, ref?, prev?}
     chk:ent:<id>       tarea de la bitácora hecha     {v, a, m, f}
     <lista>:<id>       ítem de una lista (har:, inv:…) {v, a, m, f}
     uni:<id>           dominio de una unidad (0–4)    {n}
     ent:<id>           entrada de la bitácora         {tipo, area, texto, fecha, desde, hasta, min, prio}
     res:<id>           resultado de examen            {fecha, examen, tipo, total, L, R, W, S, nivel}
     log:<id>           registro rápido                {fecha, area, clase, min, km, con, nota}
     cin:<fecha>        check-in                       {energia, sueno, animo}
     cie:<fecha>        cierre del día                 {bien, estorbo, manana}
     rev:<semana>       revisión semanal               {nota, bien, mal, cambio, foco}
     ctx:<clave>        contexto / ajustes             {v}
     min:<fecha>        modo mínimo                    {v}
     mov:<clave>        tarea movida                   {a: nuevaFecha}
     dsc:<clave>        tarea descartada               {v}
     pin:<fecha>:<id>   prioridad fijada               {v}
*/
import { sumarDias, diaSemana, diferenciaDias, lunesDe, semanaISO, rango } from './fechas.js';

export const ORDEN_AREAS = ['ingles', 'programa', 'finanzas', 'vida'];

const DEF = {
  diasFinanzas: [1, 3, 5],
  diaAdmin: 4,
  diasCorrer: [2, 4, 6],
  diasFuerza: [1, 4],
  diasSocial: [5, 6],
  suenoMeta: 7.5,
  nivelRunning: 'cero',
  clases: null,
};

const MODOS_ESTUDIO = new Set(['estudio', 'sabado']);
const MODOS_MOVIMIENTO = new Set(['estudio', 'sabado', 'feriado']);

/* ---------- memoria de cálculos ----------
   El almacén crea un objeto items nuevo en cada cambio; mientras plan e items
   sean los mismos objetos, los resultados se reutilizan. */
const CACHE = new WeakMap();

function memo(plan, estado, clave, fn) {
  const items = estado?.items;
  if (!plan || typeof plan !== 'object' || !items) return fn();
  let porPlan = CACHE.get(plan);
  if (!porPlan) { porPlan = new WeakMap(); CACHE.set(plan, porPlan); }
  let m = porPlan.get(items);
  if (!m) { m = new Map(); porPlan.set(items, m); }
  if (!m.has(clave)) m.set(clave, fn());
  return m.get(clave);
}

const CACHE_LISTAS = new WeakMap();

/* ---------- lectura del estado ---------- */

export function valor(estado, clave) {
  const it = estado?.items?.[clave];
  return it && !it.del ? it : undefined;
}

export function hecho(estado, clave) {
  return !!valor(estado, clave)?.v;
}

export function config(plan, estado) {
  return memo(plan, estado, 'cfg', () => calcularConfig(plan, estado));
}

function calcularConfig(plan, estado) {
  const cfg = { ...DEF, ...(plan.config || {}) };
  for (const k of Object.keys(cfg)) {
    const it = valor(estado, 'ctx:' + k);
    if (it && it.v !== undefined) cfg[k] = it.v;
  }
  cfg.metas = {};
  for (const a of plan.areas) {
    const it = valor(estado, 'ctx:meta.' + a.id);
    let meta = a.meta;
    if (a.id === 'ingles' && plan.metaInglesSinClases && !(cfg.clases && cfg.clases.activo)) meta = plan.metaInglesSinClases;
    cfg.metas[a.id] = it && typeof it.v === 'number' ? it.v : meta;
  }
  return cfg;
}

function listar(estado, prefijo) {
  const items = estado?.items || {};
  let m = CACHE_LISTAS.get(items);
  if (!m) { m = new Map(); CACHE_LISTAS.set(items, m); }
  let out = m.get(prefijo);
  if (!out) {
    out = [];
    for (const [k, v] of Object.entries(items)) {
      if (k.startsWith(prefijo) && !v.del) out.push({ id: k.slice(prefijo.length), clave: k, ...v });
    }
    m.set(prefijo, out);
  }
  return out.slice();
}

export function entradas(estado) {
  return listar(estado, 'ent:').sort((a, b) => (b.creado || b.t) - (a.creado || a.t));
}

export function viajes(estado) {
  return entradas(estado).filter((e) => e.tipo === 'viaje' && e.desde);
}

export function resultados(estado) {
  return listar(estado, 'res:').sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.t - b.t));
}

export function registros(estado) {
  return listar(estado, 'log:').sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}

export function nivelUnidad(estado, id) {
  return valor(estado, 'uni:' + id)?.n || 0;
}

/* ---------- inglés: ruta según el último diagnóstico ---------- */

const CEFR = { A1: 1, A2: 2, B1: 3, 'B1+': 3.5, B2: 4, 'B2+': 4.5, C1: 5, C2: 6 };

export function cumpleMinimo(r, minimos) {
  const m = minimos || { det: 125, ielts: 7, toefl: 5, toeflLegado: 100, pte: 70 };
  const t = Number(r.total);
  if (!Number.isFinite(t)) return false;
  if (r.examen === 'det') return t >= m.det;
  if (r.examen === 'ielts') return t >= m.ielts;
  if (r.examen === 'pte') return t >= m.pte;
  if (r.examen === 'toefl') return t > 6 ? t >= m.toeflLegado : t >= m.toefl;
  return false;
}

export function rutaIngles(plan, estado) {
  const ing = plan.ingles || {};
  const res = resultados(estado);
  const oficialOk = res.filter((r) => r.tipo === 'oficial' && cumpleMinimo(r, ing.minimos)).pop();
  if (oficialOk) return { id: 'OK', motivo: `Ya tienes ${nombreExamen(oficialOk.examen)} oficial con ${oficialOk.total}.`, ultimo: oficialOk };
  const util = res.filter((r) => r.examen !== 'otro');
  const ultimo = util[util.length - 1];
  if (!ultimo) return { id: 'D', motivo: 'Aún no registras un diagnóstico.', ultimo: null };
  const u = ing.umbrales || { det: [130, 110], ielts: [7, 6], toefl: [5, 4], pte: [70, 59] };
  let id = 'C';
  if (ultimo.examen === 'colocacion') {
    const n = CEFR[String(ultimo.nivel || ultimo.total || '').toUpperCase().trim()] || 0;
    id = n >= 5 ? 'A' : n >= 4 ? 'B' : 'C';
  } else {
    let t = Number(ultimo.total);
    let [a, b] = u[ultimo.examen] || [Infinity, Infinity];
    if (ultimo.examen === 'toefl' && t > 6) { a = 100; b = 80; }
    id = t >= a ? 'A' : t >= b ? 'B' : 'C';
  }
  const tipo = ultimo.tipo === 'oficial' ? 'oficial' : ultimo.examen === 'colocacion' ? 'de clasificación' : 'de práctica';
  return { id, motivo: `Según tu ${nombreExamen(ultimo.examen)} ${tipo} del ${ultimo.fecha}: ${ultimo.total || ultimo.nivel}.`, ultimo };
}

export function nombreExamen(e) {
  return { det: 'Duolingo English Test', ielts: 'IELTS Academic', toefl: 'TOEFL iBT', pte: 'PTE Academic', colocacion: 'examen de clasificación', otro: 'examen' }[e] || e;
}

/* ---------- tipo de día ---------- */

export function infoDia(plan, estado, iso) {
  return memo(plan, estado, 'info:' + iso, () => calcularInfoDia(plan, estado, iso));
}

function calcularInfoDia(plan, estado, iso) {
  const autor = plan.dias?.[iso] || {};
  const esp = plan.especiales?.[iso];
  const viaje = viajes(estado).find((v) => iso >= v.desde && iso <= (v.hasta || v.desde));
  const w = diaSemana(iso);
  let modo = w === 7 ? 'domingo' : w === 6 ? 'sabado' : 'estudio';
  let etiqueta = w === 7 ? 'Descanso' : w === 6 ? 'Sábado' : 'Día de estudio';
  if (esp) { modo = esp.modo || modo; etiqueta = esp.etiqueta || etiqueta; }
  if (autor.modo) modo = autor.modo;
  if (autor.etiqueta) etiqueta = autor.etiqueta;
  if (viaje) { modo = 'viaje'; etiqueta = `Viaje · ${viaje.texto || 'fuera de casa'}`; }
  const minimoManual = valor(estado, 'min:' + iso);
  const modoMinimo = modo === 'viaje' || modo === 'fiesta' ? true : !!minimoManual?.v;
  return { modo, etiqueta, autor, especial: esp, viaje, modoMinimo, w };
}

function hayClase(cfg, iso, w, modo) {
  const c = cfg.clases;
  if (!c || !c.activo || !MODOS_ESTUDIO.has(modo)) return false;
  if (!Array.isArray(c.dias) || !c.dias.includes(w)) return false;
  if (c.desde && iso < c.desde) return false;
  if (c.hasta && iso > c.hasta) return false;
  return true;
}

/** ¿Ese día genera la actividad indicada? (sirve para proyectar colas) */
/** Ajustes que el plan define para una semana o fase (p. ej. una semana ligera):
    { diasFinanzas: [1], bloqueMax: 60, pausaListas: true } */
function ajusteSemana(plan, iso) {
  const s = (plan.semanas || []).find((x) => iso >= x.desde && iso <= x.hasta) || (plan.fases || []).find((x) => iso >= x.desde && iso <= x.hasta);
  return s?.ajuste || null;
}

function generaEn(plan, estado, cfg, iso, que) {
  const info = infoDia(plan, estado, iso);
  const sin = info.autor.sinMotor || [];
  if (info.modoMinimo) return false;
  const w = info.w;
  const aj = ajusteSemana(plan, iso);
  switch (que) {
    case 'finanzas': return MODOS_ESTUDIO.has(info.modo) && (aj?.diasFinanzas || cfg.diasFinanzas).includes(w) && !sin.includes('finanzas');
    case 'correr': return MODOS_MOVIMIENTO.has(info.modo) && cfg.diasCorrer.includes(w) && !sin.includes('vida');
    default: {
      const lista = (plan.listas || []).find((l) => l.id === que);
      if (!lista || (aj?.pausaListas && !lista.siempre)) return false;
      return MODOS_ESTUDIO.has(info.modo) && (lista.dias || []).includes(w) && !sin.includes(lista.area);
    }
  }
}

function contarDias(plan, estado, cfg, desdeExcl, hastaExcl, que) {
  let n = 0;
  for (let d = sumarDias(desdeExcl, 1); d < hastaExcl; d = sumarDias(d, 1)) if (generaEn(plan, estado, cfg, d, que)) n++;
  return n;
}

/* ---------- constructores de tareas ---------- */

function nuevaTarea(base) {
  return { prio: 3, min: 0, origen: 'motor', minimo: false, opcional: false, ...base };
}

function textoClase(c) {
  const hora = c.hora ? ` · ${c.hora}` : '';
  return `Clase de inglés${c.instituto ? ' · ' + c.instituto : ''}${hora}`;
}

function tareasIngles(plan, estado, cfg, iso, hoy, info, ruta) {
  const ing = plan.ingles;
  const out = [];
  const r = ing.rutas[ruta.id] || ing.rutas.D;
  const { modo, w } = info;
  if (info.modoMinimo) {
    out.push(nuevaTarea({ id: 'ing-min', area: 'ingles', texto: ing.minimo.texto, det: ing.minimo.det, min: ing.minimo.min, prio: 2, minimo: true }));
    return out;
  }
  if (modo === 'feriado' || modo === 'fiesta') {
    const d = ing.feriado;
    out.push(nuevaTarea({ id: 'ing-libre', area: 'ingles', texto: d.texto, det: d.det, min: d.min, prio: 3, opcional: modo === 'fiesta' }));
    return out;
  }
  if (!MODOS_ESTUDIO.has(modo)) return out;
  const clase = hayClase(cfg, iso, w, modo);
  if (clase) {
    out.push(nuevaTarea({ id: 'ing-clase', area: 'ingles', texto: textoClase(cfg.clases), det: 'Llega 10 minutos antes, siéntate adelante y habla en inglés con al menos un compañero antes y después de la clase.', min: Number(cfg.clases.minutos) || 120, prio: 1 }));
  }
  const habilidad = ing.rotacion[String(w)];
  if (habilidad) {
    const banco = habilidad === 'examen' ? (ing.examen[ruta.id] || ing.examen.D) : ing.banco[habilidad];
    const semana = Math.max(0, Math.floor(diferenciaDias(plan.inicio, iso) / 7));
    const item = banco[semana % banco.length];
    const tope = ajusteSemana(plan, iso)?.bloqueMax || Infinity;
    const min = Math.min(tope, clase ? r.bloqueConClase : (habilidad === 'divertido' ? 60 : r.bloqueMin));
    const nombre = ing.habilidades[habilidad] || habilidad;
    out.push(nuevaTarea({ id: 'ing-bloque', area: 'ingles', texto: `${nombre}: ${item.texto}`, det: item.det, url: item.url, min, prio: 1, habilidad }));
  }
  if (w <= 6) {
    out.push(nuevaTarea({ id: 'ing-habla', area: 'ingles', texto: ing.diario.texto, det: ing.diario.det, min: ing.diario.min, prio: 2, minimo: true }));
  }
  return out;
}

function tareaFinanzas(plan, estado, cfg, iso, hoy, info) {
  const clave = `chk:${iso}:fin`;
  const reg = valor(estado, clave);
  const unidades = plan.finanzas.unidades;
  let u = null;
  if (reg?.ref) u = unidades.find((x) => x.id === reg.ref);
  if (!u) {
    const pend = unidades.filter((x) => nivelUnidad(estado, x.id) < 2);
    let idx = 0;
    if (iso > hoy) {
      const hoyCuenta = generaEn(plan, estado, cfg, hoy, 'finanzas') && !hecho(estado, `chk:${hoy}:fin`) ? 1 : 0;
      idx = contarDias(plan, estado, cfg, hoy, iso, 'finanzas') + hoyCuenta;
    }
    u = pend[idx];
  }
  if (!u) {
    return nuevaTarea({ id: 'fin', clave, area: 'finanzas', texto: 'Finanzas: repaso libre o prepara material para enseñar (ya completaste el temario)', min: 60, prio: 2 });
  }
  return nuevaTarea({
    id: 'fin', clave, ref: u.id, area: 'finanzas', tipo: 'unidad',
    texto: `Finanzas ${u.id} · ${u.titulo}`, det: u.resumen, min: u.min, prio: 1, unidad: u, pasado: iso < hoy && !reg,
  });
}

function tareaCorrer(plan, estado, cfg, iso, hoy) {
  const clave = `chk:${iso}:correr`;
  const reg = valor(estado, clave);
  const sesiones = plan.vida.running[cfg.nivelRunning] || plan.vida.running.cero;
  let idx;
  if (reg?.ref !== undefined) idx = reg.ref;
  else {
    const hechas = listar(estado, 'chk:').filter((x) => x.id.endsWith(':correr') && x.v).length;
    idx = hechas;
    if (iso > hoy) {
      const hoyCuenta = generaEn(plan, estado, cfg, hoy, 'correr') && !hecho(estado, `chk:${hoy}:correr`) ? 1 : 0;
      idx += contarDias(plan, estado, cfg, hoy, iso, 'correr') + hoyCuenta;
    }
  }
  const s = sesiones[idx];
  if (!s) {
    const m = plan.vida.mantenimiento;
    return nuevaTarea({ id: 'correr', clave, ref: idx, area: 'vida', texto: m.texto, det: m.det, min: m.min, prio: 2, pasado: iso < hoy && !reg });
  }
  return nuevaTarea({ id: 'correr', clave, ref: idx, area: 'vida', texto: `Correr · sesión ${idx + 1} de ${sesiones.length}: ${s.texto}`, det: s.det, min: s.min, prio: 2, pasado: iso < hoy && !reg });
}

function tareasVida(plan, estado, cfg, iso, hoy, info) {
  const v = plan.vida;
  const out = [];
  const { modo, w } = info;
  const sin = info.autor.sinMotor || [];
  if (sin.includes('vida')) return out;
  if (info.modoMinimo) {
    out.push(nuevaTarea({ id: 'vida-min', area: 'vida', texto: modo === 'fiesta' ? v.fiesta.texto : v.minimo.texto, det: modo === 'fiesta' ? v.fiesta.det : v.minimo.det, min: modo === 'fiesta' ? 0 : v.minimo.min, prio: 2, minimo: true }));
    return out;
  }
  if (modo === 'domingo') {
    out.push(nuevaTarea({ id: 'descanso', area: 'vida', texto: v.domingo.texto, det: v.domingo.det, min: 0, prio: 1 }));
    out.push(nuevaTarea({ id: 'caminar', area: 'vida', texto: v.caminataSuave.texto, det: v.caminataSuave.det, min: v.caminataSuave.min, prio: 3, opcional: true }));
    return out;
  }
  if (!MODOS_MOVIMIENTO.has(modo)) return out;
  if (cfg.diasCorrer.includes(w)) out.push(tareaCorrer(plan, estado, cfg, iso, hoy));
  else out.push(nuevaTarea({ id: 'caminar', area: 'vida', texto: v.caminata.texto, det: v.caminata.det, min: v.caminata.min, prio: 2 }));
  if (cfg.diasFuerza.includes(w) && modo === 'estudio') out.push(nuevaTarea({ id: 'fuerza', area: 'vida', texto: v.fuerza.texto, det: v.fuerza.det, min: v.fuerza.min, prio: 3 }));
  if (modo === 'feriado') out.push(nuevaTarea({ id: 'social', area: 'vida', texto: v.feriado.texto, det: v.feriado.det, min: 0, prio: 2 }));
  else if (cfg.diasSocial.includes(w)) {
    const s = w === 6 ? v.socialSabado : v.socialViernes;
    out.push(nuevaTarea({ id: 'social', area: 'vida', texto: s.texto, det: s.det, min: 0, prio: 2 }));
  }
  return out;
}

/** Ítems de una lista (trámites, inversión, reinicio…) que tocan ese día. */
const porVence = (a, b) => ((a.vence || '9999') < (b.vence || '9999') ? -1 : (a.vence || '9999') > (b.vence || '9999') ? 1 : 0);

/** Ítems disponibles de una lista en un día, en el orden en que se proponen. */
function colaLista(lista, pend, iso) {
  if (lista.secuencial) {
    const cola = [];
    for (const it of pend) { if (it.desde && it.desde > iso) break; cola.push(it); }
    return cola;
  }
  return pend.filter((it) => !it.desde || it.desde <= iso).sort(porVence);
}

/** Proyección: qué ítems de la lista tocan cada día desde hoy, suponiendo que lo
    anterior se cumple (incluidas las tareas del plan que apuntan a la lista). */
function asignacionLista(plan, estado, cfg, hoy, lista, ruta) {
  return memo(plan, estado, `asig:${lista.id}:${hoy}:${ruta.id}`, () => {
    const pref = lista.clave + ':';
    const elegibles = (lista.items || []).filter((it) => !it.rutas || it.rutas.includes(ruta.id));
    const ids = new Set(elegibles.map((it) => it.id));
    const usados = new Set(elegibles.filter((it) => hecho(estado, pref + it.id)).map((it) => it.id));
    const hechasHoy = elegibles.filter((it) => valor(estado, pref + it.id)?.v && valor(estado, pref + it.id).f === hoy).length;
    const asig = new Map();
    const tope = sumarDias(hoy, 400);
    for (let d = hoy; d <= tope && usados.size < ids.size; d = sumarDias(d, 1)) {
      for (const t of plan.dias?.[d]?.tareas || []) {
        const id = t.ref?.startsWith(pref) ? t.ref.slice(pref.length) : null;
        if (id && ids.has(id)) usados.add(id);
      }
      if (!generaEn(plan, estado, cfg, d, lista.id)) continue;
      const cupo = d === hoy ? Math.max(0, (lista.porDia || 1) - hechasHoy) : lista.porDia || 1;
      const elegidos = colaLista(lista, elegibles.filter((it) => !usados.has(it.id)), d).slice(0, cupo);
      for (const it of elegidos) usados.add(it.id);
      if (elegidos.length) asig.set(d, elegidos);
    }
    return asig;
  });
}

function tareasLista(plan, estado, cfg, iso, hoy, info, lista, ruta, excluir) {
  const out = [];
  const pref = lista.clave + ':';
  const elegibles = (lista.items || []).filter((it) => !it.rutas || it.rutas.includes(ruta.id));
  const mk = (it, extra = {}) => {
    const reg = valor(estado, pref + it.id);
    return nuevaTarea({
      id: `${lista.clave}-${it.id}`, clave: pref + it.id, area: lista.area, texto: it.texto, det: it.det, url: it.url,
      min: it.min || 15, prio: it.prio || 2, vence: it.vence, lista: lista.id, hecha: !!reg?.v, ...extra,
    });
  };
  if (iso < hoy) {
    for (const it of elegibles) {
      const reg = valor(estado, pref + it.id);
      if (reg?.v && reg.f === iso && !excluir.has(pref + it.id)) out.push(mk(it));
    }
    return out;
  }
  const pend = elegibles.filter((it) => !hecho(estado, pref + it.id) && !excluir.has(pref + it.id));
  const hechasHoy = elegibles.filter((it) => valor(estado, pref + it.id)?.v && valor(estado, pref + it.id).f === iso && !excluir.has(pref + it.id));
  if (iso === hoy) for (const it of hechasHoy) out.push(mk(it));
  if (info.modoMinimo) {
    // En días futuros se asume que lo ya proyectado antes se hizo.
    const antes = new Set();
    if (iso > hoy) for (const [d, its] of asignacionLista(plan, estado, cfg, hoy, lista, ruta)) if (d < iso) for (const it of its) antes.add(it.id);
    for (const it of pend) {
      if (!it.vence || (it.desde && it.desde > iso) || antes.has(it.id)) continue;
      const d = diferenciaDias(iso, it.vence);
      if (d > 2 || (d < 0 && iso > hoy)) continue;
      if (info.modo === 'fiesta' && !it.alerta) continue; // en una fiesta solo entra lo crítico
      out.push(mk(it, { prio: 1, minimo: true, urgente: true, atrasada: d < 0 }));
    }
    return out;
  }
  if (generaEn(plan, estado, cfg, iso, lista.id)) {
    const elegidos = iso === hoy
      ? colaLista(lista, pend, iso).slice(0, Math.max(0, (lista.porDia || 1) - hechasHoy.length))
      : (asignacionLista(plan, estado, cfg, hoy, lista, ruta).get(iso) || []).filter((it) => !excluir.has(pref + it.id));
    for (const it of elegidos) out.push(mk(it));
  }
  // Lo que vence pronto aparece solo en el día de hoy (en días futuros se asume que lo
  // programado antes se cumplirá; así la proyección no se llena de alertas).
  if (!lista.secuencial && iso === hoy) {
    const margen = info.modo === 'domingo' ? 1 : 2;
    for (const it of pend) {
      if (out.some((t) => t.clave === pref + it.id)) continue;
      if (it.desde && it.desde > iso) continue;
      if (it.vence && diferenciaDias(iso, it.vence) <= margen) {
        out.push(mk(it, { prio: 1, urgente: true, atrasada: it.vence < iso }));
      }
    }
  }
  return out;
}

function tareasAutor(plan, estado, iso, hoy, info) {
  const out = [];
  for (const t of info.autor.tareas || []) {
    const clave = t.ref || `chk:${iso}:${t.id}`;
    if (t.ref) {
      const reg = valor(estado, t.ref);
      if (reg?.v && reg.f && reg.f !== iso) continue; // ya se hizo otro día
    }
    if (valor(estado, 'dsc:' + clave)?.v) continue;
    const mov = valor(estado, 'mov:' + clave);
    if (mov?.a && mov.a !== iso) continue;
    out.push(nuevaTarea({ ...t, clave, origen: 'plan', id: 'p-' + t.id }));
  }
  return out;
}

function tareasBitacora(estado, iso) {
  const out = [];
  for (const e of entradas(estado)) {
    if (e.tipo !== 'tarea' || !e.fecha) continue;
    const clave = 'chk:ent:' + e.id;
    const mov = valor(estado, 'mov:' + clave);
    const fecha = mov?.a || e.fecha;
    if (fecha !== iso) continue;
    if (valor(estado, 'dsc:' + clave)?.v) continue;
    out.push(nuevaTarea({ id: 'e-' + e.id, clave, area: e.area || 'vida', texto: e.texto, det: e.det, min: Number(e.min) || 0, prio: Number(e.prio) || 2, origen: 'bitacora', minimo: Number(e.prio) === 1 }));
  }
  return out;
}

/** Tareas del plan o de la bitácora movidas a este día desde otra fecha. */
function tareasMovidas(plan, estado, iso) {
  const out = [];
  for (const m of listar(estado, 'mov:')) {
    if (m.a !== iso) continue;
    const clave = m.id;
    if (valor(estado, 'dsc:' + clave)?.v) continue;
    if (clave.startsWith('chk:ent:')) continue; // las de bitácora ya se resuelven por fecha
    let t = null;
    let origen = null;
    for (const [fecha, d] of Object.entries(plan.dias || {})) {
      const enc = (d.tareas || []).find((x) => (x.ref || `chk:${fecha}:${x.id}`) === clave);
      if (enc) { t = enc; origen = fecha; break; }
    }
    if (t && origen !== iso) out.push(nuevaTarea({ ...t, clave, origen: 'plan', id: 'p-' + t.id, movida: origen }));
  }
  return out;
}

function tareaRevision(estado, iso) {
  const sem = semanaISO(iso);
  const rev = valor(estado, 'rev:' + sem);
  return nuevaTarea({ id: 'revision', area: 'sistema', texto: 'Revisión semanal (15 min): qué funcionó, qué no y qué cambias', det: 'Abre Nutrir → Revisión semanal. Con eso Rumbo ajusta tus metas de la próxima semana.', min: 15, prio: 1, derivada: true, hecha: !!rev, ir: '#nutrir-revision' });
}

/* ---------- día completo ---------- */

export function construirDia(plan, estado, iso, hoy) {
  return memo(plan, estado, `dia:${iso}:${hoy}`, () => calcularDia(plan, estado, iso, hoy));
}

function calcularDia(plan, estado, iso, hoy) {
  const cfg = config(plan, estado);
  const info = infoDia(plan, estado, iso);
  const ruta = rutaIngles(plan, estado);
  const sin = new Set(info.autor.sinMotor || []);
  let tareas = [];

  const autor = tareasAutor(plan, estado, iso, hoy, info);
  const movidas = tareasMovidas(plan, estado, iso);
  const refs = new Set([...autor, ...movidas].filter((t) => t.ref).map((t) => t.ref));
  tareas.push(...autor, ...movidas, ...tareasBitacora(estado, iso));

  if (!sin.has('ingles')) tareas.push(...tareasIngles(plan, estado, cfg, iso, hoy, info, ruta));
  if (generaEn(plan, estado, cfg, iso, 'finanzas')) {
    tareas.push(tareaFinanzas(plan, estado, cfg, iso, hoy, info));
  }
  for (const lista of plan.listas || []) {
    if (sin.has(lista.area) && !lista.siempre) continue;
    tareas.push(...tareasLista(plan, estado, cfg, iso, hoy, info, lista, ruta, refs));
  }
  tareas.push(...tareasVida(plan, estado, cfg, iso, hoy, info));
  if (info.w === 7) tareas.push(tareaRevision(estado, iso));

  // Completar estado de cada tarea
  tareas = tareas.map((t) => {
    const clave = t.clave || `chk:${iso}:${t.id}`;
    const reg = valor(estado, clave);
    const listo = t.derivada ? !!t.hecha : !!reg?.v;
    const fijada = !!valor(estado, `pin:${iso}:${t.id}`)?.v;
    return { ...t, clave, hecho: listo, fijada };
  });

  if (info.modoMinimo) tareas = tareas.filter((t) => t.minimo || t.prio === 1 && t.origen !== 'motor' || t.hecho || t.area === 'sistema');

  // Orden: área en orden fijo, luego prioridad
  const ordenArea = (a) => { const i = ORDEN_AREAS.indexOf(a); return i < 0 ? 9 : i; };
  tareas.sort((a, b) => ordenArea(a.area) - ordenArea(b.area) || a.prio - b.prio);

  const prioridades = elegirPrioridades(tareas);
  const semana = semanaDe(plan, iso);
  return { iso, info, ruta, cfg, tareas, prioridades, semana, foco: focoDelDia(plan, info, tareas, ruta) };
}

function puntaje(t) {
  let p = 0;
  if (t.fijada) p += 500;
  if (t.urgente) p += 200;
  if (t.atrasada) p += 50;
  if (t.origen === 'plan' && t.prio === 1) p += 120;
  if (t.origen === 'bitacora' && t.prio === 1) p += 110;
  if (t.id === 'ing-clase') p += 100;
  if (t.id === 'ing-bloque') p += 90;
  if (t.tipo === 'unidad') p += 80;
  if (t.lista === 'programa') p += 70;
  if (t.area === 'sistema') p += 60;
  if (t.id === 'correr') p += 40;
  p += (4 - (t.prio || 3)) * 10;
  if (t.opcional) p -= 100;
  return p;
}

export function elegirPrioridades(tareas) {
  return [...tareas].filter((t) => !t.opcional).sort((a, b) => puntaje(b) - puntaje(a)).slice(0, 3);
}

function focoDelDia(plan, info, tareas, ruta) {
  if (info.autor.foco) return info.autor.foco;
  if (info.especial?.foco) return info.especial.foco;
  const f = plan.focos || {};
  if (info.modo === 'viaje') return f.viaje || 'Modo viaje: lo mínimo que mantiene el ritmo, y disfrutar.';
  if (info.modo === 'fiesta') return f.fiesta || 'Hoy toca disfrutar. Nada que compensar.';
  if (info.modo === 'domingo') return f.domingo || 'Descanso de verdad. Mañana se retoma.';
  if (info.modoMinimo) return f.minimo || 'Día ligero: lo mínimo bien hecho vale.';
  const bloque = tareas.find((t) => t.id === 'ing-bloque');
  const clase = tareas.find((t) => t.id === 'ing-clase');
  const fin = tareas.find((t) => t.tipo === 'unidad');
  const frases = plan.ingles.frases || {};
  const partes = [];
  if (clase) partes.push('tu clase de inglés');
  else if (bloque) partes.push(frases[bloque.habilidad] || 'inglés');
  if (fin?.unidad) partes.push(`la unidad ${fin.unidad.id} de finanzas (${fin.unidad.titulo})`);
  if (!partes.length) return f.base || 'Avanza en lo importante y guarda energía para tu gente.';
  return `Hoy toca ${partes.join(' y ')}.`;
}

export function semanaDe(plan, iso) {
  const s = (plan.semanas || []).find((x) => iso >= x.desde && iso <= x.hasta);
  if (s) return { ...s, tipo: 'semana' };
  const f = (plan.fases || []).find((x) => iso >= x.desde && iso <= x.hasta);
  if (f) return { ...f, tipo: 'fase' };
  return { nombre: 'Fuera del plan', foco: '', tipo: 'otro' };
}

/* ---------- arrastre y pendientes ---------- */

/** Tareas del plan o de la bitácora de días pasados que quedaron sin hacer. */
export function arrastre(plan, estado, hoy, dias = 10) {
  const out = [];
  const desde = sumarDias(hoy, -dias);
  for (let d = desde; d < hoy; d = sumarDias(d, 1)) {
    if (d < plan.inicio) continue;
    const dia = construirDia(plan, estado, d, hoy);
    for (const t of dia.tareas) {
      if (t.hecho || t.opcional) continue;
      if (t.origen !== 'plan' && t.origen !== 'bitacora') continue;
      out.push({ ...t, fecha: d });
    }
  }
  const vistos = new Set();
  return out.filter((t) => (vistos.has(t.clave) ? false : vistos.add(t.clave)));
}

export function pendientesSinFecha(estado) {
  return entradas(estado)
    .filter((e) => e.tipo === 'tarea' && !e.fecha && !hecho(estado, 'chk:ent:' + e.id) && !valor(estado, 'dsc:chk:ent:' + e.id)?.v)
    .map((e) => nuevaTarea({ id: 'e-' + e.id, clave: 'chk:ent:' + e.id, area: e.area || 'vida', texto: e.texto, det: e.det, min: Number(e.min) || 0, prio: Number(e.prio) || 2, origen: 'bitacora' }));
}

/* ---------- estadísticas ---------- */

export function resumenSemana(plan, estado, iso) {
  const lunes = lunesDe(iso);
  const domingo = sumarDias(lunes, 6);
  const dentro = (f) => f && f >= lunes && f <= domingo;
  const min = Object.fromEntries(ORDEN_AREAS.map((a) => [a, 0]));
  const act = Object.fromEntries(ORDEN_AREAS.map((a) => [a, 0]));
  const porDia = Object.fromEntries(rango(lunes, domingo).map((d) => [d, Object.fromEntries(ORDEN_AREAS.map((a) => [a, 0]))]));
  for (const it of Object.values(estado.items || {})) {
    if (it.del || !it.v || !it.a || !dentro(it.f)) continue;
    if (min[it.a] === undefined) continue;
    min[it.a] += Number(it.m) || 0;
    act[it.a] += 1;
    porDia[it.f][it.a] += Number(it.m) || (it.a === 'vida' ? 30 : 0);
  }
  for (const l of registros(estado)) {
    if (!dentro(l.fecha) || min[l.area] === undefined) continue;
    min[l.area] += Number(l.min) || 0;
    act[l.area] += 1;
    porDia[l.fecha][l.area] += Number(l.min) || 0;
  }
  const cfg = config(plan, estado);
  const metas = cfg.metas;
  // Metas proporcionales: la primera semana del plan suele estar incompleta y una
  // semana ligera puede reducirlas (ajuste.factorMetas en el plan).
  let factor = ajusteSemana(plan, sumarDias(lunes, 3))?.factorMetas || 1;
  if (lunes < plan.inicio) factor *= rango(plan.inicio, sumarDias(lunes, 5)).length / 6;
  const metaDe = (a) => {
    const m = metas[a.id] || 0;
    if (factor >= 1 || !m) return m;
    if (factor <= 0) return 0;
    return a.unidad === 'act' ? Math.max(1, Math.round(m * factor)) : Math.max(30, Math.round((m * factor) / 30) * 30);
  };
  const progreso = {};
  for (const a of plan.areas) {
    const actual = a.unidad === 'act' ? act[a.id] : min[a.id];
    const meta = metaDe(a);
    progreso[a.id] = { actual, meta, unidad: a.unidad, pct: meta ? Math.min(1, actual / meta) : 0 };
  }
  const regla = { ingles: act.ingles > 0, finanzas: act.finanzas > 0, vida: act.vida > 0 };
  return { lunes, domingo, min, act, progreso, porDia, regla, semana: semanaISO(iso) };
}

export function tasaCumplimiento(plan, estado, hoy, dias = 7) {
  let total = 0;
  let listas = 0;
  for (let i = 1; i <= dias; i++) {
    const d = sumarDias(hoy, -i);
    if (d < plan.inicio) continue;
    const dia = construirDia(plan, estado, d, hoy);
    for (const t of dia.tareas) {
      if (t.opcional || t.area === 'sistema') continue;
      total++;
      if (t.hecho) listas++;
    }
  }
  return total ? { tasa: listas / total, total, listas } : { tasa: null, total: 0, listas: 0 };
}

export function promedioCheckin(estado, hoy, dias = 3) {
  const vals = [];
  for (let i = 0; i < dias; i++) {
    const c = valor(estado, 'cin:' + sumarDias(hoy, -i));
    if (c) vals.push(c);
  }
  if (!vals.length) return null;
  const prom = (k) => { const v = vals.map((x) => Number(x[k])).filter(Number.isFinite); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  return { energia: prom('energia'), sueno: prom('sueno'), animo: prom('animo'), n: vals.length };
}

/* ---------- consejos que se retroalimentan ---------- */

export function consejos(plan, estado, hoy, ahora = new Date()) {
  const out = [];
  const ruta = rutaIngles(plan, estado);
  const sem = resumenSemana(plan, estado, hoy);
  const w = diaSemana(hoy);
  const cfg = config(plan, estado);
  const hora = ahora.getHours();

  if (ruta.id === 'D') {
    out.push({ id: 'diagnostico', nivel: 'atencion', texto: 'Registra tu diagnóstico de inglés (Duolingo English Test de práctica o un IELTS de práctica). Con ese dato Rumbo elige tu ruta y ajusta todos los bloques de inglés.', accion: { etiqueta: 'Registrar resultado', ir: '#ingles-resultado' } });
  } else {
    const ult = resultados(estado).filter((r) => r.examen !== 'colocacion').pop();
    if (ult && diferenciaDias(ult.fecha, hoy) > 21 && ruta.id !== 'OK') {
      out.push({ id: 'medir', nivel: 'info', texto: `Tu último simulacro fue hace ${diferenciaDias(ult.fecha, hoy)} días. Toca medir de nuevo para que la ruta siga siendo la correcta.`, accion: { etiqueta: 'Registrar resultado', ir: '#ingles-resultado' } });
    }
  }

  const ck = promedioCheckin(estado, sumarDias(hoy, -1), 3);
  const ayer = valor(estado, 'cin:' + sumarDias(hoy, -1));
  const minimoHoy = valor(estado, 'min:' + hoy)?.v;
  if (!minimoHoy && ((ck && ck.energia !== null && ck.energia <= 2.2) || (ayer && Number(ayer.sueno) && Number(ayer.sueno) < 6))) {
    out.push({ id: 'energia', nivel: 'atencion', texto: 'Tu energía o tu sueño vienen bajos. Hoy conviene el modo mínimo: mantener el hilo sin desgastarte.', accion: { etiqueta: 'Activar modo mínimo', hacer: 'modo-minimo', fecha: hoy } });
  }

  // La primera semana del plan suele estar incompleta: no se juzga el ritmo hasta la siguiente.
  const semanaCompleta = sem.lunes >= plan.inicio;
  const pIng = sem.progreso.ingles;
  if (semanaCompleta && w >= 3 && w <= 6 && pIng.meta) {
    const esperado = pIng.meta * Math.min(1, (w - 0.5) / 6);
    if (pIng.actual < esperado * 0.6) {
      const falta = Math.max(0, Math.round((esperado - pIng.actual) / 60 * 10) / 10);
      out.push({ id: 'ritmo-ingles', nivel: 'info', texto: `En inglés vas ${Math.round(pIng.actual / 60 * 10) / 10} h de ${Math.round(pIng.meta / 60)} h esta semana (unas ${falta} h debajo del ritmo). Súmale 30 min hoy y mañana; no lo compenses quitándote sueño.` });
    }
  }

  const social = Object.values(estado.items || {}).some((it) => !it.del && it.v && it.a === 'vida' && it.f && diferenciaDias(it.f, hoy) <= 7 && it.s === 'social') ||
    registros(estado).some((l) => l.clase === 'social' && diferenciaDias(l.fecha, hoy) <= 7);
  if (!social && diferenciaDias(plan.inicio, hoy) >= 6) {
    out.push({ id: 'amigos', nivel: 'info', texto: 'Llevas una semana sin registrar una salida con amigos. Escríbele hoy a alguien y cierra un plan para el fin de semana.' });
  }

  if (w >= 4 && w <= 6 && (semanaCompleta || diferenciaDias(plan.inicio, hoy) >= 3)) {
    const corridas = Object.entries(estado.items || {}).filter(([k, it]) => !it.del && it.v && k.endsWith(':correr') && it.f >= sem.lunes).length +
      registros(estado).filter((l) => l.clase === 'correr' && l.fecha >= sem.lunes).length;
    if (corridas === 0) out.push({ id: 'correr', nivel: 'info', texto: 'Esta semana todavía no corres. Aunque sean 20 minutos suaves hoy, cuentan.' });
  }

  // Avisos de vencimiento solo para lo que no está ya en el día de hoy.
  const enHoy = new Set(construirDia(plan, estado, hoy, hoy).tareas.map((t) => t.clave));
  for (const lista of plan.listas || []) {
    for (const it of lista.items || []) {
      if (!it.vence || !it.alerta) continue;
      if (hecho(estado, lista.clave + ':' + it.id) || enHoy.has(lista.clave + ':' + it.id)) continue;
      if (it.rutas && !it.rutas.includes(ruta.id)) continue;
      const n = diferenciaDias(hoy, it.vence);
      if (n >= 0 && n <= 7) out.push({ id: 'vence-' + it.id, nivel: 'atencion', texto: `Se acerca: ${it.texto} (${n === 0 ? 'vence hoy' : `vence en ${n} días`}).` });
      else if (n < 0 && n >= -14) out.push({ id: 'vencido-' + it.id, nivel: 'atencion', texto: `Quedó pendiente: ${it.texto} (venció hace ${-n} días). Muévelo a esta semana.` });
    }
  }

  if (w >= 6) {
    const falta = Object.entries(sem.regla).filter(([, ok]) => !ok).map(([a]) => plan.areas.find((x) => x.id === a)?.nombre || a);
    if (falta.length) out.push({ id: 'regla', nivel: 'atencion', texto: `Tu regla: ninguna semana termina sin avanzar en inglés, finanzas y vida personal. Esta semana falta: ${falta.join(' y ')}. Con una sola tarea basta.` });
  }

  if (w === 7 && !valor(estado, 'rev:' + semanaISO(hoy))) {
    out.push({ id: 'revision', nivel: 'info', texto: 'Domingo: haz tu revisión semanal (15 min). Con ella ajusto las metas de la próxima semana.', accion: { etiqueta: 'Hacer revisión', ir: '#nutrir-revision' } });
  }

  const tasa = tasaCumplimiento(plan, estado, hoy, 7);
  if (tasa.tasa !== null && tasa.total >= 15) {
    if (tasa.tasa < 0.4) {
      const nueva = Math.round(cfg.metas.ingles * 0.8 / 30) * 30;
      out.push({ id: 'bajar-meta', nivel: 'info', texto: `En los últimos 7 días completaste ${Math.round(tasa.tasa * 100)} % de lo planeado. Mejor una meta que sí cumplas: bajar inglés a ${Math.round(nueva / 60)} h por semana.`, accion: { etiqueta: 'Aplicar', hacer: 'meta', area: 'ingles', valor: nueva } });
    } else if (tasa.tasa > 0.9 && cfg.metas.ingles < 1500) {
      const nueva = Math.round(cfg.metas.ingles * 1.1 / 30) * 30;
      out.push({ id: 'subir-meta', nivel: 'bien', texto: `Vas al ${Math.round(tasa.tasa * 100)} % en los últimos 7 días. Si te sientes bien, sube inglés a ${Math.round(nueva / 60)} h por semana.`, accion: { etiqueta: 'Subir meta', hacer: 'meta', area: 'ingles', valor: nueva } });
    }
  }

  // Consejos definidos en el plan: se activan cuando el siguiente paso de una lista
  // es uno de los indicados y aún no está hecho el requisito (salvo).
  for (const x of plan.consejosExtra || []) {
    const lista = (plan.listas || []).find((l) => l.id === x.lista);
    const sig = lista?.items?.find((i) => (!i.rutas || i.rutas.includes(ruta.id)) && !hecho(estado, lista.clave + ':' + i.id));
    if (sig && (x.pasos || []).includes(sig.id) && !(x.salvo && hecho(estado, x.salvo))) {
      // Solo rutas internas (#programa, #nutrir-revision o la forma antigua #/programa).
      const ir = x.accion?.ir;
      const interna = typeof ir === 'string' && /^#\/?[a-z]+(?:[-/][a-z0-9-]+)?$/.test(ir);
      const accion = interna ? { etiqueta: x.accion.etiqueta || 'Ver', ir: '#' + ir.replace(/^#\/?/, '').replace('/', '-') } : undefined;
      out.push({ id: x.id, nivel: x.nivel || 'info', texto: x.texto, accion });
    }
  }

  if (hora >= 20 && !valor(estado, 'cie:' + hoy)) {
    out.push({ id: 'cierre', nivel: 'info', texto: 'Antes de dormir: cierre del día en 5 minutos (abajo en Hoy).' });
  }
  return out;
}

/* ---------- hitos y línea de tiempo ---------- */

export function hitos(plan, estado) {
  const ruta = rutaIngles(plan, estado);
  const out = [];
  for (const lista of plan.listas || []) {
    for (const it of lista.items || []) {
      if (!it.hito) continue;
      if (it.rutas && !it.rutas.includes(ruta.id)) continue;
      const reg = valor(estado, lista.clave + ':' + it.id);
      out.push({ ...it, lista: lista.id, area: lista.area, clave: lista.clave + ':' + it.id, hecho: !!reg?.v, f: reg?.f });
    }
  }
  return out.sort((a, b) => ((a.fecha || a.vence) < (b.fecha || b.vence) ? -1 : 1));
}

export function progresoLista(plan, estado, id) {
  const lista = (plan.listas || []).find((l) => l.id === id);
  if (!lista) return { hechas: 0, total: 0 };
  const ruta = rutaIngles(plan, estado);
  const items = lista.items.filter((it) => !it.rutas || it.rutas.includes(ruta.id));
  return { hechas: items.filter((it) => hecho(estado, lista.clave + ':' + it.id)).length, total: items.length };
}
