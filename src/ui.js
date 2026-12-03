/* Utilidades de interfaz: plantillas seguras (todo se escapa por defecto),
   íconos, avisos y hojas modales. */

const CRUDO = Symbol('crudo');

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function crudo(s) {
  return { [CRUDO]: true, s: String(s ?? '') };
}

function aTexto(v) {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(aTexto).join('');
  if (typeof v === 'object' && v[CRUDO]) return v.s;
  return esc(v);
}

/** Plantilla: html`<p>${texto}</p>` escapa las interpolaciones salvo crudo(). */
export function html(partes, ...valores) {
  let out = '';
  partes.forEach((p, i) => {
    out += p;
    if (i < valores.length) out += aTexto(valores[i]);
  });
  return crudo(out);
}

export function render(el, plantilla) {
  el.innerHTML = aTexto(plantilla);
}

/* ---------- íconos (trazos propios, 24×24) ---------- */
const P = {
  hoy: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  mes: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  areas: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  nutrir: '<path d="M12 21v-8"/><path d="M12 13c0-4 3-7 8-7 0 4-3 7-8 7z"/><path d="M12 15c0-3.3-2.4-6-6.5-6 0 3.3 2.4 6 6.5 6z"/>',
  ajustes: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  ingles: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12z"/><path d="M8.5 10.5h7M8.5 13.5h4.5"/>',
  birrete: '<path d="M2 9l10-5 10 5-10 5-10-5z"/><path d="M6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/><path d="M22 9v6"/>',
  finanzas: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  vida: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/>',
  sistema: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5 5-2z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  cerrar: '<path d="M6 6l12 12M18 6L6 18"/>',
  flecha: '<path d="M9 6l6 6-6 6"/>',
  atras: '<path d="M15 6l-6 6 6 6"/>',
  enlace: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  nube: '<path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 8.5a4.5 4.5 0 0 1-.5 9.5H7z"/>',
  nubeOk: '<path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 8.5a4.5 4.5 0 0 1-.5 9.5H7z"/><path d="M9.5 13l2 2 3.5-3.5"/>',
  nubeNo: '<path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 8.5a4.5 4.5 0 0 1-.5 9.5H7z"/><path d="M4 4l16 16"/>',
  girar: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 3.5V8h4.5"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20.5V16h-4.5"/>',
  alerta: '<path d="M12 3l9.5 17h-19L12 3z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5v.01"/>',
  estrella: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8L12 3.5z"/>',
  lapiz: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/>',
  basura: '<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  descargar: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  luna: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sol: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
  llave: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l2 2M15 8l2 2"/>',
  rayo: '<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/>',
  avion: '<path d="M10.5 13.5L3 11l1.5-1.5 8 .5 5-5c1-1 2.5-1 3 0 .5.5.5 2-.5 3l-5 5 .5 8L14 22.5l-2.5-7.5-3 3V21L7 22l-1-3.5L2.5 17l1-1.5H6l3-3"/>',
  ojo: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};

export function icono(nombre, clase = '') {
  const d = P[nombre] || P.info;
  return crudo(`<svg class="ico ${clase}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`);
}

/* ---------- avisos ---------- */
let zonaAvisos = null;
export function aviso(texto, tipo = 'info', ms = 3200) {
  if (!zonaAvisos) {
    zonaAvisos = document.createElement('div');
    zonaAvisos.className = 'avisos';
    zonaAvisos.setAttribute('role', 'status');
    zonaAvisos.setAttribute('aria-live', 'polite');
    document.body.appendChild(zonaAvisos);
  }
  const el = document.createElement('div');
  el.className = `aviso aviso-${tipo}`;
  el.textContent = texto;
  zonaAvisos.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));
  setTimeout(() => { el.classList.remove('visible'); setTimeout(() => el.remove(), 300); }, ms);
}

