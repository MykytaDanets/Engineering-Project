import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { initTheme } from './theme';

initTheme();

//after a new version is deployed, an open tab asks for page files that no longer exist. Reload once to get the new ones
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('reloadedAt'));
  if (Date.now() - last < 60000 || !navigator.onLine) return;
  event.preventDefault();
  sessionStorage.setItem('reloadedAt', Date.now());
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
