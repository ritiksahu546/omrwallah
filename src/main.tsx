import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/common/AppErrorBoundary.tsx';
import { initSentry } from './lib/sentry.ts';
import './index.css';

// Sentry error tracking: sirf production + DSN ho tab, idle time me lazy load.
initSentry();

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

if (typeof window !== 'undefined') {
  const seenErrors = new Set<string>();
  const reportError = (kind: string, message: string) => {
    const key = `${kind}:${message.slice(0, 120)}`;
    if (seenErrors.has(key) || seenErrors.size > 20) return;
    seenErrors.add(key);
    console.error('[OMRWallah error]', kind, message.slice(0, 300), window.location.pathname);
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    gtag?.('event', 'app_error', { error_kind: kind, error_message: message.slice(0, 120), page_path: window.location.pathname });
  };
  window.addEventListener('error', (e) => reportError('window_error', e.message || 'unknown'));
  window.addEventListener('unhandledrejection', (e) =>
    reportError('unhandled_rejection', e.reason instanceof Error ? e.reason.message : String(e.reason || 'unknown'))
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
