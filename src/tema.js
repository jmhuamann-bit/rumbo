/* Aplica el tema guardado antes de pintar (evita el parpadeo). */
(function () {
  try {
    var t = localStorage.getItem('rumbo.tema');
    if (t === 'claro' || t === 'oscuro') document.documentElement.setAttribute('data-tema', t);
  } catch (e) { /* sin almacenamiento */ }
})();
