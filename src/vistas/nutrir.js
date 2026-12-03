/* Nutrir: todo lo que agregas aquí cambia el plan. */
import { html, icono, crudo } from '../ui.js';
import { valor, entradas, config, resumenSemana } from '../motor.js';
import { SUGERENCIAS, separarRespuesta, formatearCoach, resumenPropuesta } from '../coach.js';
import { formatoCorto, semanaISO, horasCortas, lunesDe, sumarDias } from '../fechas.js';
import { cabecera, seccion, insignia, chipArea, enlace, vacio, AREAS } from './comunes.js';

export const TIPOS = [
  { id: 'tarea', nombre: 'Tarea', ayuda: 'Aparece en el día que elijas. Sin fecha, queda en tus pendientes de Hoy.' },
  { id: 'evento', nombre: 'Evento', ayuda: 'Algo con fecha: un examen reservado, una cita, un cumpleaños. Aparece en la agenda de ese día.' },
  { id: 'viaje', nombre: 'Viaje', ayuda: 'Esos días pasan a modo viaje: 30 minutos de inglés y lo urgente. Nada que compensar.' },
  { id: 'decision', nombre: 'Decisión', ayuda: 'Qué decidiste y por qué. Queda en tu bitácora, en el área y en el resumen para Claude.' },
  { id: 'info', nombre: 'Dato', ayuda: 'Información nueva: precios, horarios, requisitos. Aparece en el área.' },
  { id: 'recurso', nombre: 'Recurso', ayuda: 'Un enlace útil. Aparece en los recursos del área.' },
  { id: 'logro', nombre: 'Logro', ayuda: 'Algo que lograste. Aparece en tu balance del mes.' },
  { id: 'nota', nombre: 'Nota', ayuda: 'Cualquier otra cosa que quieras recordar.' },
];
const NOMBRE_TIPO = Object.fromEntries(TIPOS.map((t) => [t.id, t.nombre]).concat([['deseo', 'Deseo']]));
const DIAS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb']];

export function vistaNutrir(ctx) {
  const { plan, estado, hoy } = ctx;
  const ents = entradas(estado);
  const filtro = ctx.ui.filtroBitacora || 'todas';
  const visibles = filtro === 'todas' ? ents : ents.filter((e) => e.tipo === filtro);
  const tiposUsados = [...new Set(ents.map((e) => e.tipo))];

  return html`
    ${cabecera('Nutrir', { sobre: 'Retroalimentación', texto: 'Todo lo que agregas aquí cambia tu plan: tareas que aparecen en su día, viajes que activan el modo viaje, clases que reorganizan tu inglés y revisiones que ajustan tus metas.' })}

    ${seccion('Agregar', formEntrada(plan, hoy), { id: 'agregar' })}
    ${seccion('Revisión semanal', formRevision(ctx), { id: 'revision', sub: 'Los domingos, 15 minutos. Con esto ajusto tus metas de la próxima semana.' })}
    ${seccion('Clases de inglés', formClases(ctx), { id: 'clases', sub: 'Con tu horario, las clases aparecen en cada día y el estudio propio se acorta.' })}
    ${ctx.almacen.enClaude
      ? seccion('Tu coach: Claude', bloqueCoach(ctx), { id: 'claude', sub: 'Conversa sobre tu avance real. Si propone cambios, los revisas y los aplicas con un toque.' })
      : seccion('Retroalimentar con Claude', bloqueClaude(), { id: 'claude', sub: 'Para ajustes grandes: Claude lee tu avance real y propone cambios que importas aquí.' })}

    ${seccion('Bitácora', html`
      ${ents.length ? html`
        <div class="chips chips-scroll" role="group" aria-label="Filtrar bitácora">
          ${['todas', ...tiposUsados].map((t) => html`<button class="chip ${filtro === t ? 'activo' : ''}" aria-pressed="${filtro === t ? 'true' : 'false'}" data-accion="filtro-bitacora" data-valor="${t}">${t === 'todas' ? 'Todas' : NOMBRE_TIPO[t] || t}</button>`)}
        </div>
        <ul class="bitacora">${visibles.map((e) => filaEntrada(estado, e))}</ul>` : vacio('Aún no agregas nada. Lo primero: registra el instituto que elijas y tus clases.')}
    `, { sub: 'Todo lo que agregaste, lo más reciente primero.' })}
  `;
}

