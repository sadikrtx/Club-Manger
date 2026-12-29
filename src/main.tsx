import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initAutoUpdateAndVersionCheck} from './lib/appVersion.ts';
import {initErrorTracker} from './lib/errorTracker.ts';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    const key = 'cm_preload_retry_at';
    const last = Number(window.sessionStorage.getItem(key) || '0');
    if (Date.now() - last < 15_000) return;
    window.sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // ignore storage errors
  }
  if (typeof window.caches !== 'undefined') {
    void window.caches
      .keys()
      .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
      .finally(() => window.location.reload());
  } else {
    window.location.reload();
  }
});

initErrorTracker();
initAutoUpdateAndVersionCheck();

createRoot(document.getElementById('root')!).render(<App />);
