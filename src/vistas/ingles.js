/* Inglés: ruta según diagnóstico, resultados, clases, certificación e institutos. */
import { html, icono } from '../ui.js';
import { rutaIngles, resultados, config, resumenSemana, nombreExamen, cumpleMinimo, entradas, valor } from '../motor.js';
import { formatoCorto, horasCortas, minutosATexto } from '../fechas.js';
import { cabecera, seccion, filaItem, enlace, insignia, listaRecursos, datosClave, notasPropias, vacio, areaDe } from './comunes.js';
import { escalaPuntajes, barraAvance } from '../graficos.js';

const NOMBRE_DIA = { 1: 'Lunes', 2: 'Martes', 3: 'Miércoles', 4: 'Jueves', 5: 'Viernes', 6: 'Sábado', 7: 'Domingo' };
const CORTO_DIA = { 1: 'lun', 2: 'mar', 3: 'mié', 4: 'jue', 5: 'vie', 6: 'sáb', 7: 'dom' };

export const ESCALAS_EXAMEN = {
  det: { min: 10, max: 160, nombre: 'Duolingo English Test' },
  ielts: { min: 0, max: 9, nombre: 'IELTS Academic' },
  toefl: { min: 1, max: 6, nombre: 'TOEFL iBT (escala 1–6)' },
  toeflLegado: { min: 0, max: 120, nombre: 'TOEFL iBT (escala 0–120)' },
  pte: { min: 10, max: 90, nombre: 'PTE Academic' },
};

export function vistaIngles(ctx) {
  const { plan, estado, hoy } = ctx;
  const ing = plan.ingles;
  const area = areaDe(plan, 'ingles');
  const ruta = rutaIngles(plan, estado);
  const r = ing.rutas[ruta.id] || ing.rutas.D;
  const res = resultados(estado);
  const cfg = config(plan, estado);
  const sem = resumenSemana(plan, estado, hoy);
  const p = sem.progreso.ingles;
  const lista = plan.listas.find((l) => l.id === 'ingles');
  const items = lista.items.filter((it) => !it.rutas || it.rutas.includes(ruta.id));
  const sig = items.find((it) => !valor(estado, `${lista.clave}:${it.id}`)?.v);
  const ents = entradas(estado);
  const recursosPropios = ents.filter((e) => e.tipo === 'recurso' && e.area === 'ingles');
  const notas = notasPropias(estado, 'ingles', ents);

  return html`
    ${cabecera(area.nombre, { sobre: 'Área', atras: '#/areas', texto: area.texto || area.desc })}

    <section class="ruta ruta-${ruta.id}">
      <div class="ruta-cabeza">
        <span class="ruta-letra" aria-hidden="true">${ruta.id}</span>
        <div>
          <p class="sobre">Tu ruta actual</p>
          <h2>${r.nombre}</h2>
          <p class="ruta-motivo">${ruta.motivo}</p>
        </div>
      </div>
      <p>${r.resumen}</p>
      <ol class="pasos">${r.pasos.map((x) => html`<li>${x}</li>`)}</ol>
      <div class="botones">
        <button class="btn" data-accion="resultado">${icono('mas', 'ico-mini')}Registrar resultado</button>
        ${ing.practica ? enlace(ing.practica.url, ing.practica.texto) : ''}
      </div>
      ${ing.comoElijo ? html`<p class="nota">${ing.comoElijo}</p>` : ''}
    </section>

    ${seccion('Tus resultados', bloqueResultados(ctx, res), { sub: 'Simulacros, diagnósticos, exámenes de clasificación y oficiales.' })}

    ${seccion('Esta semana', html`
      <p class="dato-grande">${horasCortas(p.actual)} <small>de ${horasCortas(p.meta)} de meta</small></p>
      ${barraAvance(p.pct, 'ingles', 'Avance semanal de inglés')}
      <p class="nota">${cfg.clases?.activo ? 'Meta con clases presenciales.' : `Sin clases registradas, la meta es ${horasCortas(plan.metaInglesSinClases)} por semana; sube cuando registras tus clases.`} Puedes ajustarla en Ajustes o en tu revisión del domingo.</p>
      <div class="tabla-scroll"><table class="tabla-rotacion">
        <thead><tr><th>Día</th><th>Bloque</th></tr></thead>
        <tbody>
          ${[1, 2, 3, 4, 5, 6].map((w) => html`<tr><td>${NOMBRE_DIA[w]}</td><td>${ing.habilidades[ing.rotacion[String(w)]]}${cfg.clases?.activo && cfg.clases.dias?.includes(w) ? ' + clase' : ''}</td></tr>`)}
          <tr><td>Domingo</td><td>Descanso</td></tr>
        </tbody>
      </table></div>
      <p class="nota">Además, de lunes a sábado: ${ing.diario.texto.toLowerCase()}.</p>
    `)}

    ${seccion('Tus clases', bloqueClases(cfg), { id: 'clases' })}

    ${seccion('Hitos de inglés', html`<ul class="items">${items.map((it) => filaItem(lista, it, ctx, { destacar: it === sig }))}</ul>`, { sub: `Según tu ruta ${ruta.id}. Se marcan aquí o desde el día que tocan.` })}

    ${seccion('Estrategia de certificación', html`
      <ul class="lista-puntos">${ing.estrategia.map((x) => html`<li>${x}</li>`)}</ul>
      <p class="nota">${ing.equivalencias}</p>
      <div class="tabla-scroll"><table>
        <thead><tr><th>Examen</th><th>Costo</th><th>Nota</th></tr></thead>
        <tbody>${plan.costos.examenes.map((e) => html`<tr><td>${e.concepto}</td><td>US$${e.usd}</td><td>${e.nota || ''}</td></tr>`)}</tbody>
      </table></div>
      ${datosClave(plan, (d) => (ing.datosTemas || []).includes(d.tema))}
    `)}

    ${seccion(ing.institutosTitulo || 'Institutos', html`
      <div class="tarjetas">${plan.institutos.map((i) => html`
        <article class="tarjeta">
          <h3>${i.nombre}</h3>
          <p class="sobre">${i.sede}</p>
          <ul class="lista-puntos">${i.puntos.map((x) => html`<li>${x}</li>`)}</ul>
          ${enlace(i.url, 'Sitio web')}
        </article>`)}
      </div>
      <h3 class="sub-titulo">Preguntas para hacer en cada instituto</h3>
      <ol class="lista-puntos">${plan.preguntas.map((q) => html`<li>${q}</li>`)}</ol>
      <p class="nota">Los precios y horarios cambian: anota lo que te digan en Nutrir (tipo «Dato», área Inglés) para tenerlo a mano.</p>
    `, { sub: ing.institutosSub || '' })}

    ${seccion('Banco de actividades', html`
      ${Object.entries(ing.banco).map(([hab, acts]) => html`
        <details class="plegable-simple" data-id="banco-${hab}">
          <summary>${ing.habilidades[hab]} <small>${acts.length} actividades</small></summary>
          <ul class="lista-puntos">${acts.map((a) => html`<li>${a.texto}${a.url ? html` · ${enlace(a.url)}` : ''}${a.det ? html`<br><small>${a.det}</small>` : ''}</li>`)}</ul>
        </details>`)}
    `, { sub: 'Rumbo rota estas actividades semana a semana. Úsalas también cuando quieras hacer algo extra.' })}

    ${notas ? seccion('Tus notas de inglés', notas) : ''}
    ${seccion('Recursos', listaRecursos(plan, estado, 'ingles', recursosPropios))}
  `;
}

