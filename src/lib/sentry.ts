// Sentry error tracking — halka setup.
// Sirf production me aur DSN (Vercel env VITE_SENTRY_DSN) ho tabhi chalta hai.
// SDK lazy/dynamic import se aata hai, taaki main bundle aur page speed par asar na pade.
// Personal data nahi bhejte: dataCollection sab band (purana sendDefaultPii:false ka naya roop)
// + beforeSend me user/headers/cookies saaf.

import { isChunkLoadError } from './chunkLoadRecovery';

type SentryModule = typeof import('@sentry/react');

let sentryPromise: Promise<SentryModule | null> | null = null;
let sentryReady = false;

export function isSentryReady(): boolean {
  return sentryReady;
}

function loadSentry(): Promise<SentryModule | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!import.meta.env.PROD) return Promise.resolve(null);

  const dsn = String(import.meta.env.VITE_SENTRY_DSN || '').trim();
  if (!dsn) return Promise.resolve(null);

  if (!sentryPromise) {
    sentryPromise = import('@sentry/react')
      .then((Sentry) => {
        Sentry.init({
          dsn,
          // Deploy ke baad purana chunk 404 noise hai, asal crash nahi —
          // page khud ek baar reload karke theek ho jata hai.
          ignoreErrors: [
            /Failed to fetch dynamically imported module/i,
            /Importing a module script failed/i,
            /Loading chunk [\w-]+ failed/i,
            /ChunkLoadError/i,
          ],
          environment: 'production',
          tracesSampleRate: 0.1,
          dataCollection: {
            userInfo: false,
            cookies: false,
            httpHeaders: false,
            httpBodies: [],
            urlQueryParams: false,
            stackFrameVariables: false,
          },
          beforeSend(event) {
            // Chunk-load noise Sentry me mat bhejo (ignoreErrors ke upar
            // dusri parat, taaki koi variant bhi fisal na jaye).
            const exceptionValues = event.exception?.values || [];
            const isChunkNoise =
              exceptionValues.some(
                (value) =>
                  value.type === 'ChunkLoadError' ||
                  isChunkLoadError(value.value || '')
              ) || isChunkLoadError(event.message || '');
            if (isChunkNoise) return null;
            // Extra suraksha: koi personal data bahar na jaye.
            delete event.user;
            if (event.request) {
              delete event.request.headers;
              delete event.request.cookies;
              delete event.request.data;
            }
            return event;
          },
        });
        sentryReady = true;
        return Sentry;
      })
      .catch(() => null);
  }
  return sentryPromise;
}

/** Page load ke baad idle time me Sentry shuru karo (speed par asar na pade). */
export function initSentry(): void {
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;
  if (!String(import.meta.env.VITE_SENTRY_DSN || '').trim()) return;

  const start = () => {
    void loadSentry();
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 4000 });
  } else {
    window.setTimeout(start, 1500);
  }
}

/** Error boundary se crash report karo; Sentry abhi load na hua ho to pehle load karke bhejo. */
export function captureError(error: unknown, componentStack?: string): void {
  // Chunk-load fail auto-reload se theek hota hai, report mat karo.
  if (isChunkLoadError(error)) return;
  void loadSentry().then((Sentry) => {
    if (!Sentry) return;
    Sentry.captureException(error, {
      contexts: componentStack ? { react: { componentStack } } : undefined,
    });
  });
}
