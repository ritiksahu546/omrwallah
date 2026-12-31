import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import AppErrorBoundary from './components/common/AppErrorBoundary.tsx';
import { captureError, initSentry, isEmptyRejectionValue, isSentryReady } from './lib/sentry.ts';
import { isServiceWorkerRegistrationError, registerServiceWorker } from './lib/serviceWorker.ts';
import { installChunkLoadRecovery, isChunkLoadError } from './lib/chunkLoadRecovery.ts';
import './index.css';

// Sentry error tracking: sirf production + DSN ho tab, idle time me lazy load.
initSentry();

// PWA service worker: catch ke saath register (auto registerSW.js bina
// catch ke tha, ek pal ka sw.js fetch fail Sentry me jata tha).
registerServiceWorker();

// Deploy ke baad purana cached index.html purana chunk maange to ek baar
// auto-reload (sessionStorage timestamp guard, 10 min me dusra nahi).
// React.lazy wale chunk fail lazyWithRecovery + error boundary sambhalte hain.
installChunkLoadRecovery();

if (typeof window !== 'undefined') {
  const seenErrors = new Set<string>();
  // Benign browser/third-party noise GA4 app_error me mat bhejo —
  // asal crash Sentry me jayega, ye sirf ginati kharab karte the.
  const isBenignError = (message: string, name = '') =>
    name === 'AbortError' ||
    isChunkLoadError(message) ||
    isServiceWorkerRegistrationError(message) ||
    name === 'ChunkLoadError' ||
    /ResizeObserver loop|Script error\.?$|vite:preloadError/i.test(message) ||
    // Deploy-window me purana chunk undefined resolve hone par aane wala
    // named-export TypeError (OMRWALLAH-3/5) — asal wajah chunk 404 thi,
    // fix ca67726 se band hai; purane cached page se aaye to ginati na bigde.
    /Cannot read properties of undefined \(reading '[A-Za-z]+Page'\)/.test(message) ||
    /undefined is not an object \(evaluating '[^']*\.[A-Za-z]+Page'\)/.test(message);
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
    // Dusri site ki script (gtag/ads/extension injector) ka error hamara
    // app_error nahi hai — 31 Dec ke 14 events me yahi shor ghula tha.
    if (filename) {
      try {
        const host = new URL(filename).hostname;
        if (!/(^|\.)omrwallah\.in$/i.test(host) && host !== 'localhost') return;
      } catch { /* relative filename = apni script, aage badho */ }
    }
    const source = filename
      ? `${filename.split('/').pop()?.split('?')[0] || ''}:${e.lineno || 0}`
      : '';
    reportError('window_error', e.message || 'unknown', {
      name: e.error instanceof Error ? e.error.name : '',
      source,
      error: e.error,
    });
  });
  window.addEventListener('unhandledrejection', (e) => {
    // Khaali rejection (reason undefined/null) aam taur par third-party
    // script/extension ka noise hai — GA4 app_error 'unknown' se ginati
    // kharab hoti thi. Message wala asal error pehle ki tarah report hoga.
    if (isEmptyRejectionValue(e.reason)) return;
    reportError(
      'unhandled_rejection',
      e.reason instanceof Error ? e.reason.message : String(e.reason || 'unknown'),
      { name: e.reason instanceof Error ? e.reason.name : '', error: e.reason }
    );
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
