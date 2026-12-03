/* Vista de un día (Hoy y cualquier otra fecha). */
import { html, icono } from '../ui.js';
import { construirDia, arrastre, consejos, resumenSemana, valor, pendientesSinFecha, entradas, ORDEN_AREAS } from '../motor.js';
import { formatoLargo, formatoCorto, sumarDias, minutosATexto, horasCortas, semanaISO, lunesDe } from '../fechas.js';
import { filaTarea, chipArea, insignia, AREAS } from './comunes.js';
import { anillo } from '../graficos.js';

const TIPO_MODO = { feriado: 'marca', fiesta: 'marca', viaje: 'marca', domingo: 'neutra' };

export function vistaDia(ctx, iso) {
  const { plan, estado, hoy } = ctx;
  const esHoy = iso === hoy;
  const pasado = iso < hoy;
  const futuro = iso > hoy;
  const dia = construirDia(plan, estado, iso, hoy);
  const { info } = dia;
  const fuera = iso < plan.inicio;

  const intencion = valor(estado, 'rev:' + semanaISO(sumarDias(lunesDe(iso), -1)))?.foco;
  const agenda = entradas(estado).filter((e) => e.tipo === 'evento' && e.fecha === iso);

  const top = dia.prioridades;
  const resto = dia.tareas.filter((t) => !top.includes(t));
  const contables = dia.tareas.filter((t) => !t.opcional);
  const hechas = contables.filter((t) => t.hecho).length;
  const minPlan = contables.reduce((s, t) => s + (t.min || 0), 0);
  const minHecho = contables.filter((t) => t.hecho).reduce((s, t) => s + (t.min || 0), 0);

  const grupos = [...ORDEN_AREAS, 'sistema']
    .map((a) => ({ area: a, tareas: resto.filter((t) => t.area === a) }))
    .filter((g) => g.tareas.length);

  return html`
    <header class="cabecera cabecera-dia">
      <div class="nav-dia">
        <a class="btn-icono" href="#dia-${sumarDias(iso, -1)}" aria-label="Día anterior">${icono('atras')}</a>
        <div class="nav-dia-centro">
          <p class="sobre">${dia.semana.nombre}</p>
          <h1>${esHoy ? 'Hoy · ' : ''}${formatoLargo(iso)}</h1>
          <p class="etiquetas">${insignia(info.etiqueta, TIPO_MODO[info.modo] || 'neutra')}${info.modoMinimo ? insignia('Modo mínimo', 'marca', 'rayo') : ''}</p>
        </div>
        <a class="btn-icono" href="#dia-${sumarDias(iso, 1)}" aria-label="Día siguiente">${icono('flecha')}</a>
      </div>
      ${!esHoy ? html`<p class="centrado"><a class="btn-texto" href="#hoy">${icono('hoy', 'ico-mini')}Volver a hoy</a></p>` : ''}
    </header>

    ${fuera ? html`<p class="banda">Este día es anterior al inicio del plan (${formatoCorto(plan.inicio)}).</p>` : ''}
    ${futuro ? html`<p class="banda">${icono('info', 'ico-mini')}Vista previa: los días futuros se recalculan con lo que vayas marcando y registrando.</p>` : ''}
    ${pasado && !fuera ? html`<p class="banda">${icono('info', 'ico-mini')}Puedes marcar lo que hiciste ese día; cuenta para tus estadísticas.</p>` : ''}

    ${esHoy ? bienvenida(ctx) : ''}

    <section class="foco">
      <p class="foco-texto">${dia.foco}</p>
      ${intencion ? html`<p class="foco-intencion">${icono('estrella', 'ico-mini')}Tu intención de la semana: ${intencion}</p>` : ''}
    </section>

    ${agenda.length ? html`<section class="agenda">${agenda.map((e) => html`<p>${icono('mes', 'ico-mini')}<span>${e.texto}</span>${chipArea(e.area || 'vida')}</p>`)}</section>` : ''}

    ${esHoy ? bloqueConsejos(ctx) : ''}
    ${esHoy ? bloqueCheckin(ctx) : ''}

    ${dia.tareas.length ? html`
      <section class="seccion">
        <div class="seccion-cabeza">
          <div><h2>Lo esencial</h2><p class="seccion-sub">${top.length ? 'Si solo haces esto, el día valió.' : ''}</p></div>
          <span class="contador">${top.filter((t) => t.hecho).length}/${top.length}</span>
        </div>
        <ul class="tareas tareas-top">${top.map((t) => filaTarea(t, iso, ctx))}</ul>
      </section>

      ${grupos.length ? html`
        <section class="seccion">
          <div class="seccion-cabeza">
            <div><h2>También ${esHoy ? 'hoy' : 'este día'}</h2><p class="seccion-sub">En todo el día: ${hechas} de ${contables.length} hechas · ${minutosATexto(minHecho)} de ${minutosATexto(minPlan)}</p></div>
          </div>
          ${grupos.map((g) => html`
            <div class="grupo">
              <h3 class="grupo-titulo"><span class="punto punto-${g.area}" aria-hidden="true"></span>${AREAS[g.area]}</h3>
              <ul class="tareas">${g.tareas.map((t) => filaTarea(t, iso, ctx, { mostrarArea: false }))}</ul>
            </div>`)}
        </section>` : ''}
    ` : html`<section class="seccion"><div class="vacio"><p>${info.modo === 'domingo' ? 'Domingo libre. Nada que hacer: descansar también es avanzar.' : 'Nada planificado para este día.'}</p></div></section>`}

    <div class="acciones-dia">
      <button class="btn btn-sec" data-accion="registro" data-fecha="${iso}">${icono('mas', 'ico-mini')}Registrar algo que hiciste</button>
      ${!pasado && !['viaje', 'fiesta'].includes(info.modo) ? html`<button class="btn btn-sec" data-accion="modo-minimo" data-fecha="${iso}">${icono('rayo', 'ico-mini')}${valor(estado, 'min:' + iso)?.v ? 'Quitar modo mínimo' : 'Activar modo mínimo'}</button>` : ''}
    </div>

    ${esHoy ? bloqueArrastre(ctx) : ''}
    ${esHoy ? bloqueSinFecha(ctx) : ''}
    ${!futuro && !fuera ? bloqueCierre(ctx, iso) : ''}
    ${bloqueSemana(ctx, iso)}
  `;
}

