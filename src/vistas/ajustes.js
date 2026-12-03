/* Ajustes y pantalla de conexión. */
import { html, icono } from '../ui.js';
import { config } from '../motor.js';
import { REPO } from '../almacen.js';
import { cabecera, seccion, enlace } from './comunes.js';

const DIAS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [7, 'Dom']];

export const URL_LLAVE = 'https://github.com/settings/personal-access-tokens/new?name=Rumbo&description=' +
  encodeURIComponent('Rumbo: leer y guardar mi avance en rumbo-datos') +
  `&target_name=${REPO.duenio}&expires_in=366&contents=write`;

const TEXTO_SYNC = {
  'sin-llave': 'Sin conectar',
  conectando: 'Conectando…',
  pendiente: 'Cambios por guardar',
  sincronizando: 'Guardando…',
  'sin-conexion': 'Sin conexión: guardado aquí',
  'sin-acceso': 'Solo en este dispositivo',
  error: 'No se pudo guardar',
};

/** Texto corto del estado de guardado. */
export function textoSync(estado, almacen) {
  if (estado === 'ok') return `Guardado en ${almacen?.enClaude ? 'Claude' : 'GitHub'}`;
  return TEXTO_SYNC[estado] || '';
}

function hace(iso) {
  if (!iso) return 'nunca';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'hace unos segundos';
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  return new Date(iso).toLocaleString('es-PE', { dateStyle: 'medium', timeStyle: 'short' });
}

function grupoDias(nombre, seleccion) {
  return html`<div class="chips">${DIAS.map(([w, n]) => html`<label class="chip-radio"><input type="checkbox" name="${nombre}" value="${w}" data-lista="1" ${seleccion.includes(w) ? 'checked' : ''}><span>${n}</span></label>`)}</div>`;
}

function temaActual() {
  try { return localStorage.getItem('rumbo.tema') || 'auto'; } catch { return 'auto'; }
}

function lineaEstado(almacen) {
  const s = almacen.estadoSync;
  const ico = s.estado === 'ok' ? 'nubeOk' : s.estado === 'error' || s.estado === 'sin-conexion' || s.estado === 'sin-acceso' ? 'nubeNo' : 'nube';
  return html`<p class="estado-sync estado-${s.estado}">${icono(ico, 'ico-mini')}<b>${textoSync(s.estado, almacen) || s.estado}</b>${s.mensaje ? html` · ${s.mensaje}` : ''}</p>`;
}

/* ---- secciones que cambian según dónde vive el avance ---- */

function seccionesClaude(almacen) {
  return html`
    ${seccion('Dónde se guarda tu avance', html`
      ${lineaEstado(almacen)}
      <p>En tu cuenta de Claude, en la base de datos privada de esta página. Cada cambio se guarda solo en unos segundos y aparece en tus otros dispositivos sin hacer nada.</p>
      <p class="nota">Última vez guardado: ${hace(almacen.estadoSync.ultima)}.</p>
      <div class="botones">
        <button class="btn" data-accion="sincronizar">${icono('girar', 'ico-mini')}Guardar ahora</button>
      </div>
    `)}

    ${seccion('Tus otros dispositivos', html`
      <p>Abre este mismo enlace de Claude en tu celular o en otra computadora, con tu sesión de Claude iniciada: entras directo, sin llaves ni pasos extra.</p>
      <details class="plegable-simple" data-id="acceso-directo">
        <summary>Tener Rumbo a un toque</summary>
        <ul class="lista-puntos">
          <li><b>Celular:</b> abre el enlace en el navegador y elige «Agregar a la pantalla principal» (Android) o Compartir → «Agregar a inicio» (iPhone).</li>
          <li><b>Computadora:</b> guárdalo en tus marcadores o fíjalo como pestaña.</li>
          <li>También lo encuentras entre tus artefactos en Claude.</li>
        </ul>
      </details>
    `)}`;
}

