import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Recover cleanly if a client has an older cached HTML shell referencing a retired lazy chunk hash
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    const reloadFlag = 'omrwallah_chunk_reload_v27';
    try {
      if (!sessionStorage.getItem(reloadFlag)) {
        sessionStorage.setItem(reloadFlag, String(Date.now()));
        event.preventDefault();
        window.location.reload();
      }
    } catch {
      // Fallback if sessionStorage is restricted
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
