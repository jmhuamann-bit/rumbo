/* Contenido de las hojas modales (detalle de tarea, registros y formularios cortos). */
import { html, icono } from './ui.js';
import { minutosATexto, formatoLargo, formatoCorto, sumarDias } from './fechas.js';
import { chipArea, insignia, enlace } from './vistas/comunes.js';
import { CLASES_REGISTRO } from './vistas/vida.js';

export function hojaTarea(t, hoy) {
  const movible = t.origen === 'plan' || t.origen === 'bitacora';
  const manana = sumarDias(t.fecha > hoy ? t.fecha : hoy, 1);
  return html`
    <div class="hoja-tarea">
      <p class="tarea-meta">${chipArea(t.area)}${t.min ? html`<span>${minutosATexto(t.min)}</span>` : ''}<span>${formatoLargo(t.fecha)}</span>${t.origen === 'bitacora' ? insignia('Tuya', 'neutra') : t.origen === 'plan' ? insignia('Del plan', 'neutra') : insignia('Rumbo la eligió', 'neutra')}</p>
      <p class="hoja-texto">${t.texto}</p>
      ${t.det ? html`<p>${t.det}</p>` : ''}
      ${t.unidad?.objetivos ? html`<p class="sub-titulo">Al terminar deberías poder:</p><ul class="lista-puntos">${t.unidad.objetivos.map((o) => html`<li>${o}</li>`)}</ul>` : ''}
      ${t.url ? html`<p>${enlace(t.url, 'Abrir recurso')}</p>` : ''}
      <div class="botones-col">
        <button class="btn" data-accion="marcar" data-clave="${t.clave}" data-fecha="${t.fecha}">${icono('check', 'ico-mini')}${t.derivada ? 'Ir' : t.hecho ? 'Marcar como no hecha' : 'Marcar como hecha'}</button>
        ${!t.derivada ? html`<button class="btn btn-sec" data-accion="fijar" data-fecha="${t.fecha}" data-id="${t.id}">${icono('estrella', 'ico-mini')}${t.fijada ? 'Quitar de lo esencial' : 'Fijar en lo esencial'}</button>` : ''}
        ${movible && !t.hecho ? html`
          <button class="btn btn-sec" data-accion="mover" data-clave="${t.clave}" data-a="${manana}">Mover a ${formatoCorto(manana)}</button>
          <form class="form-linea" data-form="mover">
            <input type="hidden" name="clave" value="${t.clave}">
            <label class="campo-linea"><span>Otra fecha</span><input type="date" name="a" min="${hoy}" value="${manana}" required></label>
            <button class="btn btn-chico btn-sec" type="submit">Mover</button>
          </form>
          <button class="btn-texto" data-accion="descartar" data-clave="${t.clave}">Descartar esta tarea</button>` : ''}
        ${t.lista && !t.hecho ? html`<button class="btn-texto" data-accion="no-aplica" data-clave="${t.clave}">No aplica en mi caso</button>` : ''}
      </div>
      ${!movible && !t.lista && !t.derivada ? html`<p class="nota">Rumbo arma esta tarea según tu ruta y tu semana tipo. Si un día no puedes, no pasa nada: la siguiente vez continúa donde te quedaste.</p>` : ''}
    </div>`;
}

export function hojaRegistro(fecha, plan) {
  return html`
    <form class="formulario form-registro" data-form="registro">
      <div class="campos-2">
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${fecha}" required></label>
        <label class="campo"><span>Área</span><select name="area" data-cambio="area-registro">${plan.areas.map((a) => html`<option value="${a.id}" ${a.id === 'vida' ? 'selected' : ''}>${a.nombre}</option>`)}</select></label>
      </div>
      <fieldset class="campo"><legend>Qué hiciste</legend>
        <div class="chips">${Object.entries(CLASES_REGISTRO).map(([v, n], i) => html`<label class="chip-radio"><input type="radio" name="clase" value="${v}" ${v === 'caminar' ? 'checked' : ''}><span>${n}</span></label>`)}</div>
      </fieldset>
      <div class="campos-2">
        <label class="campo"><span>Minutos</span><input type="number" name="min" min="0" max="600" step="5" value="30" inputmode="numeric"></label>
        <label class="campo campo-km"><span>Kilómetros (opcional)</span><input type="number" name="km" min="0" max="100" step="0.1" inputmode="decimal"></label>
      </div>
      <label class="campo"><span>Nota (opcional)</span><input type="text" name="nota" maxlength="200" placeholder="Ej.: podcast de Planet Money caminando"></label>
      <p class="nota">Cuenta para tu semana. «Amigos o familia» también cuenta para la sugerencia de ver a tus amigos.</p>
      <button class="btn" type="submit">Guardar</button>
    </form>`;
}

