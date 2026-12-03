# Rumbo

Planificador personal con estructura diaria que se ajusta con lo que registras.
Funciona en cualquier dispositivo.

## Dos formas de usarlo

- **Dentro de Claude (la principal).** La app se publica como artefacto privado de Claude:
  se abre directo en cualquier dispositivo con la sesión de Claude iniciada, sin llaves.
  El avance vive en la base de datos del artefacto (solo el dueño lee y escribe) y el
  coach de la pantalla «Nutrir» le pregunta a Claude sin copiar y pegar.
- **En GitHub Pages (alternativa).** Pide una llave de GitHub en cada dispositivo y guarda
  el avance en un repositorio privado. Se puede instalar como aplicación (PWA).

En los dos casos **este repositorio solo tiene el código**, sin datos personales:
el plan (`plan.json`) vive aparte, en privado.

## Dentro de Claude

```sh
node herramientas/construir-artefacto.mjs --salida <carpeta> --plan ../rumbo-datos/plan.json
```

Arma la carpeta que se publica (la app más el plan): quita el service worker, el manifiesto
y la CSP propia, marca la página con `<meta name="rumbo-modo" content="claude">` y deja la
lista de archivos en `archivos.json`.

El avance se guarda en la colección `rumbo`: un documento por quincena, semana o tipo de
registro, con un campo por clave. Al juntar dispositivos gana el cambio más reciente de cada
registro y los borrados quedan marcados, así nada se pisa entero (ver `src/claude.js`).

## En GitHub Pages

- La página lee y escribe `plan.json` y `estado.json` del repositorio privado con la API
  de contenidos de GitHub.
- **La llave** es un token *fine-grained* con permiso `Contents: Read and write` solo sobre
  ese repositorio. Se guarda en el navegador de cada dispositivo (`localStorage`); nunca se
  sube a este repositorio.
- Para conectar un dispositivo: pega el token en la pantalla de conexión o usa el enlace
  `…/rumbo/#llave=<token>` (la llave se guarda y se borra de la barra de direcciones).
  En el celular: menú del navegador → «Agregar a la pantalla de inicio».

Quien tenga el enlace con la llave puede leer y editar el repositorio de datos.
Si se filtra, revoca el token en GitHub y crea otro.

## Desarrollo local

```sh
node herramientas/servidor-dev.mjs            # http://localhost:5190/?claude  o  /?dev
node herramientas/servidor-dev.mjs --lento    # simula una red lenta
```

- `?claude` carga `herramientas/claude-simulado.js`, que imita la base de datos de Claude
  (con cambios en vivo entre pestañas), el coach y las descargas. En la consola,
  `__simulado.offline = true` corta la conexión y `__simulado.reiniciar()` vacía la base.
- `?dev` usa el modo GitHub contra una copia local de la API sobre `.datos-dev/`
  (ignorada por git).

El plan de prueba sale de `../rumbo-datos/plan.json` si existe.
Sin dependencias ni compilación: HTML, CSS y módulos de JavaScript.

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/motor.js` | Arma cada día: prioridades, rutas, arrastre de pendientes, consejos y resúmenes |
| `src/almacen.js` | Estado local y sincronización (Claude o GitHub) |
| `src/estado.js` | Registros con marca de tiempo y fusión de cambios |
| `src/claude.js` | Base de datos del artefacto: documentos, escucha en vivo y subida de cambios |
| `src/coach.js` | Coach con Claude: instrucciones, respuesta en vivo y propuestas de cambio |
| `src/github.js` | Cliente mínimo de la API de contenidos |
| `src/vistas/` | Pantallas: Hoy, Mes, Áreas, Nutrir y Ajustes |
| `src/graficos.js` | Gráficos en HTML y CSS |
| `src/ics.js` | Exporta el plan a un calendario (.ics o CSV para Google Calendar) |
| `src/exportar.js` | Resumen para pedir ajustes a Claude e importación de su propuesta |
| `sw.js` | Caché para abrir sin conexión en la versión de GitHub Pages (no guarda datos) |
| `herramientas/` | Servidor local, simulador de Claude y armado del artefacto |
