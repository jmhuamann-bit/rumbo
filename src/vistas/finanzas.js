/* Finanzas: dominio de un curso por unidades y una ruta para empezar a invertir. */
import { html, icono } from '../ui.js';
import { valor, nivelUnidad, progresoLista, entradas, resumenSemana, config } from '../motor.js';
import { formatoCorto, horasCortas, minutosATexto } from '../fechas.js';
import { cabecera, seccion, filaItem, datosClave, listaRecursos, notasPropias, stat, vacio, areaDe, dinero } from './comunes.js';

const DIAS = { 1: 'lunes', 2: 'martes', 3: 'miércoles', 4: 'jueves', 5: 'viernes', 6: 'sábado', 7: 'domingo' };
const listaDias = (ds) => { const n = ds.map((w) => DIAS[w]); return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : n.join(''); };
import { barraAvance } from '../graficos.js';


export function portafolio(estado) {
  const ops = Object.entries(estado.items || {})
    .filter(([k, v]) => k.startsWith('pf:') && !v.del)
    .map(([k, v]) => ({ clave: k, ...v }))
    .sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : (a.creado || a.t) - (b.creado || b.t)));
  const pos = {};
  for (const o of ops) {
    const tk = String(o.ticker || '').toUpperCase();
    const p = (pos[tk] ||= { ticker: tk, cantidad: 0, costo: 0, realizado: 0, comisiones: 0, ultimo: null });
    const c = Number(o.cantidad) || 0;
    const pr = Number(o.precio) || 0;
    const com = Number(o.comision) || 0;
    p.comisiones += com;
    p.ultimo = pr;
    if (o.tipo === 'venta') {
      const prom = p.cantidad ? p.costo / p.cantidad : 0;
      const vendida = Math.min(c, p.cantidad);
      p.costo -= prom * vendida;
      p.cantidad -= vendida;
      p.realizado += vendida * pr - com - prom * vendida;
    } else {
      p.cantidad += c;
      p.costo += c * pr + com;
    }
  }
  const posiciones = Object.values(pos).map((p) => {
    const precio = valor(estado, 'pfp:' + p.ticker);
    const actual = precio ? Number(precio.precio) : p.ultimo;
    const valorAct = p.cantidad * (actual || 0);
    return { ...p, precio: actual, precioFecha: precio?.fecha, valor: valorAct, noRealizado: valorAct - p.costo };
  });
  const tot = posiciones.reduce((s, p) => ({ costo: s.costo + p.costo, valor: s.valor + p.valor, realizado: s.realizado + p.realizado, comisiones: s.comisiones + p.comisiones }), { costo: 0, valor: 0, realizado: 0, comisiones: 0 });
  return { ops, posiciones, tot };
}