export function escalaDe(r) {
  if (r.examen === 'toefl') return Number(r.total) > 6 ? 'toeflLegado' : 'toefl';
  return r.examen;
}

function bloqueResultados(ctx, res) {
  const { plan } = ctx;
  if (!res.length) {
    return vacio('Aún no registras ningún resultado. Empieza con el Duolingo English Test de práctica (gratis, ~1 hora): con ese dato elijo tu ruta.', html`<button class="btn" data-accion="resultado">Registrar resultado</button>`);
  }
  const min = plan.ingles.minimos;
  const minimos = { det: min.det, ielts: min.ielts, toefl: min.toefl, toeflLegado: min.toeflLegado, pte: min.pte };
  const grupos = {};
  for (const r of res) {
    const e = escalaDe(r);
    if (!ESCALAS_EXAMEN[e] || !Number.isFinite(Number(r.total))) continue;
    (grupos[e] ||= []).push(r);
  }
  return html`
    ${Object.entries(grupos).map(([e, rs]) => html`
      <div class="escala-bloque">
        <p class="escala-titulo">${ESCALAS_EXAMEN[e].nombre}</p>
        ${escalaPuntajes({ ...ESCALAS_EXAMEN[e], etqMinimo: plan.ingles.minimoNota || 'Mínimo requerido', minimo: minimos[e], puntos: rs.map((r) => ({ valor: Number(r.total), etiqueta: `${formatoCorto(r.fecha, true)} (${r.tipo})`, oficial: r.tipo === 'oficial' })) })}
      </div>`)}
    <ul class="resultados">
      ${[...res].reverse().map((r) => html`
        <li>
          <div>
            <p class="res-titulo">${nombreExamen(r.examen)} · <b>${r.total || r.nivel || '—'}</b> ${insignia(r.tipo === 'oficial' ? 'Oficial' : r.tipo === 'clasificacion' ? 'Clasificación' : 'Práctica', r.tipo === 'oficial' ? 'ok' : 'neutra')} ${cumpleMinimo(r, plan.ingles.minimos) ? insignia(`Cumple el ${plan.ingles.minimoEtq || 'mínimo requerido'}`, 'ok', 'check') : ''}</p>
            <p class="res-meta">${formatoCorto(r.fecha, true)}${['L', 'R', 'W', 'S'].some((k) => r[k]) ? ' · ' + ['L', 'R', 'W', 'S'].filter((k) => r[k]).map((k) => `${k} ${r[k]}`).join(' · ') : ''}${r.nivel && r.total ? ' · ' + r.nivel : ''}${r.nota ? ' · ' + r.nota : ''}</p>
          </div>
          <button class="btn-icono" data-accion="borrar" data-clave="${r.clave}" data-confirmar="¿Borrar este resultado?" aria-label="Borrar resultado">${icono('basura')}</button>
        </li>`)}
    </ul>
    <button class="btn btn-sec" data-accion="resultado">${icono('mas', 'ico-mini')}Registrar otro resultado</button>`;
}

function bloqueClases(cfg) {
  const c = cfg.clases;
  if (!c || !c.activo) {
    return vacio('Cuando elijas instituto y horario, regístralo: pongo tus clases en cada día y ajusto el estudio propio para que no se te recargue.', html`<a class="btn" href="#/nutrir/clases">Registrar mis clases</a>`);
  }
  return html`
    <div class="tarjeta">
      <h3>${c.instituto || 'Clases de inglés'}</h3>
      <p>${(c.dias || []).map((w) => CORTO_DIA[w]).join(', ')}${c.hora ? ` · ${c.hora}` : ''} · ${minutosATexto(Number(c.minutos) || 120)}</p>
      <p class="sobre">${c.desde ? `Desde el ${formatoCorto(c.desde)}` : ''}${c.hasta ? ` hasta el ${formatoCorto(c.hasta)}` : ''}</p>
      <a class="btn btn-sec btn-chico" href="#/nutrir/clases">Editar</a>
    </div>`;
}
