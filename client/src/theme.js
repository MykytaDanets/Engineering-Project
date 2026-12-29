const KEY = 'theme';
const BAR_COLORS = { dark: '#111827', light: '#ffffff' };
const systemLight = window.matchMedia('(prefers-color-scheme: light)');

export const THEMES = [
  ['system', 'System'],
  ['light', 'Light'],
  ['dark', 'Dark'],
];

export function getTheme() {
  const stored = localStorage.getItem(KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function applyTheme() {
  const choice = getTheme();
  const theme = choice === 'system' ? (systemLight.matches ? 'light' : 'dark') : choice;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR_COLORS[theme]);
}

export function setTheme(choice) {
  if (choice === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, choice);
  applyTheme();
}

export function initTheme() {
  applyTheme();
  systemLight.addEventListener('change', applyTheme);
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) applyTheme();
  });
}
