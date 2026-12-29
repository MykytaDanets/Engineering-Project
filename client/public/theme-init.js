//sets the theme before the first paint, the rest is in src/theme.js. A file of its own, because the security policy blocks inline scripts
(function () {
  const saved = localStorage.getItem('theme');
  const systemTheme = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = saved === 'light' || saved === 'dark' ? saved : systemTheme;
})();
