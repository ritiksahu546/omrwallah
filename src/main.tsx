import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/common/AppErrorBoundary.tsx';
import { captureError, initSentry, isSentryReady } from './lib/sentry.ts';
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
  // Benign browser/third-party noise GA4 app_error me mat bhejo —
  // asal crash Sentry me jayega, ye sirf ginati kharab karte the.
  const isBenignError = (message: string, name = '') =>
    name === 'AbortError' ||
    /ResizeObserver loop|Script error\.?$|Loading chunk|ChunkLoadError|dynamically imported module|vite:preloadError/i.test(
      message
    );
  const reportError = (
    kind: string,
    message: string,
    extra: { name?: string; source?: string; error?: unknown } = {}
  ) => {
    if (isBenignError(message, extra.name)) return;
    const key = `${kind}:${extra.name || ''}:${message.slice(0, 120)}:${extra.source || ''}`;
    if (seenErrors.has(key) || seenErrors.size > 20) return;
    seenErrors.add(key);
    console.error('[OMRWallah error]', kind, message.slice(0, 300), window.location.pathname);
    const gtag = (window as unknown as { gtag?: (...args: unknown[]) => void }).gtag;
    gtag?.('event', 'app_error', {
      error_kind: kind,
      error_name: (extra.name || '').slice(0, 60),
      error_message: message.slice(0, 120),
      error_source: (extra.source || '').slice(0, 120),
      page_path: window.location.pathname,
    });
    // Sentry idle-load se pehle aaya error kho na jaye; ready ho to
    // Sentry ka apna handler pakdega, duplicate nahi bhejte.
    if (!isSentryReady() && extra.error) captureError(extra.error);
  };
  window.addEventListener('error', (e) => {
    const filename = String(e.filename || '');
    if (/^(chrome|moz|safari-web)-extension:/i.test(filename)) return;
    const source = filename
      ? `${filename.split('/').pop()?.split('?')[0] || ''}:${e.lineno || 0}`
      : '';
    reportError('window_error', e.message || 'unknown', {
      name: e.error instanceof Error ? e.error.name : '',
      source,
      error: e.error,
    });
  });
  window.addEventListener('unhandledrejection', (e) =>
    reportError(
      'unhandled_rejection',
      e.reason instanceof Error ? e.reason.message : String(e.reason || 'unknown'),
      { name: e.reason instanceof Error ? e.reason.name : '', error: e.reason }
    )
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
