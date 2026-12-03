/* Mes: calendario, semanas, gráfico y balance. */
import { html, icono } from '../ui.js';
import { construirDia, resumenSemana, valor, registros, entradas, nivelUnidad, progresoLista, ORDEN_AREAS } from '../motor.js';
import { rango, lunesDe, sumarDias, formatoCorto, minutosATexto, horasCortas, letraDia, diaSemana, textoFaltan, formatoLargo } from '../fechas.js';
import { cabecera, seccion, stat, AREAS } from './comunes.js';
import { barrasSemana, puntosDia, leyenda, barraAvance } from '../graficos.js';

export function vistaMes(ctx) {
  const { plan, estado, hoy } = ctx;
  const primero = plan.inicio.slice(0, 8) + '01';
  const desde = lunesDe(primero);
  const hasta = sumarDias(lunesDe(plan.fin), 6);
  const mes = plan.inicio.slice(0, 7);
  const tx = plan.textos || {};

  // Lo registrado a mano (sin tarea planificada) también cuenta como hecho ese día.
  const regPorDia = {};
  for (const l of registros(estado)) (regPorDia[l.fecha] ||= new Set()).add(l.area);

  const celdas = rango(desde, hasta).map((d) => {
    if (d.slice(0, 7) !== mes) return html`<div class="cal-dia cal-fuera" aria-hidden="true"></div>`;
    const num = Number(d.slice(8));
    if (d < plan.inicio || d > plan.fin) return html`<div class="cal-dia cal-sin"><span class="cal-num">${num}</span></div>`;
    const dia = construirDia(plan, estado, d, hoy);
    const contables = dia.tareas.filter((t) => !t.opcional && t.area !== 'sistema');
    const porArea = {};
    for (const a of ORDEN_AREAS) {
      const ts = contables.filter((t) => t.area === a);
      if (ts.length) porArea[a] = ts.some((t) => t.hecho) ? 'hecho' : 'plan';
      if (regPorDia[d]?.has(a)) porArea[a] = 'hecho';
    }
    const hechas = contables.filter((t) => t.hecho).length;
    const clases = ['cal-dia', `modo-${dia.info.modo}`];
    if (d === hoy) clases.push('es-hoy');
    if (d < hoy) clases.push('pasado');
    const etq = dia.info.autor.etiqueta || dia.info.especial?.etiqueta || '';
    const tip = `${formatoLargo(d)}${etq ? ' · ' + etq : ''}\n${d <= hoy ? `${hechas} de ${contables.length} tareas hechas` : `${contables.length} tareas planificadas`}`;
    return html`
      <a class="${clases.join(' ')}" href="#/dia/${d}" data-tip="${tip}" aria-label="${tip.replace('\n', '. ')}">
        <span class="cal-num">${num}</span>
        ${etq ? html`<span class="cal-etq">${etq.replace(/^Feriado · /, '')}</span>` : ''}
        ${puntosDia(porArea)}
        ${d <= hoy && contables.length ? html`<span class="cal-cuenta">${hechas}/${contables.length}</span>` : ''}
      </a>`;
  });

  const lunesSel = ctx.ui.semanaMes || (hoy >= plan.inicio && hoy <= plan.fin ? lunesDe(hoy) : lunesDe(plan.inicio));
  const sem = resumenSemana(plan, estado, lunesSel);
  const semanasCal = [];
  for (let l = lunesDe(plan.inicio); l <= plan.fin; l = sumarDias(l, 7)) semanasCal.push(l);

  return html`
    ${cabecera(tx.mesTitulo || 'Tu mes', { sobre: 'Tu mes', texto: tx.mesTexto || `Del ${formatoCorto(plan.inicio)} al ${formatoCorto(plan.fin)}.` })}

    <section class="seccion">
      <div class="cal-cabeza">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l) => html`<span>${l}</span>`)}</div>
      <div class="calendario">${celdas}</div>
      <div class="cal-leyenda">
        ${leyenda()}
        <p class="seccion-sub"><span class="pd pd-ejemplo lleno"></span> hiciste algo del área · <span class="pd pd-ejemplo"></span> estaba planificada</p>
      </div>
    </section>

    ${seccion('Minutos por área', html`
      <div class="chips chips-scroll" role="group" aria-label="Elegir semana">
        ${semanasCal.map((l, i) => html`<button class="chip ${l === lunesSel ? 'activo' : ''}" aria-pressed="${l === lunesSel ? 'true' : 'false'}" data-accion="semana-grafico" data-lunes="${l}">Semana ${i + 1}</button>`)}
      </div>
      ${barrasSemana(rango(sem.lunes, sem.domingo), sem.porDia, { hoy, titulo: `Del ${formatoCorto(sem.lunes)} al ${formatoCorto(sem.domingo)}` })}
    `, { sub: 'Lo que marcas y registras, día por día.' })}

    ${seccion('Las 5 semanas', html`<div class="semanas">${plan.semanas.map((s) => tarjetaSemana(ctx, s))}</div>`, { sub: 'Las metas de cada semana se pueden marcar.' })}

    ${seccion(tx.balanceTitulo || 'Balance del mes', balance(ctx), { sub: tx.balanceSub || 'Se actualiza solo con lo que marcas.' })}

    ${seccion(tx.despuesTitulo || 'Lo que sigue', html`
      <ol class="fases">
        ${plan.fases.map((f) => html`
          <li class="${hoy >= f.desde && hoy <= f.hasta ? 'actual' : ''}">
            <p class="fase-nombre">${f.nombre}</p>
            <p>${f.foco}</p>
          </li>`)}
      </ol>`, { sub: tx.horizonte || '' })}
  `;
}

