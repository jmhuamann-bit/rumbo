/* Área «programa»: la meta grande con trámites y fechas (cronograma, costos,
   presupuesto y datos). Todos los textos vienen del plan privado. */
import { html } from '../ui.js';
import { valor, entradas, progresoLista } from '../motor.js';
import { formatoCorto, nombreMes, textoFaltan, faltan } from '../fechas.js';
import { cabecera, seccion, filaItem, estadoFecha, datosClave, listaRecursos, notasPropias, stat, areaDe, dinero, MONEDA } from './comunes.js';
import { barraAvance } from '../graficos.js';

const usd = (n) => (Number.isFinite(n) ? `US$${Math.round(n).toLocaleString('en-US')}` : '—');

export function presupuestoDe(plan, estado) {
  const cfg = plan.programa?.presupuesto || { campos: [], exigido: 0 };
  const guardado = valor(estado, 'ctx:presupuesto')?.v || {};
  const p = {};
  for (const c of cfg.campos) {
    const g = guardado[c.id];
    p[c.id] = g !== null && g !== undefined && g !== '' && Number.isFinite(Number(g)) ? Number(g) : (c.def ?? null);
  }
  const subtotal = cfg.campos.filter((c) => c.suma).reduce((s, c) => s + (Number(p[c.id]) || 0), 0);
  const colchon = subtotal * ((Number(p.colchon) || 0) / 100);
  return { cfg, p, subtotal, colchon, total: subtotal + colchon, exigido: cfg.exigido || 0 };
}

export function vistaPrograma(ctx) {
  const { plan, estado, hoy } = ctx;
  const area = areaDe(plan, 'programa');
  const conf = plan.programa || {};
  const lista = plan.listas.find((l) => l.area === 'programa');
  const fechaDe = (it) => (it.hito && it.fecha) || it.vence || '9999-12-31';
  const items = lista ? [...lista.items].sort((a, b) => (fechaDe(a) < fechaDe(b) ? -1 : fechaDe(a) > fechaDe(b) ? 1 : 0)) : [];
  const sig = items.find((it) => !valor(estado, `${lista.clave}:${it.id}`)?.v);
  const prog = lista ? progresoLista(plan, estado, lista.id) : { hechas: 0, total: 0 };

  const meses = [];
  for (const it of items) {
    const m = nombreMes(fechaDe(it));
    let g = meses.find((x) => x.m === m);
    if (!g) { g = { m, items: [] }; meses.push(g); }
    g.items.push(it);
  }
  const ents = entradas(estado);
  const notas = notasPropias(estado, 'programa', ents);
  const costos = plan.costos?.programa;

  return html`
    ${cabecera(conf.titulo || area.nombre, { sobre: 'Área', atras: '#/areas', texto: conf.texto || area.desc })}

    ${(plan.cuentas || []).length ? html`
      <div class="cuentas">
        ${plan.cuentas.map((c) => html`
          <div class="cuenta">
            <span class="cuenta-num">${Math.max(0, faltan(c.fecha, hoy))}</span>
            <span class="cuenta-etq">días · ${c.titulo}</span>
            <span class="cuenta-fecha">${formatoCorto(c.fecha, true)} ${estadoFecha(c.estado)}</span>
          </div>`)}
      </div>` : ''}

    ${sig ? html`
      <section class="siguiente">
        <p class="sobre">Siguiente paso</p>
        <p class="siguiente-texto">${sig.texto}</p>
        <p class="seccion-sub">${sig.vence ? `Hasta el ${formatoCorto(sig.vence, true)} · ${textoFaltan(sig.vence, hoy)}` : ''}</p>
      </section>` : ''}

    ${lista ? seccion(conf.cronogramaTitulo || 'Cronograma', html`
      <p class="dato-grande">${prog.hechas} <small>de ${prog.total} pasos hechos</small></p>
      ${barraAvance(prog.total ? prog.hechas / prog.total : 0, 'programa', 'Avance del cronograma')}
      ${meses.map((g) => html`
        <h3 class="sub-titulo">${g.m}</h3>
        <ul class="items">${g.items.map((it) => filaItem(lista, it, ctx, { destacar: it === sig }))}</ul>`)}
      ${conf.cronogramaNota ? html`<p class="nota">${conf.cronogramaNota}</p>` : ''}
    `, { sub: conf.cronogramaSub || '' }) : ''}

    ${costos ? seccion('Cuánto cuesta', html`
      <div class="tabla-scroll"><table>
        <thead><tr><th>Concepto</th>${costos.columnas.map((c) => html`<th>${c}</th>`)}</tr></thead>
        <tbody>${costos.filas.map((f) => html`<tr class="${f.total ? 'fila-total' : ''}"><td>${f.concepto}</td>${f.valores.map((v) => html`<td>${usd(v)}</td>`)}</tr>`)}</tbody>
      </table></div>
      <p class="nota">${costos.nota || ''} ${conf.costosNota || ''}</p>
      ${(plan.costos.tramites || []).length ? html`
        <div class="tabla-scroll"><table>
          <thead><tr><th>${plan.costos.tramitesTitulo || 'Trámites'}</th><th>Costo</th><th></th></tr></thead>
          <tbody>${plan.costos.tramites.map((v) => html`<tr><td>${v.concepto}</td><td>${usd(v.usd)}</td><td>${estadoFecha(v.estado)}</td></tr>`)}</tbody>
        </table></div>` : ''}
    `, { sub: conf.costosSub || '' }) : ''}

    ${conf.presupuesto ? seccion('Tu presupuesto y tu fondo', bloquePresupuesto(presupuestoDe(plan, estado)), { id: 'presupuesto', sub: conf.presupuesto.sub || '' }) : ''}

    ${seccion('Datos clave', datosClave(plan, (d) => (conf.datosTemas || []).includes(d.tema)), { sub: 'Verificado = confirmado en la fuente oficial. Estimado = deducido del calendario del año anterior.' })}
    ${notas ? seccion('Tus notas', notas) : ''}
    ${seccion('Enlaces oficiales', listaRecursos(plan, estado, 'programa', ents.filter((e) => e.tipo === 'recurso' && e.area === 'programa')))}
  `;
}