function seccionesGitHub(almacen) {
  return html`
    ${seccion('Conexión con GitHub', html`
      ${lineaEstado(almacen)}
      <p class="nota">Última sincronización: ${hace(almacen.estadoSync.ultima)}. ${almacen.dev ? 'Modo de prueba local: los datos van a una copia, no a GitHub.' : html`Tus datos viven en tu repositorio privado ${enlace(`https://github.com/${REPO.duenio}/${REPO.repo}`, `${REPO.duenio}/${REPO.repo}`)}.`}</p>
      <div class="botones">
        <button class="btn" data-accion="sincronizar">${icono('girar', 'ico-mini')}Sincronizar ahora</button>
        <button class="btn btn-sec" data-accion="desconectar">Desconectar este dispositivo</button>
      </div>
    `)}

    ${seccion('Tus otros dispositivos', html`
      <p>Copia tu enlace personal y ábrelo en tu celular o en otra computadora: entra directo, sin pegar la llave. Después de abrirlo, la llave se guarda en ese navegador y se borra de la barra de direcciones.</p>
      <p class="banda banda-aviso">${icono('alerta', 'ico-mini')}El enlace incluye tu llave: quien lo tenga puede ver y cambiar tu avance. No lo compartas ni lo pegues en chats. Si se filtra, borra la llave en GitHub y crea otra.</p>
      <div class="botones">
        <button class="btn" data-accion="copiar-enlace" ${almacen.dev ? 'disabled' : ''}>${icono('copiar', 'ico-mini')}Copiar mi enlace personal</button>
      </div>
      <details class="plegable-simple" data-id="instalar">
        <summary>Instalar Rumbo como app</summary>
        <ul class="lista-puntos">
          <li><b>Android (Chrome):</b> menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».</li>
          <li><b>iPhone (Safari):</b> botón Compartir → «Agregar a inicio».</li>
          <li><b>Computadora (Chrome o Edge):</b> ícono de instalar en la barra de direcciones.</li>
        </ul>
      </details>
    `)}`;
}

function seccionCalendario(almacen) {
  if (almacen.enClaude) {
    return seccion('Calendario', html`
      <p>Descarga tu plan como calendario: el resumen de cada día a las 8:30, el cierre del día a las 21:30, la revisión de los domingos a las 18:00, tus clases (si las registraste) y las fechas clave de tus hitos.</p>
      <p class="nota">Google Calendar en la computadora: Configuración → Importar y exportar → elige el archivo .csv. Conviene importarlo en un calendario nuevo llamado «Rumbo» para poder borrarlo entero si cambias el plan.</p>
      <div class="botones">
        <button class="btn" data-accion="descargar-ics">${icono('descargar', 'ico-mini')}Descargar para Google Calendar (.csv)</button>
        <button class="btn btn-sec" data-accion="copiar-ics">${icono('copiar', 'ico-mini')}Copiar en formato .ics</button>
      </div>
    `);
  }
  return seccion('Calendario', html`
    <p>Descarga un archivo de calendario con: el resumen de cada día a las 8:30, el cierre del día a las 21:30, la revisión de los domingos a las 18:00, tus clases (si las registraste) y las fechas clave de tus hitos con aviso 3 días antes.</p>
    <p class="nota">Ábrelo en Google Calendar (Configuración → Importar), Outlook o el calendario del celular. Si cambias el plan, vuelve a descargarlo.</p>
    <button class="btn" data-accion="descargar-ics">${icono('descargar', 'ico-mini')}Descargar calendario (.ics)</button>
  `);
}

function seccionPrivacidad(almacen) {
  if (almacen.enClaude) {
    return seccion('Privacidad', html`
      <ul class="lista-puntos">
        <li>Rumbo es una página privada de tu cuenta de Claude: nadie más la ve, salvo que tú la compartas.</li>
        <li>Tu avance vive en la base de datos de esta página, con reglas que solo dejan leerlo y cambiarlo a su dueño: aunque algún día compartieras la página, tus datos seguirían siendo solo tuyos.</li>
        <li>El coach envía a Claude el resumen de tu avance solo cuando tú le escribes.</li>
        <li>El código de Rumbo es público en GitHub pero no contiene nada tuyo; tu plan está aquí y en tu repositorio privado <b>${REPO.repo}</b>.</li>
      </ul>
    `);
  }
  return seccion('Privacidad', html`
    <ul class="lista-puntos">
      <li>La página de Rumbo es pública pero no contiene nada tuyo: es solo el programa.</li>
      <li>Tu plan y tu avance viven en el repositorio privado <b>${REPO.repo}</b>. Solo se leen con tu llave.</li>
      <li>La llave se guarda únicamente en los navegadores donde la usaste. «Desconectar» la borra de este dispositivo.</li>
      <li>Para cortar el acceso en todos lados: borra la llave en GitHub → Settings → Developer settings → Personal access tokens.</li>
    </ul>
  `);
}

export function vistaAjustes(ctx) {
  const { plan, estado, almacen } = ctx;
  const cfg = config(plan, estado);
  const tema = temaActual();
  return html`
    ${cabecera('Ajustes', { sobre: 'Rumbo' })}

    ${almacen.enClaude ? seccionesClaude(almacen) : seccionesGitHub(almacen)}

    ${seccion('Metas semanales', html`
      <form class="formulario" data-form="metas">
        <div class="campos-2">
          ${plan.areas.map((a) => a.unidad === 'act'
            ? html`<label class="campo"><span>${a.nombre} (actividades)</span><input type="number" name="meta_${a.id}" min="0" step="1" value="${cfg.metas[a.id]}" inputmode="numeric"></label>`
            : html`<label class="campo"><span>${a.nombre} (horas)</span><input type="number" name="meta_${a.id}" min="0" step="0.5" value="${Math.round((cfg.metas[a.id] / 60) * 10) / 10}" inputmode="decimal"></label>`)}
        </div>
        <p class="nota">Orientativas: sirven para ver el ritmo, no para castigarte. Rumbo te sugerirá subirlas o bajarlas según cómo te vaya.</p>
        <button class="btn" type="submit">Guardar metas</button>
      </form>
    `)}

    ${seccion('Tu semana tipo', html`
      <form class="formulario" data-form="semana-tipo">
        <fieldset class="campo"><legend>Días de finanzas (unidad del temario)</legend>${grupoDias('diasFinanzas', cfg.diasFinanzas)}</fieldset>
        <fieldset class="campo"><legend>Días de correr</legend>${grupoDias('diasCorrer', cfg.diasCorrer)}</fieldset>
        <fieldset class="campo"><legend>Días de fuerza</legend>${grupoDias('diasFuerza', cfg.diasFuerza)}</fieldset>
        <fieldset class="campo"><legend>Días para amigos</legend>${grupoDias('diasSocial', cfg.diasSocial)}</fieldset>
        <label class="campo"><span>Horas de sueño que buscas</span><input type="number" name="suenoMeta" min="5" max="10" step="0.5" value="${cfg.suenoMeta}" inputmode="decimal"></label>
        <p class="nota">El domingo siempre es descanso académico. Los días que no son de correr toca caminar.</p>
        <button class="btn" type="submit">Guardar semana tipo</button>
      </form>
    `)}

    ${seccionCalendario(almacen)}

    ${seccion('Apariencia', html`
      <div class="chips" role="group" aria-label="Tema">
        ${[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']].map(([v, n]) => html`<button class="chip ${tema === v ? 'activo' : ''}" aria-pressed="${tema === v ? 'true' : 'false'}" data-accion="tema" data-valor="${v}">${n}</button>`)}
      </div>
    `)}

    ${seccion('Respaldo', html`
      <p>${almacen.enClaude ? 'Claude ya guarda tu avance.' : 'GitHub ya guarda cada cambio con su historial.'} Si igual quieres una copia en tu computadora, descárgala aquí; también puedes importar un respaldo (se combina con lo que ya tienes).</p>
      <div class="botones">
        <button class="btn btn-sec" data-accion="descargar-respaldo">${icono('descargar', 'ico-mini')}Descargar respaldo</button>
        <label class="btn btn-sec">Importar respaldo<input type="file" accept="application/json,.json" data-cambio="importar-respaldo" hidden></label>
      </div>
    `)}

    ${seccionPrivacidad(almacen)}

    <p class="pie">Plan versión ${plan.version} · actualizado el ${plan.actualizado} · Rumbo ${ctx.version}</p>
  `;
}

export function vistaConectar(ctx) {
  const { almacen } = ctx;
  const err = almacen.estadoSync.estado === 'error' ? almacen.estadoSync.mensaje : '';
  return html`
    <div class="conectar">
      <div class="conectar-marca">
        <img src="iconos/icono.svg" alt="" width="64" height="64">
        <h1>Rumbo</h1>
        <p>Tu plan personal, conectado a tu GitHub para que tu avance te siga en cualquier dispositivo.</p>
      </div>

      <section class="seccion">
        <h2>Conecta este dispositivo</h2>
        <ol class="pasos">
          <li>
            <p><b>Crea tu llave en GitHub</b> (una sola vez, 1 minuto).</p>
            <p>${enlace(URL_LLAVE, 'Abrir GitHub con la llave ya configurada')}</p>
            <p class="nota">En «Repository access» elige <b>Only select repositories</b> → <b>${REPO.repo}</b>. El permiso «Contents: Read and write» ya viene marcado. Luego «Generate token».</p>
          </li>
          <li>
            <p><b>Copia la llave</b> (empieza con <code>github_pat_</code>) y pégala aquí:</p>
            <form class="formulario" data-form="conectar">
              <label class="campo"><span>Llave de GitHub</span><input type="password" name="llave" required autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
              ${err ? html`<p class="texto-alerta">${err}</p>` : ''}
              <button class="btn" type="submit">Conectar</button>
            </form>
          </li>
        </ol>
        <p class="nota">¿Ya lo usas en otro dispositivo? Ahí ve a Ajustes → «Copiar mi enlace personal» y ábrelo aquí: entras directo.</p>
      </section>

      <p class="nota centrado">La página es pública pero no contiene tus datos: tu avance vive en tu repositorio privado y solo se lee con tu llave.</p>
    </div>`;
}
