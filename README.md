# Rumbo

Planificador personal con estructura diaria que se ajusta con lo que registras.
Funciona en cualquier dispositivo y se puede instalar como aplicación (PWA).

## Cómo funciona

- **Este repositorio solo tiene el código**, sin datos personales. Se publica con GitHub Pages.
- **El plan y el avance viven en un repositorio privado** (`plan.json` y `estado.json`).
  La página los lee y los escribe con la API de contenidos de GitHub.
- **La llave** es un token de acceso *fine-grained* con permiso `Contents: Read and write`
  solo sobre ese repositorio privado. Se guarda en el navegador de cada dispositivo
  (`localStorage`); nunca se sube a este repositorio.
- Si dos dispositivos cambian cosas a la vez, los cambios se fusionan por clave
  (gana el más reciente) y se reintenta la escritura.

## Conectar un dispositivo

1. Crea el token con acceso solo al repositorio de datos.
2. Abre la página y pégalo en la pantalla de conexión, o usa el enlace
   `…/rumbo/#llave=<token>` (la llave se guarda y se borra de la barra de direcciones).
3. En el celular: menú del navegador → «Agregar a la pantalla de inicio».

Quien tenga el enlace con la llave puede leer y editar el repositorio de datos.
Si se filtra, revoca el token en GitHub y crea otro.

## Desarrollo local

```sh
node herramientas/servidor-dev.mjs            # http://localhost:5190/?dev
node herramientas/servidor-dev.mjs --lento    # simula una red lenta
```

El servidor local imita la API de GitHub sobre la carpeta `.datos-dev/` (ignorada por git)
y toma el plan inicial de `../rumbo-datos/plan.json` si existe.

Sin dependencias ni compilación: HTML, CSS y módulos de JavaScript.

## Estructura

| Archivo | Qué hace |
|---|---|
| `src/motor.js` | Arma cada día: prioridades, rutas, arrastre de pendientes, consejos y resúmenes |
| `src/almacen.js` | Estado local, fusión de cambios y sincronización con GitHub |
| `src/github.js` | Cliente mínimo de la API de contenidos |
| `src/vistas/` | Pantallas: Hoy, Mes, Áreas, Nutrir y Ajustes |
| `src/graficos.js` | Gráficos en HTML y CSS |
| `src/ics.js` | Exporta el plan a un calendario (.ics) |
| `src/exportar.js` | Resumen para pedir ajustes a Claude e importación de su propuesta |
| `sw.js` | Caché de la aplicación para abrir sin conexión (no guarda datos) |