function bloquePresupuesto(pres) {
  const { cfg, p, subtotal, colchon, total, exigido } = pres;
  const ahorrado = Number(p.ahorrado) || 0;
  const tc = Number(p.tc) || 0;
  return html`
    <div class="stats">
      ${exigido ? stat(usd(exigido), cfg.exigidoEtq || 'monto exigido', cfg.exigidoDet || '') : ''}
      ${stat(usd(total), cfg.totalEtq || 'costo total estimado', tc ? dinero(total * tc, 0) : `Agrega el tipo de cambio para verlo en ${MONEDA.nombre}`)}
      ${exigido ? stat(usd(ahorrado), 'ya separado', `${Math.round(Math.min(1, ahorrado / exigido) * 100)} % de lo exigido`) : ''}
    </div>
    ${exigido ? barraAvance(ahorrado / exigido, 'programa', 'Fondo separado respecto de lo exigido') : ''}
    <form class="formulario" data-form="presupuesto">
      <div class="campos-2">
        ${cfg.campos.map((c) => html`
          <label class="campo"><span>${c.etq}</span><input type="number" inputmode="decimal" min="0" step="any" name="${c.id}" value="${p[c.id] ?? ''}" placeholder="${c.ph || ''}">${c.ayuda ? html`<small>${c.ayuda}</small>` : ''}</label>`)}
      </div>
      <p class="nota">Subtotal ${usd(subtotal)} + colchón ${usd(colchon)} = <b>${usd(total)}</b>${tc ? ` (${dinero(total * tc, 0)})` : ''}.</p>
      <button class="btn" type="submit">Guardar presupuesto</button>
    </form>`;
}
