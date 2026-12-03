/* Piezas de interfaz compartidas por las vistas. */
import { html, icono } from '../ui.js';
import { valor } from '../motor.js';
import { minutosATexto, formatoCorto, textoFaltan } from '../fechas.js';

export const AREAS = { ingles: 'Inglés', programa: 'Programa', finanzas: 'Finanzas', vida: 'Vida', sistema: 'Rumbo' };
/** Moneda local (símbolo, nombre y formato); también viene del plan. */
export const MONEDA = { simbolo: '$', nombre: 'moneda local', locale: 'es' };

/** Toma los nombres de las áreas desde el plan (el código no guarda datos personales). */
export function fijarAreas(plan) {
  for (const a of plan?.areas || []) AREAS[a.id] = a.nombre;
  if (plan?.moneda) Object.assign(MONEDA, plan.moneda);
}

export function dinero(n, decimales = 2) {
  if (!Number.isFinite(n)) return '—';
  return `${MONEDA.simbolo} ${n.toLocaleString(MONEDA.locale, { minimumFractionDigits: decimales, maximumFractionDigits: decimales })}`;
}

export function areaDe(plan, id) {
  return (plan?.areas || []).find((a) => a.id === id) || { id, nombre: AREAS[id] || id, texto: '' };
}

export function chipArea(area) {
  return html`<span class="chip-area"><span class="punto punto-${area}" aria-hidden="true"></span>${AREAS[area] || area}</span>`;
}

export function insignia(texto, tipo = 'neutra', ico = null) {
  return html`<span class="insignia insignia-${tipo}">${ico ? icono(ico, 'ico-mini') : ''}${texto}</span>`;
}

export function estadoFecha(estado) {
  if (estado === 'verificado') return insignia('Verificado', 'ok', 'check');
  if (estado === 'estimado') return insignia('Fecha estimada', 'aviso', 'reloj');
  if (estado === 'por-verificar') return insignia('Por verificar', 'alerta', 'alerta');
  return '';
}

export function urlSegura(url) {
  return typeof url === 'string' && /^https?:\/\/[^\s]+$/i.test(url.trim()) ? url.trim() : '';
}

export function enlace(url, texto = 'Abrir') {
  url = urlSegura(url);
  if (!url) return '';
  return html`<a class="enlace-ext" href="${url}" target="_blank" rel="noopener noreferrer">${texto}${icono('enlace', 'ico-mini')}</a>`;
}

export function cabecera(titulo, { sobre = '', texto = '', atras = '', extra = '' } = {}) {
  return html`
    <header class="cabecera">
      ${atras ? html`<a class="volver" href="${atras}">${icono('atras', 'ico-mini')}Volver</a>` : ''}
      ${sobre ? html`<p class="sobre">${sobre}</p>` : ''}
      <h1>${titulo}</h1>
      ${texto ? html`<p class="cabecera-texto">${texto}</p>` : ''}
      ${extra}
    </header>`;
}

export function seccion(titulo, contenido, { id = '', sub = '', accion = '', clase = '' } = {}) {
  return html`
    <section class="seccion ${clase}" ${id ? html`id="${id}"` : ''}>
      <div class="seccion-cabeza">
        <div><h2>${titulo}</h2>${sub ? html`<p class="seccion-sub">${sub}</p>` : ''}</div>
        ${accion}
      </div>
      ${contenido}
    </section>`;
}

export function vacio(texto, accion = '') {
  return html`<div class="vacio"><p>${texto}</p>${accion}</div>`;
}

/** Fila de una tarea del día (la registra en ctx.tareas para las acciones). */
export function filaTarea(t, fecha, ctx, { mostrarArea = true } = {}) {
  ctx.tareas.set(`${fecha}|${t.clave}`, { ...t, fecha });
  const meta = [];
  if (mostrarArea) meta.push(chipArea(t.area));
  if (t.min) meta.push(html`<span class="meta-min">${minutosATexto(t.min)}</span>`);
  if (t.fijada) meta.push(insignia('Fijada', 'marca', 'estrella'));
  if (t.atrasada) meta.push(insignia('Atrasada', 'alerta'));
  else if (t.urgente && t.vence) meta.push(insignia(`Vence ${textoFaltan(t.vence, ctx.hoy)}`, 'aviso'));
  if (t.origen === 'bitacora') meta.push(insignia('Tuya', 'neutra'));
  if (t.movida) meta.push(insignia(`Del ${formatoCorto(t.movida)}`, 'neutra'));
  if (t.opcional) meta.push(insignia('Opcional', 'neutra'));
  if (t.url) meta.push(icono('enlace', 'ico-mini ico-tenue'));
  return html`
    <li class="tarea ${t.hecho ? 'hecha' : ''}">
      <button class="check" data-accion="marcar" data-clave="${t.clave}" data-fecha="${fecha}" aria-pressed="${t.hecho ? 'true' : 'false'}" aria-label="${t.hecho ? 'Desmarcar' : 'Marcar como hecha'}: ${t.texto}">${icono('check')}</button>
      <button class="tarea-cuerpo" data-accion="tarea" data-clave="${t.clave}" data-fecha="${fecha}">
        <span class="tarea-texto">${t.texto}</span>
        <span class="tarea-meta">${meta}</span>
      </button>
    </li>`;
}

