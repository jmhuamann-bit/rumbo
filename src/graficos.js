/* Gráficos en HTML/CSS (el texto se ve nítido en cualquier pantalla).
   Colores por área en orden fijo; el texto siempre usa los colores de texto. */
import { html, crudo } from './ui.js';
import { ORDEN_AREAS } from './motor.js';
import { letraDia, formatoCorto, nombreDia, minutosATexto, horasCortas } from './fechas.js';

export const NOMBRE_CORTO = { ingles: 'Inglés', programa: 'Programa', finanzas: 'Finanzas', vida: 'Vida' };

/** Toma los nombres cortos de las áreas desde el plan. */
export function fijarNombres(plan) {
  for (const a of plan?.areas || []) NOMBRE_CORTO[a.id] = a.corto || a.nombre;
}

const pct = (x) => `${Math.max(0, Math.min(100, x)).toFixed(2)}%`;

export function leyenda(areas = ORDEN_AREAS, nombres = NOMBRE_CORTO) {
  return html`<ul class="leyenda">${areas.map((a) => html`<li><span class="muestra muestra-${a}" aria-hidden="true"></span>${nombres[a] || a}</li>`)}</ul>`;
}

/** Barras apiladas de minutos por área para 7 días. */
export function barrasSemana(dias, porDia, { hoy, titulo = 'Minutos por área' } = {}) {
  const totales = dias.map((d) => ORDEN_AREAS.reduce((s, a) => s + (porDia[d]?.[a] || 0), 0));
  const maxTotal = Math.max(...totales, 0);
  const paso = maxTotal > 360 ? 120 : 60;
  const tope = Math.max(paso, Math.ceil(maxTotal / paso) * paso);
  const lineas = [];
  for (let v = paso; v <= tope; v += paso) lineas.push(v);
  const vacio = maxTotal === 0;

  const columnas = dias.map((d, i) => {
    const datos = porDia[d] || {};
    const partes = ORDEN_AREAS.filter((a) => (datos[a] || 0) > 0);
    const tip = [`${nombreDia(d)} ${formatoCorto(d)}`, ...(partes.length ? partes.map((a) => `${NOMBRE_CORTO[a]}: ${minutosATexto(datos[a])}`) : ['Sin registro'])];
    if (partes.length > 1) tip.push(`Total: ${minutosATexto(totales[i])}`);
    return html`
      <div class="graf-col ${d === hoy ? 'es-hoy' : ''}" tabindex="0" data-tip="${tip.join('\n')}" aria-label="${tip.join(', ')}">
        <div class="graf-area">
          <div class="graf-pila" style="height:${pct((totales[i] / tope) * 100)}">
            ${partes.map((a) => crudo(`<span class="seg seg-${a}" style="flex-grow:${Math.round(datos[a])}"></span>`))}
          </div>
        </div>
        <span class="graf-x"><b>${letraDia(d)}</b>${formatoCorto(d).split(' ')[0]}</span>
      </div>`;
  });

  return html`
    <figure class="grafico">
      <figcaption class="graf-cabeza"><span>${titulo}</span>${leyenda()}</figcaption>
      <div class="graf-semana ${vacio ? 'graf-vacio' : ''}">
        <div class="graf-ejes" aria-hidden="true">
          ${lineas.map((v) => html`<div class="graf-linea" style="bottom:${pct((v / tope) * 100)}"><span>${horasCortas(v)}</span></div>`)}
        </div>
        <div class="graf-cols">${columnas}</div>
        ${vacio ? html`<p class="graf-nota">Aún no hay minutos registrados esta semana.</p>` : ''}
      </div>
      <details class="tabla-datos">
        <summary>Ver como tabla</summary>
        <div class="tabla-scroll"><table>
          <thead><tr><th>Día</th>${ORDEN_AREAS.map((a) => html`<th>${NOMBRE_CORTO[a]}</th>`)}<th>Total</th></tr></thead>
          <tbody>${dias.map((d, i) => html`<tr><td>${nombreDia(d)} ${formatoCorto(d)}</td>${ORDEN_AREAS.map((a) => html`<td>${porDia[d]?.[a] ? minutosATexto(porDia[d][a]) : '—'}</td>`)}<td>${totales[i] ? minutosATexto(totales[i]) : '—'}</td></tr>`)}</tbody>
        </table></div>
      </details>
    </figure>`;
}

/** Anillo de avance (una sola serie: el nombre va en la etiqueta). */
export function anillo(area, fraccion, etiqueta, detalle) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, fraccion || 0));
  const lleno = f * c;
  return html`
    <div class="anillo" data-tip="${etiqueta}: ${detalle}">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle class="anillo-pista" cx="28" cy="28" r="${r}" fill="none" stroke-width="6"/>
        ${f > 0 ? html`<circle class="anillo-valor trazo-${area}" cx="28" cy="28" r="${r}" fill="none" stroke-width="6" stroke-linecap="round" stroke-dasharray="${Math.max(0.01, lleno).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 28 28)"/>` : ''}
        <text x="28" y="32" text-anchor="middle" class="anillo-pct">${Math.round(f * 100)}%</text>
      </svg>
      <span class="anillo-nombre">${etiqueta}</span>
      <span class="anillo-detalle">${detalle}</span>
    </div>`;
}

/** Barra de avance simple (una serie). */
export function barraAvance(fraccion, area = 'neutra', etiqueta = '') {
  const f = Math.max(0, Math.min(1, fraccion || 0));
  return html`<div class="avance" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(f * 100)}" aria-label="${etiqueta}"><span class="avance-relleno relleno-${area}" style="width:${pct(f * 100)}"></span></div>`;
}

/** Escala de puntajes: puntos de cada intento y el mínimo requerido marcado. */
export function escalaPuntajes({ min, max, minimo, puntos, nombre, formato = (v) => v, etqMinimo = 'Mínimo requerido' }) {
  const pos = (v) => ((Number(v) - min) / (max - min)) * 100;
  const ultimo = puntos[puntos.length - 1];
  return html`
    <div class="escala" role="img" aria-label="${nombre}: ${puntos.map((p) => `${p.etiqueta} ${formato(p.valor)}`).join(', ')}; ${etqMinimo} ${formato(minimo)}">
      <div class="escala-pista">
        <span class="escala-meta" style="left:${pct(pos(minimo))}" data-tip="${etqMinimo}: ${formato(minimo)}"></span>
        ${puntos.map((p) => html`<span class="escala-punto ${p === ultimo ? 'ultimo' : ''} ${p.oficial ? 'oficial' : ''}" style="left:${pct(pos(p.valor))}" tabindex="0" data-tip="${p.etiqueta}: ${formato(p.valor)}"></span>`)}
      </div>
      <div class="escala-ejes"><span>${formato(min)}</span><span class="escala-etq-meta" style="left:${pct(pos(minimo))}">mín. ${formato(minimo)}</span><span>${formato(max)}</span></div>
    </div>`;
}

/** Puntos de áreas para la celda de un día del calendario. */
export function puntosDia(estadoAreas) {
  return html`<span class="dia-puntos" aria-hidden="true">${ORDEN_AREAS.filter((a) => estadoAreas[a]).map((a) => html`<span class="pd pd-${a} ${estadoAreas[a] === 'hecho' ? 'lleno' : ''}"></span>`)}</span>`;
}
