/* Estado de Rumbo: un mapa de registros con marca de tiempo. Al juntar dos
   copias gana, por registro, el cambio más reciente; así nada se pisa entero. */

export function estadoVacio() {
  return { formato: 1, items: {} };
}

/** ¿El registro `nuevo` le gana a `actual`? Más reciente; si empatan, un orden fijo. */
export function gana(nuevo, actual) {
  const a = nuevo?.t || 0;
  const b = actual?.t || 0;
  return a > b || (a === b && JSON.stringify(nuevo) > JSON.stringify(actual));
}

/** Une dos estados: por cada clave gana la versión con mayor t. */
export function fusionar(a, b) {
  const items = { ...(a?.items || {}) };
  for (const [k, v] of Object.entries(b?.items || {})) {
    if (!items[k] || gana(v, items[k])) items[k] = v;
  }
  return { formato: 1, items };
}

/** JSON con una línea por registro, ordenado: diffs legibles. */
export function serializar(estado) {
  const claves = Object.keys(estado.items || {}).sort();
  const lineas = claves.map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(estado.items[k])}`);
  return `{\n "formato": 1,\n "items": {\n${lineas.join(',\n')}\n }\n}\n`;
}

export function huella(estado) {
  return serializar(estado || estadoVacio());
}