export function vistaFinanzas(ctx) {
  const { plan, estado, hoy } = ctx;
  const fin = plan.finanzas;
  const niveles = fin.niveles;
  const dominadas = fin.unidades.filter((u) => nivelUnidad(estado, u.id) >= 2).length;
  const siguiente = fin.unidades.find((u) => nivelUnidad(estado, u.id) < 2);
  const tx = fin.textos || {};
  const area = areaDe(plan, 'finanzas');
  const dias = listaDias(config(plan, estado).diasFinanzas);
  const ruta = plan.listas.find((l) => l.id === (fin.listaRuta || 'inversion'));
  const pb = ruta ? progresoLista(plan, estado, ruta.id) : { hechas: 0, total: 0 };
  const sigRuta = ruta?.items.find((it) => !valor(estado, `${ruta.clave}:${it.id}`)?.v);
  const curso = plan.listas.find((l) => l.id === (fin.listaCurso || 'curso'));
  const sem = resumenSemana(plan, estado, hoy).progreso.finanzas;
  const ents = entradas(estado);
  const notas = notasPropias(estado, 'finanzas', ents);

  return html`
    ${cabecera(area.nombre, { sobre: 'Área', atras: '#/areas', texto: area.texto || area.desc })}

    <p class="banda banda-aviso">${icono('info', 'ico-mini')}${fin.aviso}</p>

    <div class="stats">
      ${stat(`${dominadas}/${fin.unidades.length}`, 'unidades practicadas o más')}
      ${stat(horasCortas(sem.actual), 'esta semana', `meta ${horasCortas(sem.meta)}`)}
      ${ruta ? stat(`${pb.hechas}/${pb.total}`, tx.rutaPasos || 'pasos de la ruta de inversión') : ''}
    </div>

    ${siguiente ? html`
      <section class="siguiente">
        <p class="sobre">Próxima unidad (${dias})</p>
        <p class="siguiente-texto">${siguiente.id} · ${siguiente.titulo}</p>
        <p class="seccion-sub">${siguiente.resumen}</p>
      </section>` : ''}

    ${seccion('Temario y dominio', html`
      <p class="nota">Niveles: ${niveles.map((n, i) => `${i} ${n}`).join(' · ')}. Al marcar la unidad del día como hecha pasa a «Practicado» y Rumbo avanza a la siguiente. Súbela a 3 o 4 cuando puedas explicarla o enseñarla.</p>
      <p class="nota"><b>Entregable por unidad:</b> ${fin.entregable}</p>
      ${fin.modulos.map((m) => {
        const us = fin.unidades.filter((u) => u.modulo === m.id);
        const prom = us.reduce((s, u) => s + nivelUnidad(estado, u.id), 0) / (us.length * 4);
        return html`
          <div class="modulo">
            <div class="modulo-cabeza">
              <h3>${m.id}. ${m.nombre}</h3>
              <p class="seccion-sub">${m.desc}</p>
              ${barraAvance(prom, 'finanzas', `Dominio del módulo ${m.id}`)}
            </div>
            <ul class="unidades">
              ${us.map((u) => {
                const n = nivelUnidad(estado, u.id);
                return html`
                  <li class="unidad ${u === siguiente ? 'destacado' : ''}">
                    <div class="unidad-cabeza">
                      <p class="unidad-titulo"><b>${u.id}</b> ${u.titulo} <small>${minutosATexto(u.min)}</small></p>
                      <div class="niveles" role="group" aria-label="Nivel de dominio de ${u.id}">
                        ${niveles.map((nom, i) => html`<button class="nivel ${i <= n && n > 0 ? 'lleno' : ''} ${i === n ? 'actual' : ''}" data-accion="nivel" data-id="${u.id}" data-n="${i}" aria-pressed="${i === n ? 'true' : 'false'}" data-tip="${i} · ${nom}" aria-label="${nom}">${i}</button>`)}
                      </div>
                    </div>
                    <details class="item-det" data-id="u-${u.id}">
                      <summary>${niveles[n]} · ver contenido</summary>
                      <p>${u.resumen}</p>
                      <ul class="lista-puntos">${u.objetivos.map((o) => html`<li>${o}</li>`)}</ul>
                    </details>
                  </li>`;
              })}
            </ul>
          </div>`;
      })}
    `, { sub: `${fin.unidades.length} unidades en ${fin.modulos.length} módulos. Toca una cada ${dias}.` })}

    ${ruta ? seccion(ruta.nombre, html`
      ${barraAvance(pb.total ? pb.hechas / pb.total : 0, 'finanzas', 'Avance de la ruta')}
      <ul class="items">${ruta.items.map((it) => filaItem(ruta, it, ctx, { destacar: it === sigRuta }))}</ul>
      ${tx.rutaNota ? html`<p class="nota">${tx.rutaNota}</p>` : ''}
    `, { sub: tx.rutaSub || '' }) : ''}

    ${seccion('Reglas antes de invertir', html`<ul class="lista-puntos reglas">${fin.reglas.map((r) => html`<li>${r}</li>`)}</ul>`)}

    ${seccion('Portafolio de práctica', bloquePortafolio(ctx), { id: 'portafolio', sub: 'Simulación con precios reales que tú anotas: aprende sin arriesgar dinero.' })}

    ${seccion('Empresas para estudiar', html`
      <p class="nota">${fin.empresasEstudio.nota}</p>
      <ul class="chips-lista">${fin.empresasEstudio.sugeridas.map((e) => html`<li>${e}</li>`)}</ul>
    `)}

    ${curso ? seccion(curso.nombre, html`<ul class="items">${curso.items.map((it) => filaItem(curso, it, ctx))}</ul>`, { sub: tx.cursoSub || '' }) : ''}

    ${seccion(tx.datosTitulo || 'Datos del mercado', datosClave(plan, (d) => (tx.datosTemas || []).includes(d.tema)))}
    ${notas ? seccion('Tus notas', notas) : ''}
    ${seccion('Recursos', listaRecursos(plan, estado, 'finanzas', ents.filter((e) => e.tipo === 'recurso' && e.area === 'finanzas')))}
  `;
}

