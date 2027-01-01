// Health check handler — catalog function par dispatch hota hai
// (alag serverless function nahi badhta, Hobby limit).
// Shallow: sirf zinda hai + version. Deep (?deep=1): DB ping,
// 30s memo + rate limit, error/env kabhi bahar nahi.

export interface HealthRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
}
export interface HealthResponse {
  status: (code: number) => HealthResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

export interface HealthDeps {
  pingDb: () => Promise<{ configured: boolean; reachable: boolean; latencyMs: number | null }>;
  checkRateLimit?: (key: string, limit: number, windowMs: number, now: number) => { allowed: boolean };
  getClientIp?: (headers: Record<string, string | string[] | undefined>) => string;
  now?: () => number;
}

let deepMemo: { at: number; result: { configured: boolean; reachable: boolean; latencyMs: number | null } } | null = null;

export function resetHealthMemoForTests(): void {
  deepMemo = null;
}

export function createHealthHandler(deps: HealthDeps) {
  return async function healthHandler(req: HealthRequest, res: HealthResponse) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Robots-Tag', 'noindex');
    const method = String(req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return res.status(405).json({ ok: false, error: 'Method not allowed.' });
    }
    const now = deps.now ? deps.now() : Date.now();
    const version = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null;
    const rzpKey = (process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpay = rzpKey.startsWith('rzp_live_') ? 'live' : rzpKey.startsWith('rzp_test_') ? 'test' : 'missing';
    let deep = false;
    try {
      const url = new URL(req.url || '/', 'https://omrwallah.in');
      deep = url.searchParams.get('deep') === '1';
    } catch {
      deep = false;
    }
    if (!deep) {
      return res.status(200).json({
        ok: true,
        service: 'omrwallah-api',
        time: new Date(now).toISOString(),
        version,
        razorpay,
      });
    }
    if (deps.checkRateLimit && deps.getClientIp) {
      const rl = deps.checkRateLimit(`health-deep:${deps.getClientIp(req.headers || {})}`, 30, 60_000, now);
      if (!rl.allowed) return res.status(429).json({ ok: false, error: 'Too many requests.' });
    }
    if (!deepMemo || now - deepMemo.at > 30_000) {
      let result: { configured: boolean; reachable: boolean; latencyMs: number | null };
      try {
        result = await deps.pingDb();
      } catch {
        result = { configured: true, reachable: false, latencyMs: null };
      }
      deepMemo = { at: now, result };
    }
    const db = deepMemo.result;
    return res.status(db.reachable ? 200 : 503).json({
      ok: db.reachable,
      service: 'omrwallah-api',
      time: new Date(now).toISOString(),
      version,
      razorpay,
      db,
    });
  };
}