function bienvenida(ctx) {
  if (valor(ctx.estado, 'ocu:bienvenida')?.v) return '';
  return html`
    <section class="bienvenida">
      <h2>Así funciona Rumbo</h2>
      <ol>
        <li><b>Marca</b> lo que haces: se guarda en tu ${ctx.almacen.nombreNube === 'Claude' ? 'cuenta de Claude' : 'GitHub'} y aparece en todos tus dispositivos.</li>
        <li><b>Registra</b> tu diagnóstico de inglés: con ese dato elijo tu ruta y tus bloques.</li>
        <li><b>Nutre</b> el plan con tus clases, viajes, decisiones y datos nuevos: el plan se recalcula.</li>
        <li>Los <b>domingos</b> haces la revisión semanal y ajusto tus metas.</li>
        ${ctx.almacen.enClaude ? html`<li>¿Dudas o cambios grandes? Conversa con tu <b>coach</b> en Nutrir: lee tu avance real y propone ajustes.</li>` : ''}
      </ol>
      <button class="btn btn-chico" data-accion="ocultar" data-clave="ocu:bienvenida">Entendido</button>
    </section>`;
}

function bloqueConsejos(ctx) {
  const { plan, estado, hoy } = ctx;
  const lista = consejos(plan, estado, hoy, new Date())
    .filter((c) => !valor(estado, `ocu:${hoy}:${c.id}`)?.v)
    .sort((a, b) => (a.nivel === 'atencion' ? 0 : 1) - (b.nivel === 'atencion' ? 0 : 1))
    .slice(0, 3);
  if (!lista.length) return '';
  for (const c of lista) ctx.consejos.set(c.id, c);
  const ico = { atencion: 'alerta', bien: 'estrella', info: 'info' };
  return html`
    <section class="consejos" aria-label="Sugerencias de Rumbo">
      ${lista.map((c) => html`
        <div class="consejo consejo-${c.nivel}">
          ${icono(ico[c.nivel] || 'info')}
          <div class="consejo-cuerpo">
            <p>${c.texto}</p>
            <div class="consejo-acciones">
              ${c.accion?.ir ? html`<a class="btn btn-chico" href="${c.accion.ir}">${c.accion.etiqueta}</a>` : ''}
              ${c.accion?.hacer ? html`<button class="btn btn-chico" data-accion="consejo" data-id="${c.id}">${c.accion.etiqueta}</button>` : ''}
              <button class="btn-texto" data-accion="ocultar" data-clave="ocu:${hoy}:${c.id}">Ocultar hoy</button>
            </div>
          </div>
        </div>`)}
    </section>`;
}