function filaEntrada(estado, e) {
  const fechas = e.tipo === 'viaje' ? `${formatoCorto(e.desde)} – ${formatoCorto(e.hasta || e.desde)}` : e.fecha ? formatoCorto(e.fecha, true) : '';
  const hecha = e.tipo === 'tarea' && valor(estado, 'chk:ent:' + e.id)?.v;
  return html`
    <li class="${hecha ? 'hecha' : ''}">
      <div class="bit-cuerpo">
        <p class="bit-meta">${insignia(NOMBRE_TIPO[e.tipo] || e.tipo, 'neutra')}${e.area && e.tipo !== 'viaje' ? chipArea(e.area) : ''}${fechas ? html`<span>${fechas}</span>` : ''}${e.autor === 'claude' ? insignia('De Claude', 'marca') : ''}${hecha ? insignia('Hecha', 'ok', 'check') : ''}</p>
        <p class="bit-texto">${e.texto}</p>
        ${e.det ? html`<p class="bit-det">${e.det}</p>` : ''}
        ${e.url ? html`<p>${enlace(e.url)}</p>` : ''}
      </div>
      <button class="btn-icono" data-accion="borrar" data-clave="${e.clave}" data-confirmar="¿Borrar esta entrada de la bitácora?" aria-label="Borrar entrada">${icono('basura')}</button>
    </li>`;
}

function formEntrada(plan, hoy) {
  const areas = plan.areas.map((a) => html`<option value="${a.id}">${a.nombre}</option>`);
  return html`
    <form class="formulario form-entrada" data-form="entrada">
      <div class="chips chips-tipo" role="radiogroup" aria-label="Tipo">
        ${TIPOS.map((t, i) => html`<label class="chip-radio"><input type="radio" name="tipo" value="${t.id}" ${i === 0 ? 'checked' : ''}><span>${t.nombre}</span></label>`)}
      </div>
      ${TIPOS.map((t) => html`<p class="ayuda-tipo" data-tipo="${t.id}">${t.ayuda}</p>`)}
      <label class="campo"><span>Qué</span><textarea name="texto" rows="2" maxlength="400" required placeholder="Escribe en una línea"></textarea></label>
      <div class="campos-2">
        <label class="campo" data-para="tarea evento decision info recurso logro nota"><span>Área</span><select name="area">${areas}</select></label>
        <label class="campo" data-para="tarea evento logro"><span>Fecha</span><input type="date" name="fecha" value="${hoy}"></label>
        <label class="campo" data-para="viaje"><span>Desde</span><input type="date" name="desde" value="${hoy}"></label>
        <label class="campo" data-para="viaje"><span>Hasta</span><input type="date" name="hasta" value="${hoy}"></label>
        <label class="campo" data-para="tarea"><span>Minutos</span><input type="number" name="min" min="0" max="600" step="5" value="30" inputmode="numeric"></label>
        <label class="campo" data-para="tarea"><span>Prioridad</span><select name="prio"><option value="1">Alta (entra en lo esencial)</option><option value="2" selected>Normal</option><option value="3">Baja</option></select></label>
        <label class="campo" data-para="recurso info"><span>Enlace</span><input type="url" name="url" placeholder="https://…" inputmode="url"></label>
      </div>
      <label class="campo" data-para="tarea decision info nota"><span>Detalle (opcional)</span><textarea name="det" rows="2" maxlength="800"></textarea></label>
      <label class="campo campo-check" data-para="tarea"><input type="checkbox" name="sinFecha"><span>Sin fecha (queda en tus pendientes)</span></label>
      <button class="btn" type="submit">${icono('mas', 'ico-mini')}Agregar</button>
    </form>`;
}