function tarjetaSemana(ctx, s) {
  const { estado, hoy } = ctx;
  const actual = hoy >= s.desde && hoy <= s.hasta;
  const pasada = hoy > s.hasta;
  return html`
    <article class="semana ${actual ? 'actual' : ''} ${pasada ? 'pasada' : ''}">
      <p class="sobre">${formatoCorto(s.desde)} – ${formatoCorto(s.hasta)}${actual ? ' · esta semana' : ''}</p>
      <h3>${s.nombre}</h3>
      <p>${s.foco}</p>
      <ul class="metas-semana">
        ${s.metas.map((m, i) => {
          const clave = `smt:${s.id}:${i}`;
          const ok = !!valor(estado, clave)?.v;
          return html`<li class="${ok ? 'hecha' : ''}"><button class="check check-chico" data-accion="alternar" data-clave="${clave}" aria-pressed="${ok ? 'true' : 'false'}" aria-label="${ok ? 'Desmarcar' : 'Marcar'}: ${m}">${icono('check')}</button><span>${m}</span></li>`;
        })}
      </ul>
    </article>`;
}

export function datosBalance(plan, estado, desde, hasta, hoy) {
  const dentro = (f) => f && f >= desde && f <= hasta;
  const min = Object.fromEntries(ORDEN_AREAS.map((a) => [a, 0]));
  let vida = 0;
  let social = 0;
  let correr = 0;
  for (const [k, it] of Object.entries(estado.items || {})) {
    if (it.del || !it.v || !it.a || !dentro(it.f)) continue;
    if (min[it.a] !== undefined) min[it.a] += Number(it.m) || 0;
    if (it.a === 'vida') vida++;
    if (it.s === 'social') social++;
    if (k.endsWith(':correr')) correr++;
  }
  for (const l of registros(estado)) {
    if (!dentro(l.fecha)) continue;
    if (min[l.area] !== undefined) min[l.area] += Number(l.min) || 0;
    if (l.area === 'vida') vida++;
    if (l.clase === 'social') social++;
    if (l.clase === 'correr') correr++;
  }
  let total = 0;
  let hechas = 0;
  const fin = hoy < hasta ? hoy : hasta;
  if (fin >= desde) {
    for (const d of rango(desde, fin)) {
      const dia = construirDia(plan, estado, d, hoy);
      for (const t of dia.tareas) {
        if (t.opcional || t.area === 'sistema') continue;
        total++;
        if (t.hecho) hechas++;
      }
    }
  }
  const cins = rango(desde, hasta).map((d) => valor(estado, 'cin:' + d)).filter(Boolean);
  const prom = (k) => { const v = cins.map((c) => Number(c[k])).filter(Number.isFinite); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };
  const cierres = rango(desde, hasta).filter((d) => valor(estado, 'cie:' + d)).length;
  const unidades = plan.finanzas.unidades.filter((u) => nivelUnidad(estado, u.id) >= 2).length;
  return { min, vida, social, correr, total, hechas, checkins: cins.length, energia: prom('energia'), sueno: prom('sueno'), cierres, unidades };
}

function balance(ctx) {
  const { plan, estado, hoy } = ctx;
  const b = datosBalance(plan, estado, plan.inicio, plan.fin, hoy);
  const inv = progresoLista(plan, estado, plan.finanzas.listaRuta || 'inversion');
  const listaProg = plan.listas.find((l) => l.area === 'programa');
  const har = listaProg ? progresoLista(plan, estado, listaProg.id) : { hechas: 0, total: 0 };
  const logros = entradas(estado).filter((e) => e.tipo === 'logro');
  const f1 = (x) => (x === null ? '—' : (Math.round(x * 10) / 10).toString());
  return html`
    <div class="stats">
      ${stat(horasCortas(b.min.ingles), 'de inglés')}
      ${stat(horasCortas(b.min.finanzas), 'de finanzas', `${b.unidades} de ${plan.finanzas.unidades.length} unidades`)}
      ${stat(horasCortas(b.min.programa), `en ${AREAS.programa}`, `${har.hechas} de ${har.total} pasos`)}
      ${stat(String(b.vida), 'actividades de vida', `${b.correr} salidas a correr · ${b.social} planes con amigos`)}
      ${stat(b.total ? `${Math.round((b.hechas / b.total) * 100)} %` : '—', 'de lo planificado', b.total ? `${b.hechas} de ${b.total} tareas hasta hoy` : 'Aún sin datos')}
      ${inv.total ? stat(`${inv.hechas}/${inv.total}`, plan.finanzas.textos?.rutaPasos || 'pasos de la ruta de inversión') : ''}
      ${stat(f1(b.energia), 'energía promedio', `${b.checkins} check-ins · sueño ${b.sueno === null ? '—' : f1(b.sueno) + ' h'}`)}
      ${stat(String(b.cierres), 'cierres del día')}
    </div>
    ${logros.length ? html`
      <h3 class="sub-titulo">Logros que registraste</h3>
      <ul class="logros">${logros.map((e) => html`<li>${icono('estrella', 'ico-mini')}<span>${e.texto}</span>${e.fecha ? html`<small>${formatoCorto(e.fecha)}</small>` : ''}</li>`)}</ul>` : ''}
  `;
}
