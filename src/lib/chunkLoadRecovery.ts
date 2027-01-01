import { lazy, type ComponentType } from 'react';

/**
 * Chunk-load recovery — deploy ke baad purana cached index.html purane
 * chunk hash maangta hai, wo 404 ho jata hai aur student ko error screen
 * dikhti hai. Iska ilaaj: ek baar apne aap reload (naya index.html milega),
 * lekin reload loop bilkul nahi.
 *
 * Guard sessionStorage me timestamp ke saath rehta hai: 10 minute ke andar
 * dusra auto-reload nahi hoga (dusri baar fail = normal error boundary),
 * 10 minute baad naya deploy aaye to phir ek reload mil sakta hai.
 */

export const CHUNK_RELOAD_GUARD_KEY = 'omrwallah_chunk_reload_v28';
// 1 Jan 2027: ek hi session me kai deploy hue, 10-minute guard dusre
// deploy ke stale chunk par reload rok raha tha aur 10 pages error dikha
// rahe the. 60s guard loop bhi rokta hai (reload ke baad wahi chunk fir
// fail ho to error boundary) aur naya deploy jaldi recover bhi ho jata hai.
export const CHUNK_RELOAD_GUARD_WINDOW_MS = 60 * 1000;

// Is page-load me reload shuru ho chuka hai ya nahi. Reload par reset ho
// jata hai, isliye loop/boundary wala purana vyavhaar nahi badalta.
let reloadStartedThisLoad = false;
export function isChunkReloadStarted(): boolean { return reloadStartedThisLoad; }
// Test ke liye reset (production me call nahi hota)
export function __resetChunkReloadStartedForTest(): void { reloadStartedThisLoad = false; }

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /error loading dynamically imported module/i,
  /importing a module script failed/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /failed to load module script/i,
  /dynamically imported module/i,
];

/** Error chunk-load failure hai ya nahi (browser variants samet). */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const name =
    typeof error === 'object' && 'name' in error ? String((error as { name?: unknown }).name || '') : '';
  if (name === 'ChunkLoadError') return true;
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : typeof error === 'object' && 'message' in error
          ? String((error as { message?: unknown }).message || '')
          : '';
  if (!message) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export interface ChunkReloadStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function defaultStorage(): ChunkReloadStorage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

/**
 * Auto-reload ki ijazat hai ya nahi. Guard me pichhle reload ka timestamp
 * hai aur wo 10 minute ke andar hai to nahi — loop nahi banega.
 * Storage na mile (private mode restriction) to bhi reload nahi karte,
 * warna har fail par loop ban sakta hai.
 */
export function shouldAutoReloadForChunk(
  storage: ChunkReloadStorage | null = defaultStorage(),
  nowMs: number = Date.now()
): boolean {
  if (!storage) return false;
  try {
    const raw = storage.getItem(CHUNK_RELOAD_GUARD_KEY);
    if (!raw) return true;
    const last = Number(raw);
    if (!Number.isFinite(last) || last <= 0) return true;
    return nowMs - last >= CHUNK_RELOAD_GUARD_WINDOW_MS;
  } catch {
    return false;
  }
}

/** Reload se PEHLE guard set karo, taaki reload ke baad bhi loop na bane. */
export function markChunkAutoReload(
  storage: ChunkReloadStorage | null = defaultStorage(),
  nowMs: number = Date.now()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(CHUNK_RELOAD_GUARD_KEY, String(nowMs));
    return true;
  } catch {
    return false;
  }
}

export interface ChunkRecoveryDeps {
  storage?: ChunkReloadStorage | null;
  nowMs?: number;
  reload?: () => void;
}

/**
 * Chunk error par ek baar reload karo. True matlab reload shuru ho gaya
 * (caller error screen/Sentry/GA4 noise na bheje). False matlab ya to
 * chunk error nahi hai, ya guard ne roka hai (normal error boundary dikhao).
 */
export function recoverFromChunkLoadError(error: unknown, deps: ChunkRecoveryDeps = {}): boolean {
  if (!isChunkLoadError(error)) return false;
  const storage = deps.storage !== undefined ? deps.storage : defaultStorage();
  const nowMs = deps.nowMs ?? Date.now();
  if (!shouldAutoReloadForChunk(storage, nowMs)) return false;
  if (!markChunkAutoReload(storage, nowMs)) return false;
  const reload =
    deps.reload ??
    (() => {
      if (typeof window === 'undefined') return;
      // Sirf reload kaafi nahi: service worker purani cached HTML de sakta
      // hai jo fir purana chunk maangegi. Pehle apni page/asset caches
      // saaf karo aur SW update check karo, fir reload. Kuch atke to
      // 1.5s me reload har haal me hoga.
      let done = false;
      const go = () => { if (!done) { done = true; window.location.reload(); } };
      setTimeout(go, 1500);
      (async () => {
        try {
          if ('caches' in window) {
            const keys = await window.caches.keys();
            await Promise.all(keys.filter((k) => k.startsWith('omrwallah-')).map((k) => window.caches.delete(k)));
          }
          const reg = await navigator.serviceWorker?.getRegistration('/');
          await reg?.update().catch(() => {});
        } catch { /* cache saaf na ho to bhi reload karo */ }
        go();
      })();
    });
  reloadStartedThisLoad = true;
  reload();
  return true;
}

/**
 * React.lazy ka wrapper: dynamic import fail (purana chunk 404) par
 * ek baar auto-reload, aur reload hone tak Suspense fallback (loading)
 * hi dikhta rahe — error screen / safed jhatka nahi. Guard rok de to
 * error aage jaata hai aur normal error boundary dikhta hai.
 */
export function lazyWithRecovery<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): ReturnType<typeof lazy<T>> {
  return lazy(async () => {
    try {
      return await factory();
    } catch (error) {
      if (recoverFromChunkLoadError(error) || (isChunkLoadError(error) && reloadStartedThisLoad)) {
        // Reload ho raha hai; tab tak loading fallback hi rahe.
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}

/**
 * Vite preload (modulepreload link) fail par bhi wahi ek-reload guard.
 * main.tsx se ek baar call hota hai.
 */
export function installChunkLoadRecovery(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', () => {
    // preventDefault KABHI mat karo: Vite ka preload helper defaultPrevented
    // dekh kar error nigal leta hai aur import() undefined resolve hota hai,
    // fir .then(m => m.PageName) par TypeError aata hai (Sentry OMRWALLAH-3,
    // /creator). Reload shuru karo, asal chunk error throw hone do —
    // lazyWithRecovery use pakad kar loading fallback rakhega.
    recoverFromChunkLoadError(new Error('Failed to fetch dynamically imported module'));
  });
}