function formRevision(ctx) {
  const { plan, estado, hoy } = ctx;
  const sem = semanaISO(hoy);
  const rev = valor(estado, 'rev:' + sem) || {};
  const r = resumenSemana(plan, estado, hoy);
  const metas = config(plan, estado).metas;
  const previas = Object.entries(estado.items || {})
    .filter(([k, v]) => k.startsWith('rev:') && !v.del && k !== 'rev:' + sem)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 6);
  const campoMeta = (id, etq, esAct) => html`<label class="campo"><span>${etq}</span><input type="number" name="meta_${id}" min="0" step="${esAct ? 1 : 0.5}" value="${esAct ? metas[id] : Math.round((metas[id] / 60) * 10) / 10}" inputmode="decimal"></label>`;
  return html`
    <div class="stats stats-mini">
      ${plan.areas.map((a) => html`<div class="stat"><span class="stat-valor">${a.unidad === 'act' ? r.progreso[a.id].actual : horasCortas(r.progreso[a.id].actual)}</span><span class="stat-etq">${a.nombre}</span><span class="stat-det">meta ${a.unidad === 'act' ? r.progreso[a.id].meta + ' act.' : horasCortas(r.progreso[a.id].meta)}</span></div>`)}
    </div>
    <form class="formulario" data-form="revision">
      <input type="hidden" name="semana" value="${sem}">
      <label class="campo"><span>¿Qué salió bien esta semana?</span><textarea name="bien" rows="2" maxlength="600">${rev.bien || ''}</textarea></label>
      <label class="campo"><span>¿Qué no salió o qué estorbó?</span><textarea name="mal" rows="2" maxlength="600">${rev.mal || ''}</textarea></label>
      <label class="campo"><span>¿Qué cambias la próxima semana?</span><textarea name="cambio" rows="2" maxlength="600">${rev.cambio || ''}</textarea></label>
      <label class="campo"><span>Tu intención para la próxima semana (una frase)</span><input type="text" name="foco" maxlength="140" value="${rev.foco || ''}" placeholder="Ej.: hablar inglés todos los días aunque sea 10 minutos"></label>
      <p class="sub-titulo">Metas de la próxima semana</p>
      <div class="campos-2">
        ${plan.areas.map((a) => campoMeta(a.id, `${a.nombre} (${a.unidad === 'act' ? 'actividades' : 'horas'})`, a.unidad === 'act'))}
      </div>
      <button class="btn" type="submit">${rev.t ? 'Actualizar revisión' : 'Guardar revisión'}</button>
    </form>
    ${previas.length ? html`
      <details class="plegable-simple" data-id="revisiones">
        <summary>Revisiones anteriores <small>${previas.length}</small></summary>
        ${previas.map(([k, v]) => html`<div class="rev-previa"><p class="sobre">Semana del ${formatoCorto(lunesDe(fechaDeSemana(k.slice(4))))}</p>${v.bien ? html`<p><b>Bien:</b> ${v.bien}</p>` : ''}${v.mal ? html`<p><b>Estorbó:</b> ${v.mal}</p>` : ''}${v.cambio ? html`<p><b>Cambio:</b> ${v.cambio}</p>` : ''}${v.foco ? html`<p><b>Intención:</b> ${v.foco}</p>` : ''}</div>`)}
      </details>` : ''}`;
}

