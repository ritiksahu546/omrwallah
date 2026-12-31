// Request deadline helper — bahar ki API (Supabase/Google/Upstash) atke to
// hamari Vercel function bhi latki na rahe. Har server fetch par samay-seema.

export const SERVER_FETCH_TIMEOUT_MS = 10_000;

/**
 * fetchFn ko deadline ke saath chalao. Caller ka apna signal ho to uska
 * abort bhi samman hoga; deadline par request abort ho jayegi.
 */
export async function fetchWithDeadline(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit = {},
  timeoutMs: number = SERVER_FETCH_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const callerSignal = init.signal;
  const onCallerAbort = () => controller.abort();
  if (callerSignal) {
    if (callerSignal.aborted) controller.abort();
    else callerSignal.addEventListener('abort', onCallerAbort, { once: true });
  }
  try {
    return await fetchFn(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    callerSignal?.removeEventListener('abort', onCallerAbort);
  }
}
