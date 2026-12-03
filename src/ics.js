/* Exporta el plan a un archivo de calendario (.ics) para Google Calendar,
   Outlook o el calendario del celular. Usa hora local «flotante»: 8:30 es 8:30
   en la zona horaria de tu calendario. */
import { construirDia, hitos, config } from './motor.js';
import { rango, sumarDias, diaSemana } from './fechas.js';

const DIAS_ICS = { 1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR', 6: 'SA', 7: 'SU' };

function esc(t) {
  return String(t ?? '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/** Pliega líneas a 75 octetos como pide RFC 5545. */
function plegar(linea) {
  const enc = new TextEncoder();
  if (enc.encode(linea).length <= 75) return linea;
  const partes = [];
  let actual = '';
  let bytes = 0;
  for (const ch of linea) {
    const b = enc.encode(ch).length;
    const limite = partes.length === 0 ? 75 : 74;
    if (bytes + b > limite) { partes.push(actual); actual = ''; bytes = 0; }
    actual += ch;
    bytes += b;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

const fechaICS = (iso) => iso.replace(/-/g, '');
const local = (iso, hhmm) => `${fechaICS(iso)}T${hhmm.replace(':', '')}00`;
const sello = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const hasta = (iso) => `${fechaICS(iso)}T235959`;

function sumarMin(hhmm, min) {
  const [h, m] = hhmm.split(':').map(Number);
  const t = h * 60 + m + min;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

function evento({ uid, dia, hora, min = 10, todoElDia = false, resumen, descripcion, url, rrule, alarma }) {
  const l = ['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${sello()}`];
  if (todoElDia) l.push(`DTSTART;VALUE=DATE:${fechaICS(dia)}`, `DTEND;VALUE=DATE:${fechaICS(sumarDias(dia, 1))}`);
  else l.push(`DTSTART:${local(dia, hora)}`, `DTEND:${local(dia, sumarMin(hora, min))}`);
  if (rrule) l.push(`RRULE:${rrule}`);
  l.push(`SUMMARY:${esc(resumen)}`);
  if (descripcion) l.push(`DESCRIPTION:${esc(descripcion)}`);
  if (url) l.push(`URL:${url}`);
  if (todoElDia) l.push('TRANSP:TRANSPARENT');
  if (alarma) l.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(resumen)}`, `TRIGGER:${alarma}`, 'END:VALARM');
  l.push('END:VEVENT');
  return l;
}

export function generarICS(plan, estado, hoy, base) {
  const l = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rumbo//Plan personal//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Rumbo',
  ];
  const desde = hoy > plan.inicio ? hoy : plan.inicio;
  const fin = plan.fin;
  let n = 0;

  if (desde <= fin) {
    for (const d of rango(desde, fin)) {
      const dia = construirDia(plan, estado, d, hoy);
      const top = dia.prioridades.map((t, i) => `${i + 1}. ${t.texto}`).join('\n');
      l.push(...evento({
        uid: `rumbo-dia-${d}@rumbo`, dia: d, hora: '08:30', min: 10,
        resumen: `Rumbo · ${dia.info.etiqueta}`,
        descripcion: `${dia.foco}\n\nLo esencial:\n${top || 'Día libre.'}\n\nVista previa: el plan se ajusta con tu avance. Ábrelo en Rumbo para ver el día actualizado.`,
        url: `${base}#/dia/${d}`, alarma: '-PT0M',
      }));
      n++;
    }
    l.push(...evento({
      uid: 'rumbo-cierre@rumbo', dia: desde, hora: '21:30', min: 5,
      resumen: 'Rumbo · cierre del día (5 min)', descripcion: 'Marca lo que hiciste, anota qué estorbó y qué es lo primero de mañana.',
      url: `${base}#/hoy`, rrule: `FREQ=DAILY;UNTIL=${hasta(fin)}`, alarma: '-PT0M',
    }));
    let domingo = desde;
    while (diaSemana(domingo) !== 7) domingo = sumarDias(domingo, 1);
    if (domingo <= fin) {
      l.push(...evento({
        uid: 'rumbo-revision@rumbo', dia: domingo, hora: '18:00', min: 15,
        resumen: 'Rumbo · revisión semanal (15 min)', descripcion: 'Qué funcionó, qué no y qué cambias. Con esto Rumbo ajusta tus metas.',
        url: `${base}#/nutrir/revision`, rrule: `FREQ=WEEKLY;BYDAY=SU;UNTIL=${hasta(fin)}`, alarma: '-PT0M',
      }));
      n++;
    }
    n++;
  }

  const c = config(plan, estado).clases;
  if (c && c.activo && Array.isArray(c.dias) && c.dias.length && c.hora) {
    let inicio = c.desde && c.desde > hoy ? c.desde : hoy;
    let guardia = 0;
    while (!c.dias.includes(diaSemana(inicio)) && guardia++ < 7) inicio = sumarDias(inicio, 1);
    const fClases = c.hasta || fin;
    if (inicio <= fClases) {
      l.push(...evento({
        uid: 'rumbo-clases@rumbo', dia: inicio, hora: c.hora, min: Number(c.minutos) || 120,
        resumen: `Clase de inglés${c.instituto ? ' · ' + c.instituto : ''}`, descripcion: 'Llega 10 minutos antes y habla en inglés antes y después de la clase.',
        rrule: `FREQ=WEEKLY;BYDAY=${c.dias.map((w) => DIAS_ICS[w]).join(',')};UNTIL=${hasta(fClases)}`, alarma: '-PT30M',
      }));
      n++;
    }
  }

  for (const h of hitos(plan, estado)) {
    const f = h.fecha || h.vence;
    if (!f || f < hoy || h.hecho) continue;
    const nota = h.estado === 'estimado' ? ' (fecha estimada)' : '';
    const a = plan.areas.find((x) => x.id === h.area);
    const area = a ? a.corto || a.nombre : 'Rumbo';
    l.push(...evento({
      uid: `rumbo-hito-${h.clave.replace(/[^a-z0-9-]/gi, '-')}@rumbo`, dia: f, todoElDia: true,
      resumen: `${area} · ${h.texto}${nota}`,
      descripcion: `${h.det || ''}${h.estado === 'estimado' ? '\n\n' + (plan.textos?.fechaEstimada || 'Fecha estimada: confírmala cuando se publique la oficial.') : ''}`.trim(),
      url: h.url || `${base}#/programa`, alarma: '-P2DT15H',
    }));
    n++;
  }

  l.push('END:VCALENDAR');
  return { texto: l.map(plegar).join('\r\n') + '\r\n', eventos: n };
}