/** Fecha (jueves) de una semana ISO "AAAA-Www". */
export function fechaDeSemana(sem) {
  const [a, w] = sem.split('-W').map(Number);
  const d = new Date(a, 0, 4, 12);
  const dia = d.getDay() || 7;
  d.setDate(d.getDate() - dia + 1 + (w - 1) * 7 + 3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formClases(ctx) {
  const { plan, estado, hoy } = ctx;
  const c = config(plan, estado).clases || {};
  const dias = c.dias || [1, 2, 3, 4, 5];
  return html`
    <form class="formulario" data-form="clases">
      <label class="campo campo-check"><input type="checkbox" name="activo" ${c.activo !== false ? 'checked' : ''}><span>Estoy llevando clases presenciales</span></label>
      <div class="campos-2">
        <label class="campo"><span>Instituto</span><input type="text" name="instituto" list="lista-institutos" maxlength="60" value="${c.instituto || ''}" placeholder="Ej.: Idiomas PUCP"></label>
        <label class="campo"><span>Hora de inicio</span><input type="time" name="hora" value="${c.hora || ''}"></label>
        <label class="campo"><span>Duración (minutos)</span><input type="number" name="minutos" min="30" max="360" step="15" value="${c.minutos || 120}" inputmode="numeric"></label>
        <label class="campo"><span>Desde</span><input type="date" name="desde" value="${c.desde || hoy}"></label>
        <label class="campo"><span>Hasta (opcional)</span><input type="date" name="hasta" value="${c.hasta || ''}"></label>
      </div>
      <datalist id="lista-institutos">${plan.institutos.map((i) => html`<option value="${i.nombre}"></option>`)}</datalist>
      <fieldset class="campo"><legend>Días de clase</legend>
        <div class="chips">${DIAS.map(([w, n]) => html`<label class="chip-radio"><input type="checkbox" name="dias" value="${w}" data-lista="1" ${dias.includes(w) ? 'checked' : ''}><span>${n}</span></label>`)}</div>
      </fieldset>
      <button class="btn" type="submit">Guardar clases</button>
      ${c.activo ? html`<button class="btn btn-sec" type="button" data-accion="quitar-clases">Ya no llevo clases</button>` : ''}
    </form>`;
}

function bloqueCoach(ctx) {
  const { almacen } = ctx;
  const c = ctx.ui.coach;
  if (!almacen.sample) {
    if (!almacen.sampleListo) return html`<p class="nota">${icono('girar', 'ico-mini girando')}Conectando con Claude…</p>`;
    return html`
      <p class="nota">El coach no está disponible en esta vista. Puedes conversar con Claude en un chat aparte:</p>
      ${bloqueClaude()}`;
  }
  return html`
    <div class="coach">
      ${c.mensajes.length
        ? html`<ol class="coach-chat">${c.mensajes.map((m, i) => burbuja(m, i))}</ol>`
        : html`
          <p class="nota">Claude lee tu avance de las últimas dos semanas, tus metas, resultados y bitácora, y te responde aquí mismo.</p>
          <div class="chips coach-sugerencias">${SUGERENCIAS.map((s) => html`<button type="button" class="chip" data-accion="coach-sugerencia" data-texto="${s}">${s}</button>`)}</div>`}
      ${c.error ? html`<p class="texto-alerta" role="alert">${c.error}</p>` : ''}
      <form class="formulario coach-form" data-form="coach">
        <label class="campo"><span>${c.mensajes.length ? 'Responder' : 'Tu mensaje'}</span><textarea name="texto" rows="3" maxlength="2000" required placeholder="Cuéntale cómo te fue o qué quieres cambiar"></textarea></label>
        <div class="botones">
          ${c.pensando
            ? html`<button type="button" class="btn btn-sec" data-accion="coach-detener">Detener</button>`
            : html`<button class="btn" type="submit">Enviar a Claude</button>`}
          ${c.mensajes.length && !c.pensando ? html`<button type="button" class="btn btn-sec" data-accion="coach-nueva">Nueva conversación</button>` : ''}
        </div>
      </form>
      <details class="plegable-simple" data-id="coach-manual">
        <summary>Prefiero conversar en un chat aparte</summary>
        ${bloqueClaude()}
      </details>
    </div>`;
}

function burbuja(m, i) {
  if (m.rol === 'tu') {
    return html`<li class="coach-msg coach-tu"><p class="coach-quien">Tú</p><div class="coach-texto">${crudo(formatearCoach(m.texto))}</div></li>`;
  }
  const { visible } = separarRespuesta(m.texto);
  const cuerpo = crudo(formatearCoach(visible) || (m.escribiendo ? '<p>Pensando…</p>' : ''));
  return html`
    <li class="coach-msg coach-claude">
      <p class="coach-quien">Claude</p>
      ${m.escribiendo ? html`<div class="coach-texto" data-coach-vivo aria-busy="true">${cuerpo}</div>` : html`<div class="coach-texto">${cuerpo}</div>`}
      ${m.cortada ? html`<p class="nota">Respuesta incompleta.</p>` : ''}
      ${m.propuesta ? html`<div class="coach-propuesta">${m.aplicada
        ? insignia('Cambios aplicados', 'ok', 'check')
        : html`<button type="button" class="btn btn-chico" data-accion="coach-revisar" data-i="${i}">Revisar cambios propuestos (${resumenPropuesta(m.propuesta)})</button>`}</div>` : ''}
    </li>`;
}

function bloqueClaude() {
  return html`
    <ol class="pasos-claude">
      <li>
        <p><b>Exporta tu avance.</b> Copia un resumen con tus últimas 2 semanas, resultados, metas y bitácora, junto con las instrucciones para Claude.</p>
        <div class="botones">
          <button class="btn" data-accion="exportar-claude">${icono('copiar', 'ico-mini')}Copiar resumen</button>
          <button class="btn btn-sec" data-accion="descargar-claude">${icono('descargar', 'ico-mini')}Descargar .md</button>
        </div>
      </li>
      <li><p><b>Pégalo en Claude</b> (claude.ai o la app) y conversa: qué te costó, qué cambió, qué quieres priorizar.</p></li>
      <li>
        <p><b>Pega aquí su respuesta.</b> Rumbo toma el bloque JSON del final, te muestra qué cambiará y lo aplicas con un toque.</p>
        <form class="formulario" data-form="importar-claude">
          <label class="campo"><span>Respuesta de Claude</span><textarea name="texto" rows="5" required placeholder='{"tareas":[…],"metas":{…},"notas":[…]}'></textarea></label>
          <button class="btn" type="submit">Revisar cambios</button>
        </form>
      </li>
    </ol>
    <p class="nota">Para cambios de fondo en el plan (fechas oficiales nuevas, otras fases u otro temario), pídeselo a Claude Code: el plan vive en tu repositorio privado <b>rumbo-datos</b> (archivo fuente/construir-plan.mjs) y la app lo toma sola.</p>`;
}
