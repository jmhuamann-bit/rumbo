/* Aplica el tema antes de pintar (evita el parpadeo): el elegido en Ajustes o,
   en «Automático», el del visor de Claude (data-theme) o el del sistema. */
(function () {
  var r = document.documentElement;
  var t = '';
  try { t = localStorage.getItem('rumbo.tema') || ''; } catch (e) { /* sin almacenamiento */ }
  if (t !== 'claro' && t !== 'oscuro') {
    var v = r.getAttribute('data-theme');
    t = v === 'dark' ? 'oscuro' : v === 'light' ? 'claro' : '';
  }
  if (t) r.setAttribute('data-tema', t);
})();