const ESCALAS = {
  energia: { titulo: 'Energía', valores: [1, 2, 3, 4, 5], etq: (v) => String(v), extremos: ['baja', 'alta'] },
  sueno: { titulo: 'Sueño', valores: [5, 6, 7, 8, 9], etq: (v) => (v === 5 ? '≤5 h' : v === 9 ? '9+ h' : `${v} h`) },
  animo: { titulo: 'Ánimo', valores: [1, 2, 3, 4, 5], etq: (v) => String(v), extremos: ['bajo', 'alto'] },
};

function bloqueCheckin(ctx) {
  const { estado, hoy } = ctx;
  const cin = valor(estado, 'cin:' + hoy) || {};
  const completo = ['energia', 'sueno', 'animo'].every((k) => cin[k] !== undefined);
  if (completo && !ctx.ui.editarCheckin) {
    return html`
      <section class="checkin checkin-listo">
        <p>${icono('check', 'ico-mini')}Check-in: energía ${cin.energia}/5 · sueño ${ESCALAS.sueno.etq(cin.sueno)} · ánimo ${cin.animo}/5</p>
        <button class="btn-texto" data-accion="editar-checkin">Editar</button>
      </section>`;
  }
  return html`
    <section class="checkin" aria-label="Check-in del día">
      <h2>¿Cómo amaneciste?</h2>
      <p class="seccion-sub">10 segundos. Si tu energía o tu sueño vienen bajos, te propongo un día más ligero.</p>
      ${Object.entries(ESCALAS).map(([campo, e]) => html`
        <div class="fila-chips" role="group" aria-label="${e.titulo}">
          <span class="fila-chips-titulo">${e.titulo}${e.extremos ? html`<small>1 ${e.extremos[0]} · 5 ${e.extremos[1]}</small>` : ''}</span>
          <div class="chips">
            ${e.valores.map((v) => html`<button class="chip ${cin[campo] === v ? 'activo' : ''}" aria-pressed="${cin[campo] === v ? 'true' : 'false'}" data-accion="checkin" data-campo="${campo}" data-valor="${v}">${e.etq(v)}</button>`)}
          </div>
        </div>`)}
    </section>`;
}

function bloqueArrastre(ctx) {
  const { plan, estado, hoy } = ctx;
  const lista = arrastre(plan, estado, hoy, 10);
  if (!lista.length) return '';
  return html`
    <section class="seccion">
      <div class="seccion-cabeza"><div><h2>Quedó pendiente</h2><p class="seccion-sub">Tareas de días anteriores. Pásalas a hoy, a otro día o descártalas sin culpa.</p></div></div>
      <ul class="tareas">
        ${lista.map((t) => {
          ctx.tareas.set(`${t.fecha}|${t.clave}`, t);
          return html`
            <li class="tarea tarea-arrastre">
              <button class="check" data-accion="marcar" data-clave="${t.clave}" data-fecha="${t.fecha}" data-hoy="1" aria-pressed="false" aria-label="Marcar como hecha: ${t.texto}">${icono('check')}</button>
              <div class="tarea-cuerpo">
                <span class="tarea-texto">${t.texto}</span>
                <span class="tarea-meta">${chipArea(t.area)}<span>Del ${formatoCorto(t.fecha)}</span></span>
                <span class="tarea-botones">
                  <button class="btn btn-chico" data-accion="mover" data-clave="${t.clave}" data-fecha="${t.fecha}" data-a="${hoy}">Pasar a hoy</button>
                  <button class="btn btn-chico btn-sec" data-accion="tarea" data-clave="${t.clave}" data-fecha="${t.fecha}">Otra fecha</button>
                  <button class="btn-texto" data-accion="descartar" data-clave="${t.clave}">Descartar</button>
                </span>
              </div>
            </li>`;
        })}
      </ul>
    </section>`;
}