/** Fila de un ítem de lista (trámites, inversión, hitos…) fuera de la vista del día. */
export function filaItem(lista, it, ctx, { destacar = false } = {}) {
  const clave = `${lista.clave}:${it.id}`;
  const reg = valor(ctx.estado, clave);
  const hecho = !!reg?.v;
  const atrasado = it.vence && !hecho && it.vence < ctx.hoy;
  const meta = [];
  if (hecho) meta.push(html`<span>${reg.na ? 'No aplica' : `Hecho${reg.f ? ' el ' + formatoCorto(reg.f) : ''}`}</span>`);
  else if (it.vence) meta.push(html`<span class="${atrasado ? 'texto-alerta' : ''}">${it.hito && it.fecha ? `${formatoCorto(it.fecha, true)}` : `Hasta el ${formatoCorto(it.vence)}`} · ${textoFaltan(it.hito && it.fecha ? it.fecha : it.vence, ctx.hoy)}</span>`);
  else if (it.desde && it.desde > ctx.hoy) meta.push(html`<span>Desde el ${formatoCorto(it.desde)}</span>`);
  if (it.min) meta.push(html`<span>${minutosATexto(it.min)}</span>`);
  if (it.estado && it.hito) meta.push(estadoFecha(it.estado));
  if (it.url) meta.push(enlace(it.url));
  return html`
    <li class="item ${hecho ? 'hecha' : ''} ${destacar && !hecho ? 'destacado' : ''}">
      <button class="check" data-accion="item" data-clave="${clave}" data-area="${lista.area}" data-min="${it.min || 0}" aria-pressed="${hecho ? 'true' : 'false'}" aria-label="${hecho ? 'Desmarcar' : 'Marcar como hecho'}: ${it.texto}">${icono('check')}</button>
      <div class="item-cuerpo">
        <p class="item-texto">${it.texto}</p>
        <p class="item-meta">${meta}</p>
        ${it.det ? html`<details class="item-det" data-id="det-${clave}"><summary>Detalle</summary><p>${it.det}</p></details>` : ''}
      </div>
    </li>`;
}

export function listaRecursos(plan, estado, area, propias = []) {
  const recursos = (plan.recursos || []).filter((r) => r.area === area);
  if (!recursos.length && !propias.length) return '';
  return html`<ul class="recursos">
    ${propias.map((r) => html`<li>${r.url ? enlace(r.url, r.texto) : r.texto}${insignia('Tuyo', 'neutra')}</li>`)}
    ${recursos.map((r) => html`<li>${enlace(r.url, r.nombre)}</li>`)}
  </ul>`;
}

export function datosClave(plan, filtro) {
  const datos = (plan.datos || []).filter(filtro);
  if (!datos.length) return '';
  return html`<ul class="datos">${datos.map((d) => html`
    <li>
      <p class="dato-tema">${d.tema} ${estadoFecha(d.estado)}</p>
      <p>${d.texto}</p>
      ${d.url ? html`<p>${enlace(d.url, 'Fuente')}</p>` : ''}
    </li>`)}</ul>`;
}

export function stat(valorTexto, etiqueta, detalle = '') {
  return html`<div class="stat"><span class="stat-valor">${valorTexto}</span><span class="stat-etq">${etiqueta}</span>${detalle ? html`<span class="stat-det">${detalle}</span>` : ''}</div>`;
}

export function notasPropias(estado, area, entradas) {
  const propias = entradas.filter((e) => (e.tipo === 'info' || e.tipo === 'decision' || e.tipo === 'nota') && e.area === area).slice(0, 6);
  if (!propias.length) return '';
  const nombre = { info: 'Dato', decision: 'Decisión', nota: 'Nota' };
  return html`<ul class="notas-propias">${propias.map((e) => html`<li>${insignia(nombre[e.tipo], 'neutra')}<span>${e.texto}</span>${e.url ? enlace(e.url) : ''}</li>`)}</ul>`;
}
