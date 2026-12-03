/* Vida: correr, caminar, amigos, descanso, reinicio y deseos de vacaciones. */
import { html, icono } from '../ui.js';
import { valor, config, resumenSemana, registros, entradas, hecho } from '../motor.js';
import { formatoCorto, sumarDias, minutosATexto } from '../fechas.js';
import { cabecera, seccion, filaItem, insignia, stat, vacio, AREAS } from './comunes.js';
import { barraAvance } from '../graficos.js';

const DIAS = { 1: 'lun', 2: 'mar', 3: 'mié', 4: 'jue', 5: 'vie', 6: 'sáb', 7: 'dom' };
export const CLASES_REGISTRO = { estudio: 'Estudio', clase: 'Clase', correr: 'Correr', caminar: 'Caminar', fuerza: 'Fuerza', social: 'Amigos o familia', descanso: 'Descanso', otro: 'Otro' };

export function vistaVida(ctx) {
  const { plan, estado, hoy } = ctx;
  const cfg = config(plan, estado);
  const v = plan.vida;
  const sem = resumenSemana(plan, estado, hoy);
  const pv = sem.progreso.vida;
  const sesiones = v.running[cfg.nivelRunning] || v.running.cero;
  const corridas = Object.entries(estado.items || {})
    .filter(([k, it]) => !it.del && it.v && k.startsWith('chk:') && k.endsWith(':correr'))
    .map(([k, it]) => ({ clave: k, ...it }))
    .sort((a, b) => (a.f < b.f ? 1 : -1));
  const sig = sesiones[corridas.length];
  const cins = [];
  for (let i = 0; i < 7; i++) { const c = valor(estado, 'cin:' + sumarDias(hoy, -i)); if (c) cins.push(c); }
  const prom = (k) => { const xs = cins.map((c) => Number(c[k])).filter(Number.isFinite); return xs.length ? Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 10) / 10 : null; };
  const reinicio = plan.listas.find((l) => l.id === 'reinicio');
  const ents = entradas(estado);
  const deseosPropios = ents.filter((e) => e.tipo === 'deseo');
  const logs = registros(estado).slice(0, 15);

  return html`
    ${cabecera('Vida', { sobre: 'Área', atras: '#/areas', texto: 'Vacaciones de verdad: moverte, ver a tus amigos, descansar y ordenar tu vida. También es parte del plan, no un premio.' })}

    <div class="stats">
      ${stat(`${pv.actual}/${pv.meta}`, 'actividades esta semana')}
      ${stat(prom('energia') ?? '—', 'energía (7 días)', cins.length ? `${cins.length} check-ins` : 'Haz tu check-in en Hoy')}
      ${stat(prom('sueno') === null ? '—' : `${prom('sueno')} h`, 'sueño promedio', `meta ${cfg.suenoMeta} h`)}
    </div>

    ${seccion('Correr', html`
      <div class="chips" role="group" aria-label="Plan de running">
        <button class="chip ${cfg.nivelRunning === 'cero' ? 'activo' : ''}" aria-pressed="${cfg.nivelRunning === 'cero' ? 'true' : 'false'}" data-accion="ajuste" data-clave="ctx:nivelRunning" data-valor="cero">Desde cero (24 sesiones)</button>
        <button class="chip ${cfg.nivelRunning === 'base' ? 'activo' : ''}" aria-pressed="${cfg.nivelRunning === 'base' ? 'true' : 'false'}" data-accion="ajuste" data-clave="ctx:nivelRunning" data-valor="base">Ya corro (12 sesiones)</button>
      </div>
      <p class="dato-grande">${Math.min(corridas.length, sesiones.length)} <small>de ${sesiones.length} sesiones</small></p>
      ${barraAvance(Math.min(1, corridas.length / sesiones.length), 'vida', 'Avance del plan de running')}
      <p class="nota">${sig ? html`<b>Próxima sesión:</b> ${sig.texto} (${minutosATexto(sig.min)}). ${sig.det || ''}` : html`<b>Plan completo.</b> ${v.mantenimiento.det}`}</p>
      <p class="nota">Días de correr: ${cfg.diasCorrer.map((w) => DIAS[w]).join(', ')} · fuerza: ${cfg.diasFuerza.map((w) => DIAS[w]).join(', ')} · amigos: ${cfg.diasSocial.map((w) => DIAS[w]).join(', ')}. Cámbialos en <a href="#/ajustes">Ajustes</a>.</p>
      ${corridas.length ? html`<details class="plegable-simple" data-id="corridas"><summary>Tus salidas <small>${corridas.length}</small></summary><ul class="lista-puntos">${corridas.map((c) => html`<li>${formatoCorto(c.f)}${c.m ? ` · ${minutosATexto(c.m)}` : ''}</li>`)}</ul></details>` : ''}
    `, { sub: 'Del trote con pausas a 30 minutos continuos, 3 veces por semana.' })}

    ${seccion('Reinicio de vacaciones', html`<ul class="items">${reinicio.items.map((it) => filaItem(reinicio, it, ctx))}</ul>`, { sub: 'Ordenar tu espacio, tu plata y tu salud. Uno por día, de lunes a sábado.' })}

    ${seccion('Deseos de vacaciones', html`
      <ul class="items">
        ${v.deseos.map((d, i) => filaDeseo(estado, `des:${i}`, d))}
        ${deseosPropios.map((e) => filaDeseo(estado, `chk:ent:${e.id}`, e.texto, e.clave))}
      </ul>
      <form class="form-linea" data-form="deseo">
        <input type="text" name="texto" maxlength="120" required placeholder="Agregar un deseo" aria-label="Nuevo deseo">
        <button class="btn btn-chico" type="submit">Agregar</button>
      </form>
    `, { sub: 'Cosas que quieres hacer antes de que acaben las vacaciones. Cada una cuenta como actividad de vida.' })}

    ${seccion('Lo que registraste', logs.length ? html`
      <ul class="resultados">${logs.map((l) => html`
        <li>
          <div>
            <p class="res-titulo">${CLASES_REGISTRO[l.clase] || l.clase || 'Registro'} ${l.min ? html`· ${minutosATexto(l.min)}` : ''}${l.km ? html` · ${l.km} km` : ''}</p>
            <p class="res-meta">${formatoCorto(l.fecha)} · ${AREAS[l.area] || l.area}${l.nota ? ' · ' + l.nota : ''}</p>
          </div>
          <button class="btn-icono" data-accion="borrar" data-clave="${l.clave}" data-confirmar="¿Borrar este registro?" aria-label="Borrar registro">${icono('basura')}</button>
        </li>`)}</ul>` : vacio('Usa el botón + para registrar lo que hiciste fuera del plan: una caminata, una salida con amigos, una clase extra.'), { sub: 'Registros rápidos de todas las áreas.' })}
  `;
}

function filaDeseo(estado, clave, texto, claveEntrada) {
  const ok = hecho(estado, clave);
  return html`
    <li class="item ${ok ? 'hecha' : ''}">
      <button class="check" data-accion="deseo" data-clave="${clave}" aria-pressed="${ok ? 'true' : 'false'}" aria-label="${ok ? 'Desmarcar' : 'Marcar como cumplido'}: ${texto}">${icono('check')}</button>
      <div class="item-cuerpo"><p class="item-texto">${texto}</p>${ok ? html`<p class="item-meta">Cumplido el ${formatoCorto(valor(estado, clave).f)}</p>` : ''}</div>
      ${claveEntrada ? html`<button class="btn-icono" data-accion="borrar" data-clave="${claveEntrada}" data-confirmar="¿Quitar este deseo?" aria-label="Quitar deseo">${icono('basura')}</button>` : ''}
    </li>`;
}
