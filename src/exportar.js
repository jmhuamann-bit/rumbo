/* Resumen para Claude e importación de su propuesta. */
import { construirDia, resultados, rutaIngles, config, resumenSemana, entradas, registros, nivelUnidad, progresoLista, valor, semanaDe, nombreExamen } from './motor.js';
import { sumarDias, rango, semanaISO, diferenciaDias } from './fechas.js';

const h = (min) => `${Math.round(((min || 0) / 60) * 10) / 10} h`;
const DIAS = { 1: 'lun', 2: 'mar', 3: 'mié', 4: 'jue', 5: 'vie', 6: 'sáb', 7: 'dom' };

export function textoParaClaude(plan, estado, hoy) {
  const l = [];
  const ruta = rutaIngles(plan, estado);
  const cfg = config(plan, estado);
  l.push(plan.claude.instruccion, '', '---', '', `# Mi avance en Rumbo (exportado el ${hoy})`, '');

  l.push('## Contexto');
  l.push(`- Plan: ${plan.titulo} (${plan.inicio} a ${plan.fin}).${plan.textos?.horizonteClaude ? ' Horizonte: ' + plan.textos.horizonteClaude : ''}`);
  l.push(`- Etapa actual: ${semanaDe(plan, hoy).nombre}. ${semanaDe(plan, hoy).foco || ''}`);
  l.push(`- Ruta de inglés: ${ruta.id} · ${plan.ingles.rutas[ruta.id]?.nombre}. ${ruta.motivo}`);
  l.push(`- Metas semanales: ${plan.areas.map((a) => `${a.nombre} ${a.unidad === 'act' ? cfg.metas[a.id] + ' actividades' : h(cfg.metas[a.id])}`).join(', ')}.`);
  const c = cfg.clases;
  l.push(`- Clases de inglés: ${c?.activo ? `${c.instituto || 'instituto'}, ${(c.dias || []).map((w) => DIAS[w]).join('/')} ${c.hora || ''}, ${c.minutos || 120} min` : 'no registradas'}.`);
  l.push(`- Semana tipo: finanzas ${cfg.diasFinanzas.map((w) => DIAS[w]).join('/')}, correr ${cfg.diasCorrer.map((w) => DIAS[w]).join('/')}, amigos ${cfg.diasSocial.map((w) => DIAS[w]).join('/')}. Domingo libre.`);
  l.push(`- Principios: ${plan.principios.join(' ')}`);

  l.push('', '## Semanas (avance vs meta)');
  for (const d of [sumarDias(hoy, -7), hoy]) {
    if (d < sumarDias(plan.inicio, -6)) continue;
    const r = resumenSemana(plan, estado, d);
    l.push(`- Semana del ${r.lunes}: ${plan.areas.map((a) => { const p = r.progreso[a.id]; return a.unidad === 'act' ? `${a.nombre} ${p.actual}/${p.meta}` : `${a.nombre} ${h(p.actual)}/${h(p.meta)}`; }).join(', ')}.`);
  }

  l.push('', '## Últimos 14 días');
  const desde = sumarDias(hoy, -13) > plan.inicio ? sumarDias(hoy, -13) : plan.inicio;
  if (desde <= hoy) {
    for (const d of rango(desde, hoy)) {
      const dia = construirDia(plan, estado, d, hoy);
      const cont = dia.tareas.filter((t) => !t.opcional);
      l.push(`### ${d} · ${dia.info.etiqueta}${dia.info.modoMinimo ? ' (modo mínimo)' : ''} · ${cont.filter((t) => t.hecho).length}/${cont.length}`);
      for (const t of cont) l.push(`- [${t.hecho ? 'x' : ' '}] (${t.area}) ${t.texto}${t.min ? ` · ${t.min} min` : ''}`);
      const cin = valor(estado, 'cin:' + d);
      const cie = valor(estado, 'cie:' + d);
      if (cin) l.push(`- Check-in: energía ${cin.energia ?? '—'}/5 · sueño ${cin.sueno ?? '—'} h · ánimo ${cin.animo ?? '—'}/5`);
      if (cie) l.push(`- Cierre: bien «${cie.bien || ''}» · estorbó «${cie.estorbo || ''}» · mañana «${cie.manana || ''}»`);
    }
  }
  const extras = registros(estado).filter((r) => r.fecha >= desde && r.fecha <= hoy);
  if (extras.length) {
    l.push('', '## Registros extra');
    for (const r of extras) l.push(`- ${r.fecha} · ${r.area} · ${r.clase || ''} · ${r.min || 0} min${r.km ? ` · ${r.km} km` : ''}${r.nota ? ` · ${r.nota}` : ''}`);
  }

  const res = resultados(estado);
  l.push('', '## Resultados de inglés');
  if (!res.length) l.push('- Sin resultados registrados.');
  for (const r of res) l.push(`- ${r.fecha} · ${nombreExamen(r.examen)} (${r.tipo}) · ${r.total || r.nivel || '—'}${['L', 'R', 'W', 'S'].filter((k) => r[k]).map((k) => ` ${k} ${r[k]}`).join('')}`);

  l.push('', '## Finanzas (nivel 0–4 por unidad)');
  l.push(plan.finanzas.unidades.map((u) => `${u.id} ${nivelUnidad(estado, u.id)}`).join(' · '));

  l.push('', '## Listas');
  for (const lista of plan.listas) {
    const p = progresoLista(plan, estado, lista.id);
    const prox = lista.items
      .filter((it) => (!it.rutas || it.rutas.includes(ruta.id)) && !valor(estado, `${lista.clave}:${it.id}`)?.v)
      .filter((it) => !it.vence || diferenciaDias(hoy, it.vence) <= 45)
      .slice(0, 6)
      .map((it) => `${it.texto}${it.vence ? ` (vence ${it.vence})` : ''}`);
    l.push(`- ${lista.nombre}: ${p.hechas}/${p.total}.${prox.length ? ' Próximos: ' + prox.join('; ') + '.' : ''}`);
  }

  const ents = entradas(estado).slice(0, 25);
  if (ents.length) {
    l.push('', '## Bitácora (lo más reciente primero)');
    for (const e of ents) l.push(`- [${e.tipo}${e.area ? '/' + e.area : ''}] ${e.texto}${e.fecha ? ` (${e.fecha})` : ''}${e.desde ? ` (${e.desde} a ${e.hasta || e.desde})` : ''}${e.det ? ` — ${e.det}` : ''}`);
  }

  const revs = Object.entries(estado.items || {}).filter(([k, v]) => k.startsWith('rev:') && !v.del).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 3);
  if (revs.length) {
    l.push('', '## Revisiones semanales');
    for (const [k, v] of revs) l.push(`- ${k.slice(4)}: bien «${v.bien || ''}» · estorbó «${v.mal || ''}» · cambio «${v.cambio || ''}» · intención «${v.foco || ''}»`);
  }

  l.push('', '## Próximos 7 días (plan actual)');
  for (const d of rango(sumarDias(hoy, 1), sumarDias(hoy, 7))) {
    const dia = construirDia(plan, estado, d, hoy);
    l.push(`- ${d} (${dia.info.etiqueta}): ${dia.prioridades.map((t) => t.texto).join(' | ') || 'libre'}`);
  }
  l.push('', `Devuelve tareas solo con fechas desde ${sumarDias(hoy, 1)}. Áreas válidas: ${plan.areas.map((a) => a.id).join(', ')}. Metas en minutos para ${plan.areas.filter((a) => a.unidad !== 'act').map((a) => a.id).join(', ')} y en actividades para ${plan.areas.filter((a) => a.unidad === 'act').map((a) => a.id).join(', ')}.`);
  return l.join('\n');
}

