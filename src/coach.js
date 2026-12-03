/* Coach: conversación con Claude dentro de la página (capacidad «sample» del
   artefacto). Claude no recuerda nada entre llamadas: cada pregunta lleva el
   resumen de tu avance, las reglas y la conversación hasta ese momento. */
import { textoParaClaude } from './exportar.js';
import { esc } from './ui.js';

const REGLAS = [
  'Ahora conversas conmigo dentro de Rumbo, mi planificador. Responde en español, claro y breve (máximo 250 palabras), con viñetas cortas cuando ayuden.',
  'Si te pido ajustes, o ves que hacen falta, propón cambios concretos y agrégalos al final en un único bloque ```json con el formato de arriba: tareas solo desde mañana, metas en minutos (o actividades donde corresponda) y notas breves. Si no hay cambios que proponer, no incluyas JSON.',
  'Respeta mis principios: sin castigos, sin quitarme sueño y con el domingo libre.',
  'Sobre inversiones: solo enfoque educativo; no recomiendes comprar ni vender valores específicos.',
].join('\n');

export const SUGERENCIAS = [
  '¿Cómo voy esta semana? Dime lo más importante.',
  'Me atrasé. ¿Qué priorizo los próximos tres días?',
  'Esta semana tengo menos tiempo del previsto: reorganízala.',
  'Ayúdame con mi revisión semanal.',
];

/** Mensajes para sample(): el primero lleva el contexto; roles alternados, termina en el tuyo. */
export function mensajesCoach(plan, estado, hoy, conversacion) {
  const contexto = textoParaClaude(plan, estado, hoy);
  const out = [];
  conversacion.forEach((m, i) => {
    const role = m.rol === 'tu' ? 'user' : 'assistant';
    const content = i === 0 ? `${contexto}\n\n---\n\n${REGLAS}\n\nMi mensaje:\n${m.texto}` : m.texto;
    if (!content) return;
    const prev = out[out.length - 1];
    if (prev && prev.role === role) prev.content += `\n\n${content}`;
    else out.push({ role, content });
  });
  if (out[0]?.role !== 'user') out.unshift({ role: 'user', content: contexto });
  return out;
}

/**
 * Texto de Claude a HTML seguro: todo se escapa y solo se reconocen párrafos,
 * listas, títulos y **negritas**.
 */
export function formatearCoach(texto) {
  const enLinea = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  const out = [];
  let lista = null;
  const cerrar = () => { if (lista) { out.push(`<${lista.tipo}>${lista.items.join('')}</${lista.tipo}>`); lista = null; } };
  for (const l of String(texto || '').split(/\r?\n/)) {
    const m = l.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
    if (m) {
      const tipo = /\d/.test(m[1]) ? 'ol' : 'ul';
      if (lista && lista.tipo !== tipo) cerrar();
      lista ||= { tipo, items: [] };
      lista.items.push(`<li>${enLinea(m[2])}</li>`);
      continue;
    }
    cerrar();
    const h = l.match(/^\s*#{1,6}\s+(.*)$/);
    if (h) out.push(`<p><b>${enLinea(h[1])}</b></p>`);
    else if (l.trim()) out.push(`<p>${enLinea(l)}</p>`);
  }
  cerrar();
  return out.join('');
}

export function resumenPropuesta(p) {
  const partes = [];
  const n = (k, uno, varios) => (k ? `${k} ${k === 1 ? uno : varios}` : '');
  partes.push(n(p.tareas.length, 'tarea', 'tareas'), n(Object.keys(p.metas).length, 'meta', 'metas'), n(p.notas.length, 'nota', 'notas'));
  return partes.filter(Boolean).join(' · ');
}

/**
 * Separa lo que se muestra del bloque JSON de cambios. Mientras Claude escribe,
 * un bloque a medias tampoco se muestra.
 */
export function separarRespuesta(texto = '') {
  const inicio = texto.search(/```(?:json)?\s*\{/);
  if (inicio < 0) return { visible: texto.trim(), propuesta: null };
  let visible = texto.slice(0, inicio).trimEnd();
  let propuesta = null;
  const resto = texto.slice(inicio);
  const m = resto.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (m) {
    try {
      const o = JSON.parse(m[1].trim());
      if (o && typeof o === 'object' && (o.tareas || o.metas || o.notas)) propuesta = o;
    } catch { /* bloque inválido: sin propuesta */ }
    const despues = resto.slice(m.index + m[0].length).trim();
    if (despues) visible += `\n\n${despues}`;
  }
  return { visible: visible.trim(), propuesta };
}
