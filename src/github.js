/* Cliente mínimo de la API de contenidos de GitHub.
   Lee y escribe archivos JSON de un repositorio (privado) con una llave
   (fine-grained personal access token con permiso Contents: Read and write). */

export class ErrorGitHub extends Error {
  constructor(mensaje, { estado = 0, tipo = 'red' } = {}) {
    super(mensaje);
    this.estado = estado;
    this.tipo = tipo; // red | llave | permiso | noexiste | conflicto | limite | servidor
  }
}

function aBase64(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function deBase64(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export class ClienteGitHub {
  constructor({ api = 'https://api.github.com', duenio, repo, rama = 'main', llave = '', fetchImpl } = {}) {
    this.api = api.replace(/\/$/, '');
    this.duenio = duenio;
    this.repo = repo;
    this.rama = rama;
    this.llave = llave;
    this.fetch = fetchImpl || ((...a) => fetch(...a));
  }

  url(ruta) {
    const p = ruta.split('/').map(encodeURIComponent).join('/');
    return `${this.api}/repos/${this.duenio}/${this.repo}/contents/${p}`;
  }

  async pedir(url, opciones = {}) {
    const cabeceras = { Accept: 'application/vnd.github+json', ...(opciones.headers || {}) };
    if (this.llave) cabeceras.Authorization = `Bearer ${this.llave}`;
    let r;
    try {
      r = await this.fetch(url, { ...opciones, headers: cabeceras, cache: 'no-store' });
    } catch (e) {
      throw new ErrorGitHub('Sin conexión con GitHub.', { tipo: 'red' });
    }
    if (r.ok) return r;
    let detalle = '';
    try { detalle = (await r.json()).message || ''; } catch { /* sin cuerpo */ }
    if (r.status === 401) throw new ErrorGitHub('La llave no es válida o ya venció.', { estado: 401, tipo: 'llave' });
    if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new ErrorGitHub('GitHub limitó las consultas por un rato. Reintenta en unos minutos.', { estado: 403, tipo: 'limite' });
    if (r.status === 403) throw new ErrorGitHub('La llave no tiene permiso para este repositorio (necesita Contents: Read and write).', { estado: 403, tipo: 'permiso' });
    if (r.status === 404) throw new ErrorGitHub('No se encontró el repositorio o el archivo (¿la llave tiene acceso a ese repositorio?).', { estado: 404, tipo: 'noexiste' });
    if (r.status === 409 || (r.status === 422 && /sha/i.test(detalle))) throw new ErrorGitHub('El archivo cambió en otro dispositivo.', { estado: r.status, tipo: 'conflicto' });
    throw new ErrorGitHub(`GitHub respondió ${r.status}${detalle ? ': ' + detalle : ''}.`, { estado: r.status, tipo: 'servidor' });
  }

  /** Lista los archivos de la raíz: [{name, sha, size}] */
  async listar(carpeta = '') {
    const r = await this.pedir(`${this.url(carpeta)}?ref=${encodeURIComponent(this.rama)}&_=${Date.now()}`);
    const datos = await r.json();
    return Array.isArray(datos) ? datos.map((f) => ({ name: f.name, sha: f.sha, size: f.size, type: f.type })) : [];
  }

  /** Devuelve {texto, sha} o null si no existe. */
  async leer(ruta) {
    let r;
    try {
      r = await this.pedir(`${this.url(ruta)}?ref=${encodeURIComponent(this.rama)}&_=${Date.now()}`);
    } catch (e) {
      if (e.tipo === 'noexiste') return null;
      throw e;
    }
    const meta = await r.json();
    if (meta.encoding === 'base64' && meta.content) return { texto: deBase64(meta.content), sha: meta.sha };
    // Archivos de más de 1 MB: pedir el contenido crudo
    const crudo = await this.pedir(`${this.url(ruta)}?ref=${encodeURIComponent(this.rama)}&_=${Date.now()}`, { headers: { Accept: 'application/vnd.github.raw' } });
    return { texto: await crudo.text(), sha: meta.sha };
  }

  /** Escribe el archivo; sha = versión que se reemplaza (null si es nuevo). Devuelve el nuevo sha. */
  async escribir(ruta, texto, sha, mensaje) {
    const cuerpo = { message: mensaje || `Actualiza ${ruta}`, content: aBase64(texto), branch: this.rama };
    if (sha) cuerpo.sha = sha;
    const r = await this.pedir(this.url(ruta), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const datos = await r.json();
    return datos.content?.sha;
  }
}

export const _interno = { aBase64, deBase64 };