/* ---------- hoja modal (abajo en celular, centrada en escritorio) ---------- */
let hojaAbierta = null;
export function abrirHoja(titulo, contenido, { ancho = false, alCerrar } = {}) {
  cerrarHoja();
  const fondo = document.createElement('div');
  fondo.className = 'hoja-fondo';
  fondo.innerHTML = aTexto(html`
    <div class="hoja ${ancho ? 'hoja-ancha' : ''}" role="dialog" aria-modal="true" aria-label="${titulo}">
      <div class="hoja-cabeza">
        <h2>${titulo}</h2>
        <button class="btn-icono" data-accion="cerrar-hoja" aria-label="Cerrar">${icono('cerrar')}</button>
      </div>
      <div class="hoja-cuerpo">${contenido}</div>
    </div>`);
  fondo.addEventListener('click', (e) => { if (e.target === fondo) cerrarHoja(); });
  document.body.appendChild(fondo);
  document.body.classList.add('con-hoja');
  requestAnimationFrame(() => fondo.classList.add('visible'));
  const primero = fondo.querySelector('input:not([type=hidden]), textarea, select');
  if (primero && window.matchMedia('(pointer: fine)').matches) setTimeout(() => primero.focus(), 60);
  hojaAbierta = { fondo, alCerrar };
  return fondo.querySelector('.hoja');
}

export function cerrarHoja() {
  if (!hojaAbierta) return;
  const { fondo, alCerrar } = hojaAbierta;
  hojaAbierta = null;
  fondo.classList.remove('visible');
  document.body.classList.remove('con-hoja');
  setTimeout(() => fondo.remove(), 200);
  if (alCerrar) alCerrar();
}

export function hayHoja() {
  return !!hojaAbierta;
}

/** Lee un formulario a objeto (números como número cuando el input es numérico). */
export function datosFormulario(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.lista) { (out[el.name] ||= []); if (el.checked) out[el.name].push(Number(el.value)); }
      else out[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else if (el.type === 'number' || el.type === 'range') out[el.name] = el.value === '' ? null : Number(el.value);
    else out[el.name] = el.value.trim();
  }
  return out;
}

export function copiarTexto(texto) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(texto);
  const ta = document.createElement('textarea');
  ta.value = texto;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  return Promise.resolve();
}

export function descargarArchivo(nombre, contenido, tipo = 'application/json') {
  const blob = new Blob([contenido], { type: tipo });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

/** Confirmación dentro de la página (el visor de Claude bloquea window.confirm). */
export function confirmar(mensaje, { si = 'Sí', no = 'Cancelar', peligro = false, titulo = 'Confirmar' } = {}) {
  return new Promise((resolver) => {
    let listo = false;
    const fin = (v) => { if (!listo) { listo = true; resolver(v); } };
    const hoja = abrirHoja(titulo, html`
      <p class="confirmar-texto">${mensaje}</p>
      <div class="botones">
        <button type="button" class="btn ${peligro ? 'btn-peligro' : ''}" data-respuesta="si">${si}</button>
        <button type="button" class="btn btn-sec" data-respuesta="no">${no}</button>
      </div>`, { alCerrar: () => fin(false) });
    hoja.addEventListener('click', (e) => {
      const b = e.target.closest('[data-respuesta]');
      if (!b) return;
      fin(b.dataset.respuesta === 'si');
      cerrarHoja();
    });
    // En acciones que borran, el foco empieza en «Cancelar».
    setTimeout(() => hoja.querySelector(`[data-respuesta="${peligro ? 'no' : 'si'}"]`)?.focus(), 60);
  });
}

/** Contenido de una hoja con un texto para copiar a mano (cuando no se puede descargar ni copiar solo). */
export function hojaTexto(texto, nota) {
  return html`
    ${nota ? html`<p class="nota">${nota}</p>` : ''}
    <textarea class="texto-copiable" readonly rows="12" aria-label="Texto para copiar">${texto}</textarea>
    <div class="botones"><button type="button" class="btn" data-accion="copiar-texto">${icono('copiar', 'ico-mini')}Copiar</button></div>`;
}
