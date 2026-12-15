// Runs before the popup paints so the saved palette and theme never flash.
// A page can pin its theme with data-theme-lock (the welcome tour is always light).
// popup.js stores the resolved color variables in localStorage after each change.
(function () {
  try {
    var root = document.documentElement;
    var theme = root.getAttribute('data-theme-lock') || localStorage.getItem('nc-theme');
    var dark = theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    var vars = JSON.parse(localStorage.getItem(dark ? 'nc-vars-dark' : 'nc-vars-light') || 'null');
    if (vars) Object.keys(vars).forEach(function (k) { root.style.setProperty('--' + k, vars[k]); });
  } catch (e) {
    // Storage can be unavailable; the stylesheet's French Blue colors still apply.
  }
})();
