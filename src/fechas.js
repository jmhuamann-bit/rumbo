/* Utilidades de fechas. Todas las fechas del plan son cadenas locales "AAAA-MM-DD".
   Se trabaja a mediodía local para evitar saltos por cambio de horario. */

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_CORTOS = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const dos = (n) => String(n).padStart(2, '0');

export function aISO(d) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

export function aFecha(iso) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d, 12, 0, 0, 0);
}

export function hoyISO(ahora = new Date()) {
  return aISO(ahora);
}

export function sumarDias(iso, n) {
  const d = aFecha(iso);
  d.setDate(d.getDate() + n);
  return aISO(d);
}

/** 1 = lunes … 7 = domingo */
export function diaSemana(iso) {
  const w = aFecha(iso).getDay();
  return w === 0 ? 7 : w;
}

export function diferenciaDias(desde, hasta) {
  return Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
}

export function rango(desde, hasta) {
  const out = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) out.push(d);
  return out;
}

export function lunesDe(iso) {
  return sumarDias(iso, 1 - diaSemana(iso));
}

/** Semana ISO, p. ej. "2026-W49" */
export function semanaISO(iso) {
  const d = aFecha(iso);
  const jueves = new Date(d);
  jueves.setDate(d.getDate() + 4 - (d.getDay() || 7));
  const inicioAnio = new Date(jueves.getFullYear(), 0, 1, 12);
  const n = Math.ceil(((jueves - inicioAnio) / 86400000 + 1) / 7);
  return `${jueves.getFullYear()}-W${dos(n)}`;
}

export function nombreDia(iso) {
  return DIAS[aFecha(iso).getDay()];
}

export function letraDia(iso) {
  return DIAS_CORTOS[aFecha(iso).getDay()];
}

export function formatoLargo(iso, conAnio = false) {
  const d = aFecha(iso);
  const base = `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`;
  return conAnio ? `${base} de ${d.getFullYear()}` : base;
}

export function formatoCorto(iso, conAnio = false) {
  const d = aFecha(iso);
  const base = `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`;
  return conAnio ? `${base} ${d.getFullYear()}` : base;
}

export function nombreMes(iso) {
  const d = aFecha(iso);
  return `${MESES[d.getMonth()]} ${d.getFullYear()}`;
}

export function mesDe(iso) {
  return iso.slice(0, 7);
}

/** Días restantes desde hoy hasta la fecha (negativo si ya pasó). */
export function faltan(iso, hoy) {
  return diferenciaDias(hoy, iso);
}

export function textoFaltan(iso, hoy) {
  const n = faltan(iso, hoy);
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  if (n < 0) return `hace ${-n} días`;
  if (n < 14) return `en ${n} días`;
  if (n < 60) return `en ${Math.round(n / 7)} semanas`;
  return `en ${Math.round(n / 30.4)} meses`;
}

export function horaActual(ahora = new Date()) {
  return ahora.getHours() + ahora.getMinutes() / 60;
}

export function minutosATexto(min) {
  const m = Math.round(min || 0);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export function horasCortas(min) {
  const h = (min || 0) / 60;
  if (h === 0) return '0 h';
  return h < 10 ? `${h.toFixed(1).replace('.0', '')} h` : `${Math.round(h)} h`;
}