export function hojaResultado(hoy) {
  return html`
    <form class="formulario" data-form="resultado">
      <div class="campos-2">
        <label class="campo"><span>Examen</span>
          <select name="examen">
            <option value="det">Duolingo English Test</option>
            <option value="ielts">IELTS Academic</option>
            <option value="toefl">TOEFL iBT</option>
            <option value="pte">PTE Academic</option>
            <option value="colocacion">Examen de clasificación del instituto</option>
            <option value="otro">Otro</option>
          </select>
        </label>
        <label class="campo"><span>Tipo</span>
          <select name="tipo">
            <option value="practica">Práctica o simulacro</option>
            <option value="oficial">Oficial (certificado)</option>
            <option value="clasificacion">Clasificación</option>
          </select>
        </label>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${hoy}" max="${hoy}" required></label>
        <label class="campo"><span>Puntaje total</span><input type="text" name="total" maxlength="10" inputmode="decimal" placeholder="DET 115 · IELTS 6.5 · TOEFL 4.5"></label>
      </div>
      <details class="plegable-simple" data-id="sub-habilidades">
        <summary>Por habilidad (opcional)</summary>
        <div class="campos-4">
          <label class="campo"><span>Listening</span><input type="text" name="L" maxlength="6" inputmode="decimal"></label>
          <label class="campo"><span>Reading</span><input type="text" name="R" maxlength="6" inputmode="decimal"></label>
          <label class="campo"><span>Writing</span><input type="text" name="W" maxlength="6" inputmode="decimal"></label>
          <label class="campo"><span>Speaking</span><input type="text" name="S" maxlength="6" inputmode="decimal"></label>
        </div>
      </details>
      <label class="campo"><span>Nivel (si te dieron uno: A2, B1, B2, C1…)</span><input type="text" name="nivel" maxlength="6" autocapitalize="characters"></label>
      <label class="campo"><span>Nota (opcional)</span><input type="text" name="nota" maxlength="200" placeholder="Ej.: me costó el writing; poco tiempo"></label>
      <p class="nota">Con cada resultado recalculo tu ruta: los bloques de inglés y los hitos cambian desde hoy.</p>
      <button class="btn" type="submit">Guardar resultado</button>
    </form>`;
}

export function hojaCierre(fecha, cie = {}) {
  return html`
    <form class="formulario" data-form="cierre">
      <input type="hidden" name="fecha" value="${fecha}">
      <label class="campo"><span>¿Qué salió bien?</span><textarea name="bien" rows="2" maxlength="400">${cie.bien || ''}</textarea></label>
      <label class="campo"><span>¿Qué estorbó?</span><textarea name="estorbo" rows="2" maxlength="400">${cie.estorbo || ''}</textarea></label>
      <label class="campo"><span>Lo primero de mañana</span><input type="text" name="manana" maxlength="160" value="${cie.manana || ''}"></label>
      <p class="nota">Si «lo primero de mañana» no está en el plan, lo agrego como tarea prioritaria de mañana.</p>
      <label class="campo campo-check"><input type="checkbox" name="crearTarea" ${cie.manana ? '' : 'checked'}><span>Agregarlo a mañana como tarea</span></label>
      <button class="btn" type="submit">Guardar cierre</button>
    </form>`;
}

export function hojaPropuesta(p, plan, metasActuales) {
  const nombre = Object.fromEntries(plan.areas.map((a) => [a.id, a]));
  const fmt = (id, v) => (nombre[id]?.unidad === 'act' ? `${v} act.` : `${Math.round((v / 60) * 10) / 10} h`);
  return html`
    <div class="hoja-propuesta">
      ${p.avisos.length ? html`<ul class="lista-puntos texto-alerta">${p.avisos.map((a) => html`<li>${a}</li>`)}</ul>` : ''}
      ${p.tareas.length ? html`
        <p class="sub-titulo">${p.tareas.length === 1 ? "1 tarea nueva" : `${p.tareas.length} tareas nuevas`}</p>
        <ul class="lista-puntos">${p.tareas.map((t) => html`<li><b>${t.fecha ? formatoCorto(t.fecha) : 'Sin fecha'}</b> · ${nombre[t.area]?.nombre || t.area} · ${t.texto}${t.min ? ` (${t.min} min)` : ''}</li>`)}</ul>` : ''}
      ${Object.keys(p.metas).length ? html`
        <p class="sub-titulo">Metas semanales</p>
        <ul class="lista-puntos">${Object.entries(p.metas).map(([k, v]) => html`<li>${nombre[k]?.nombre}: ${fmt(k, metasActuales[k])} → <b>${fmt(k, v)}</b></li>`)}</ul>` : ''}
      ${p.notas.length ? html`
        <p class="sub-titulo">${p.notas.length === 1 ? "1 nota para tu bitácora" : `${p.notas.length} notas para tu bitácora`}</p>
        <ul class="lista-puntos">${p.notas.map((n) => html`<li>${n}</li>`)}</ul>` : ''}
      ${!p.tareas.length && !Object.keys(p.metas).length && !p.notas.length ? html`<p>La respuesta no trae cambios que aplicar.</p>` : html`
        <div class="botones">
          <button class="btn" data-accion="aplicar-claude">Aplicar cambios</button>
          <button class="btn btn-sec" data-accion="cerrar-hoja">Cancelar</button>
        </div>`}
    </div>`;
}