/** Busca el bloque JSON de la respuesta de Claude. */
export function extraerJSON(texto) {
  const candidatos = [];
  for (const m of texto.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)) candidatos.unshift(m[1]);
  // Objetos balanceados que contienen "tareas", "metas" o "notas"
  const pila = [];
  for (let i = 0; i < texto.length; i++) {
    if (texto[i] === '{') pila.push(i);
    else if (texto[i] === '}' && pila.length) {
      const ini = pila.pop();
      if (!pila.length) {
        const trozo = texto.slice(ini, i + 1);
        if (/"(tareas|metas|notas)"/.test(trozo)) candidatos.push(trozo);
      }
    }
  }
  for (const c of candidatos) {
    try {
      const o = JSON.parse(c.trim());
      if (o && typeof o === 'object' && (o.tareas || o.metas || o.notas)) return o;
    } catch { /* probar el siguiente */ }
  }
  throw new Error('No encontré el bloque JSON con "tareas", "metas" o "notas". Copia la respuesta completa de Claude.');
}

export function validarPropuesta(o, plan, hoy) {
  const areas = new Map(plan.areas.map((a) => [a.id, a]));
  const avisos = [];
  const tareas = [];
  for (const t of Array.isArray(o.tareas) ? o.tareas : []) {
    if (!t || typeof t.texto !== 'string' || !t.texto.trim()) { avisos.push('Se omitió una tarea sin texto.'); continue; }
    let fecha = typeof t.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.fecha) ? t.fecha : null;
    if (fecha && fecha < hoy) { avisos.push(`«${t.texto.slice(0, 40)}» tenía fecha pasada; queda para hoy.`); fecha = hoy; }
    const area = areas.has(t.area) ? t.area : 'vida';
    const min = Math.max(0, Math.min(600, Math.round(Number(t.min) || 0)));
    const prio = [1, 2, 3].includes(Number(t.prio)) ? Number(t.prio) : 2;
    tareas.push({ fecha, area, texto: t.texto.trim().slice(0, 300), det: typeof t.det === 'string' ? t.det.trim().slice(0, 800) : '', min, prio });
  }
  const metas = {};
  if (o.metas && typeof o.metas === 'object') {
    for (const [k, v] of Object.entries(o.metas)) {
      const a = areas.get(k);
      let n = Number(v);
      if (!a || !Number.isFinite(n) || n < 0) continue;
      if (a.unidad === 'min' && n > 0 && n <= 40) n = n * 60; // vino en horas
      metas[k] = Math.round(n);
    }
  }
  const notas = (Array.isArray(o.notas) ? o.notas : []).filter((n) => typeof n === 'string' && n.trim()).map((n) => n.trim().slice(0, 600));
  return { tareas, metas, notas, avisos };
}
