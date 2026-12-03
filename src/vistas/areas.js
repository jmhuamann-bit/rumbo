/* Índice de áreas (en el celular; en pantallas grandes están en la barra lateral). */
import { html, icono } from '../ui.js';
import { resumenSemana, rutaIngles, nivelUnidad, progresoLista, valor } from '../motor.js';
import { horasCortas, textoFaltan } from '../fechas.js';
import { cabecera } from './comunes.js';
import { barraAvance } from '../graficos.js';

const ICONOS = { ingles: 'ingles', programa: 'birrete', finanzas: 'finanzas', vida: 'vida' };

function lineaDe(ctx, id) {
  const { plan, estado, hoy } = ctx;
  if (id === 'ingles') {
    const ruta = rutaIngles(plan, estado);
    return `Ruta ${ruta.id} · ${plan.ingles.rutas[ruta.id]?.nombre || ''}`;
  }
  if (id === 'finanzas') {
    const u = plan.finanzas.unidades.find((x) => nivelUnidad(estado, x.id) < 2);
    return u ? `Próxima unidad: ${u.id} ${u.titulo}` : 'Temario completo';
  }
  const lista = plan.listas.find((l) => l.area === id && l.items.some((it) => it.hito));
  if (lista) {
    const sig = [...lista.items].sort((a, b) => ((a.vence || '9') < (b.vence || '9') ? -1 : 1)).find((it) => !valor(estado, `${lista.clave}:${it.id}`)?.v);
    const p = progresoLista(plan, estado, lista.id);
    return sig ? `Siguiente: ${sig.texto}${sig.vence ? ` (${textoFaltan(sig.vence, hoy)})` : ''}` : `${p.hechas} de ${p.total} pasos`;
  }
  return plan.areas.find((a) => a.id === id)?.desc || '';
}

export function vistaAreas(ctx) {
  const { plan, estado, hoy } = ctx;
  const sem = resumenSemana(plan, estado, hoy);
  return html`
    ${cabecera('Áreas', { sobre: 'Tu plan', texto: 'Cada área tiene su ruta, su avance y la información para decidir.' })}
    <div class="areas">
      ${plan.areas.map((a) => {
        const p = sem.progreso[a.id];
        const txt = p.unidad === 'act' ? `${p.actual} de ${p.meta} actividades esta semana` : `${horasCortas(p.actual)} de ${horasCortas(p.meta)} esta semana`;
        return html`
          <a class="area-tarjeta area-${a.id}" href="#/${a.id}">
            <span class="area-ico">${icono(ICONOS[a.id] || 'info')}</span>
            <span class="area-titulo">${a.nombre}</span>
            <span class="area-linea">${lineaDe(ctx, a.id)}</span>
            ${barraAvance(p.pct, a.id, `Avance semanal de ${a.nombre}`)}
            <span class="area-semana">${txt}</span>
          </a>`;
      })}
    </div>
  `;
}