function bloquePortafolio(ctx) {
  const { estado, hoy } = ctx;
  const tx = ctx.plan.finanzas.textos || {};
  const { ops, posiciones, tot } = portafolio(estado);
  const abiertas = posiciones.filter((p) => p.cantidad > 0);
  const gp = tot.valor - tot.costo;
  return html`
    ${ops.length ? html`
      <div class="stats">
        ${stat(dinero(tot.costo), 'invertido (simulado)', 'Costo de lo que sigue en cartera, con comisiones')}
        ${stat(dinero(tot.valor), 'valor con tus últimos precios')}
        ${stat(dinero(gp + tot.realizado), 'ganancia o pérdida total', `No realizada ${dinero(gp)} · realizada ${dinero(tot.realizado)}`)}
      </div>
      ${abiertas.length ? html`
        <div class="tabla-scroll"><table>
          <thead><tr><th>Valor</th><th>Cantidad</th><th>Costo prom.</th><th>Precio</th><th>G/P</th><th>Actualizar precio</th></tr></thead>
          <tbody>${abiertas.map((p) => html`
            <tr>
              <td><b>${p.ticker}</b></td>
              <td>${p.cantidad}</td>
              <td>${dinero(p.costo / p.cantidad)}</td>
              <td>${dinero(p.precio)}${p.precioFecha ? html`<br><small>${formatoCorto(p.precioFecha)}</small>` : ''}</td>
              <td>${dinero(p.noRealizado)}</td>
              <td><form class="form-linea" data-form="precio"><input type="hidden" name="ticker" value="${p.ticker}"><input type="number" name="precio" step="any" min="0" inputmode="decimal" aria-label="Precio actual de ${p.ticker}" placeholder="S/"><button class="btn btn-chico" type="submit">OK</button></form></td>
            </tr>`)}</tbody>
        </table></div>` : ''}
      <details class="plegable-simple" data-id="ops">
        <summary>Operaciones registradas <small>${ops.length}</small></summary>
        <ul class="resultados">${[...ops].reverse().map((o) => html`
          <li>
            <div><p class="res-titulo">${o.tipo === 'venta' ? 'Venta' : 'Compra'} · <b>${String(o.ticker).toUpperCase()}</b> · ${o.cantidad} × ${dinero(Number(o.precio))}</p>
            <p class="res-meta">${formatoCorto(o.fecha, true)} · comisión ${dinero(Number(o.comision) || 0)}${o.nota ? ' · ' + o.nota : ''}</p></div>
            <button class="btn-icono" data-accion="borrar" data-clave="${o.clave}" data-confirmar="¿Borrar esta operación?" aria-label="Borrar operación">${icono('basura')}</button>
          </li>`)}</ul>
      </details>` : vacio(tx.portafolioVacio || 'Aún no registras operaciones simuladas.')}
    <form class="formulario" data-form="operacion">
      <h3 class="sub-titulo">Registrar operación simulada</h3>
      <div class="campos-2">
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${hoy}" required></label>
        <label class="campo"><span>Tipo</span><select name="tipo"><option value="compra">Compra</option><option value="venta">Venta</option></select></label>
        <label class="campo"><span>Valor (nemónico)</span><input type="text" name="ticker" required maxlength="12" autocapitalize="characters" placeholder="${tx.tickerEjemplo || 'Código del valor'}"></label>
        <label class="campo"><span>Cantidad</span><input type="number" name="cantidad" min="0" step="any" required inputmode="decimal"></label>
        <label class="campo"><span>Precio (S/)</span><input type="number" name="precio" min="0" step="any" required inputmode="decimal"></label>
        <label class="campo"><span>Comisión total (S/)</span><input type="number" name="comision" min="0" step="any" inputmode="decimal" placeholder="Según tu SAB"></label>
      </div>
      <label class="campo"><span>Por qué (opcional)</span><input type="text" name="nota" maxlength="200" placeholder="Tu tesis en una línea"></label>
      <button class="btn" type="submit">Agregar</button>
    </form>`;
}
