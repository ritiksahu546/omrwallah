/**
 * Service worker registration — catch ke saath.
 *
 * 31 Dec 20:42 IST Sentry error (/neet-omr-sheet):
 * "Failed to register a ServiceWorker ... An unknown error occurred
 * when fetching the script."
 * Live sw.js usi samay 200 de raha tha — ye ek pal ka network/deploy
 * window fetch fail tha. vite-plugin-pwa ka auto registerSW.js bina
 * .catch ke register karta tha, isliye wo chhota fail unhandled
 * rejection bankar Sentry me gaya. Student ko kuch nahi dikha, page
 * chalta raha; SW na lage to sirf offline cache nahi milta, agle
 * visit par registration apne aap fir try ho jata hai.
 */

const SW_REGISTRATION_ERROR_PATTERNS = [
  /failed to register a serviceworker/i,
  /unknown error occurred when fetching the script/i,
];

/** SW registration fetch-fail noise hai ya nahi (Sentry/GA filter ke liye). */
export function isServiceWorkerRegistrationError(value: unknown): boolean {
  const message =
    value instanceof Error ? value.message : typeof value === 'string' ? value : '';
  if (!message) return false;
  return SW_REGISTRATION_ERROR_PATTERNS.some((p) => p.test(message));
}

/** Production me page load ke baad SW register karo; fail ho to chup raho. */
export function registerServiceWorker(): void {
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;
  if (!('serviceWorker' in navigator)) return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ek pal ka fetch fail hai to agle visit par fir try hoga.
      // Report karne layak nahi — page bina SW ke bhi poora chalta hai.
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