function bloqueSinFecha(ctx) {
  const { estado, hoy } = ctx;
  const lista = pendientesSinFecha(estado);
  if (!lista.length) return '';
  return html`
    <details class="seccion plegable" data-id="sin-fecha">
      <summary><h2>Tus pendientes sin fecha <span class="contador">${lista.length}</span></h2></summary>
      <ul class="tareas">
        ${lista.map((t) => {
          ctx.tareas.set(`${hoy}|${t.clave}`, { ...t, fecha: hoy });
          return html`
            <li class="tarea">
              <button class="check" data-accion="marcar" data-clave="${t.clave}" data-fecha="${hoy}" aria-pressed="false" aria-label="Marcar como hecha: ${t.texto}">${icono('check')}</button>
              <div class="tarea-cuerpo">
                <span class="tarea-texto">${t.texto}</span>
                <span class="tarea-meta">${chipArea(t.area)}${t.min ? html`<span>${minutosATexto(t.min)}</span>` : ''}</span>
                <span class="tarea-botones"><button class="btn btn-chico" data-accion="mover" data-clave="${t.clave}" data-a="${hoy}">Hacer hoy</button></span>
              </div>
            </li>`;
        })}
      </ul>
    </details>`;
}

function bloqueCierre(ctx, iso) {
  const cie = valor(ctx.estado, 'cie:' + iso);
  if (cie) {
    return html`
      <section class="seccion cierre cierre-listo">
        <div class="seccion-cabeza"><div><h2>Cierre del día</h2></div><button class="btn-texto" data-accion="cierre" data-fecha="${iso}">Editar</button></div>
        ${cie.bien ? html`<p><b>Salió bien:</b> ${cie.bien}</p>` : ''}
        ${cie.estorbo ? html`<p><b>Estorbó:</b> ${cie.estorbo}</p>` : ''}
        ${cie.manana ? html`<p><b>Lo primero de mañana:</b> ${cie.manana}</p>` : ''}
      </section>`;
  }
  return html`
    <section class="seccion cierre">
      <div class="seccion-cabeza"><div><h2>Cierre del día</h2><p class="seccion-sub">5 minutos antes de dormir: qué salió bien, qué estorbó y lo primero de mañana.</p></div></div>
      <button class="btn" data-accion="cierre" data-fecha="${iso}">Cerrar el día</button>
    </section>`;
}

function bloqueSemana(ctx, iso) {
  const { plan, estado } = ctx;
  const r = resumenSemana(plan, estado, iso);
  const fmt = (a, p) => (p.unidad === 'act' ? `${p.actual} de ${p.meta} act.` : `${horasCortas(p.actual)} de ${horasCortas(p.meta)}`);
  const reglaOk = Object.values(r.regla).every(Boolean);
  return html`
    <section class="seccion">
      <div class="seccion-cabeza">
        <div><h2>Tu semana</h2><p class="seccion-sub">Del ${formatoCorto(r.lunes)} al ${formatoCorto(r.domingo)} · metas orientativas</p></div>
        <a class="btn-texto" href="#mes">Ver el mes</a>
      </div>
      <div class="anillos">
        ${plan.areas.map((a) => anillo(a.id, r.progreso[a.id].pct, a.corto || a.nombre, fmt(a.id, r.progreso[a.id])))}
      </div>
      <p class="regla ${reglaOk ? 'regla-ok' : ''}">
        ${icono(reglaOk ? 'check' : 'info', 'ico-mini')}
        ${reglaOk ? 'Regla semanal cumplida: inglés, finanzas y vida.' : html`Regla semanal: ${['ingles', 'finanzas', 'vida'].map((a) => html`<span class="regla-item ${r.regla[a] ? 'ok' : ''}">${AREAS[a]} ${r.regla[a] ? '✓' : '·'}</span>`)}`}
      </p>
    </section>`;
}
