import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fetchWithDeadline } from './fetchDeadline.js';

export interface DecodedFirebaseIdToken {
  uid: string;
  email?: string;
  emailVerified: boolean;
  authTime: number; // Unix seconds
  iat: number; // Unix seconds
  exp: number; // Unix seconds
  aud: string;
  iss: string;
  sub: string;
}

export interface ServerProjectConfig {
  projectId: string;
  projectNumber: string;
  firestoreDatabaseId: string;
  storageBucket: string;
}

export type AppCheckEnforcementMode = 'off' | 'monitor' | 'enforce';

export interface AppCheckVerificationResult {
  allowed: boolean;
  verified: boolean;
  mode: AppCheckEnforcementMode;
  appId?: string;
  status?: number;
  code?: string;
  error?: string;
  reason?: string;
}

export interface RevocationCheckResult {
  ok: boolean;
  status?: number;
  code?: string;
  error?: string;
}

export interface SafeJsonParseResult<T> {
  ok: boolean;
  data?: T;
  status?: number;
  code?: string;
  error?: string;
}

export type FetchLike = typeof fetch;

interface CachedCerts {
  certs: Record<string, string>;
  expiresAt: number;
}

interface CachedJwks {
  keys: Array<{
    kid?: string;
    kty?: string;
    n?: string;
    e?: string;
    alg?: string;
    use?: string;
  }>;
  expiresAt: number;
}

interface CachedAccessToken {
  accessToken: string;
  expiresAt: number;
}

let cachedCerts: CachedCerts | null = null;
let cachedSecureTokenJwks: CachedJwks | null = null;
let cachedAppCheckJwks: CachedJwks | null = null;
let cachedAccessToken: CachedAccessToken | null = null;
let cachedConfig: ServerProjectConfig | null = null;

// Sliding-window in-memory rate limiter (bounded map size to prevent memory exhaustion)
const rateLimitBuckets = new Map<string, number[]>();
const MAX_RATE_LIMIT_KEYS = 5000;

export function resetServerAuthCachesForTests(): void {
  cachedCerts = null;
  cachedSecureTokenJwks = null;
  cachedAppCheckJwks = null;
  cachedAccessToken = null;
  cachedConfig = null;
  rateLimitBuckets.clear();
}

export function getClientIp(headers: Record<string, string | string[] | undefined>): string {
  const fwd = headers['x-forwarded-for'] ?? headers['X-Forwarded-For'];
  const rawFwd = Array.isArray(fwd) ? fwd[0] : fwd;
  if (rawFwd && typeof rawFwd === 'string') {
    const first = rawFwd.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = headers['x-real-ip'] ?? headers['X-Real-Ip'];
  const rawReal = Array.isArray(realIp) ? realIp[0] : realIp;
  if (rawReal && typeof rawReal === 'string') {
    return rawReal.trim().slice(0, 64);
  }
  return 'unknown';
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  if (rateLimitBuckets.size >= MAX_RATE_LIMIT_KEYS && !rateLimitBuckets.has(key)) {
    // Evict oldest bucket entries
    const cutoff = nowMs - windowMs;
    for (const [k, stamps] of rateLimitBuckets.entries()) {
      const fresh = stamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        rateLimitBuckets.delete(k);
      } else {
        rateLimitBuckets.set(k, fresh);
      }
      if (rateLimitBuckets.size < MAX_RATE_LIMIT_KEYS * 0.8) break;
    }
    if (rateLimitBuckets.size >= MAX_RATE_LIMIT_KEYS) {
      const firstKey = rateLimitBuckets.keys().next().value;
      if (firstKey !== undefined) rateLimitBuckets.delete(firstKey);
    }
  }

  const cutoff = nowMs - windowMs;
  const existing = (rateLimitBuckets.get(key) || []).filter((t) => t > cutoff);
  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateLimitBuckets.set(key, existing);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  existing.push(nowMs);
  rateLimitBuckets.set(key, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.length),
    retryAfterSeconds: 0,
  };
}

export function parseJsonBodySafe<T = Record<string, unknown>>(
  rawBody: unknown,
  maxBytes = 64 * 1024
): SafeJsonParseResult<T> {
  if (rawBody === undefined || rawBody === null || rawBody === '') {
    return { ok: true, data: {} as T };
  }

  if (typeof rawBody === 'string') {
    const byteLen = Buffer.byteLength(rawBody, 'utf8');
    if (byteLen > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `Request payload exceeds maximum allowed size (${maxBytes} bytes).`,
      };
    }
    try {
      const parsed = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_JSON_OBJECT',
          error: 'Request body must be a JSON object.',
        };
      }
      return { ok: true, data: parsed as T };
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'MALFORMED_JSON',
        error: 'Malformed JSON request body.',
      };
    }
  }

  if (Buffer.isBuffer(rawBody)) {
    if (rawBody.byteLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        error: `Request payload exceeds maximum allowed size (${maxBytes} bytes).`,
      };
    }
    return parseJsonBodySafe<T>(rawBody.toString('utf8'), maxBytes);
  }

  if (typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    try {
      const serialized = JSON.stringify(rawBody);
      if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
        return {
          ok: false,
          status: 413,
          code: 'PAYLOAD_TOO_LARGE',
          error: `Request payload exceeds maximum allowed size (${maxBytes} bytes).`,
        };
      }
      return { ok: true, data: rawBody as T };
    } catch {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_BODY',
        error: 'Request body could not be processed.',
      };
    }
  }

  return {
    ok: false,
    status: 400,
    code: 'INVALID_JSON_OBJECT',
    error: 'Request body must be a JSON object.',
  };
}

export function getServerProjectConfig(): ServerProjectConfig {
  if (cachedConfig) return cachedConfig;

  let fileConfig: Record<string, string> = {};
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      fileConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, string>;
    }
  } catch {
    // Fall back to environment variables
  }

  cachedConfig = {
    projectId: process.env.FIREBASE_PROJECT_ID || fileConfig.projectId || 'omrwallah',
    projectNumber:
      process.env.FIREBASE_PROJECT_NUMBER ||
      fileConfig.messagingSenderId ||
      '',
    firestoreDatabaseId:
      process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
      fileConfig.firestoreDatabaseId ||
      '(default)',
    storageBucket:
      process.env.FIREBASE_STORAGE_BUCKET ||
      fileConfig.storageBucket ||
      'omrwallah.firebasestorage.app',
  };
  return cachedConfig;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function getFirebasePublicCerts(fetchFn: FetchLike = fetch): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const res = await fetchWithDeadline(
    fetchFn,
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase public signing certificates (HTTP ${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;

  cachedCerts = { certs, expiresAt: now + ttlMs };
  return certs;
}

async function getFirebaseAppCheckJwks(fetchFn: FetchLike = fetch): Promise<CachedJwks['keys']> {
  const now = Date.now();
  if (cachedAppCheckJwks && cachedAppCheckJwks.expiresAt > now) {
    return cachedAppCheckJwks.keys;
  }

  const res = await fetchWithDeadline(fetchFn, 'https://firebaseappcheck.googleapis.com/v1/jwks');
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase App Check JWKS (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as { keys?: CachedJwks['keys'] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;

  cachedAppCheckJwks = { keys, expiresAt: now + ttlMs };
  return keys;
}


// Cloudflare Workers (nodejs_compat) me node:crypto createVerify ko x509
// certificate PEM dena bharosemand nahi hai — live Vercel (Node) par chalta
// hai, preview par valid Firebase token bhi verify fail ho raha tha.
// Isliye default path Google ke JWKS + WebCrypto subtle.verify hai, jo
// Node aur Workers dono par ek jaisa chalta hai. x509 PEM path sirf
// certsLoader (tests) aur JWKS na mile tab fallback ke liye rakha hai.
async function getSecureTokenJwks(
  fetchFn: FetchLike = fetch,
  forceRefresh = false,
): Promise<CachedJwks['keys']> {
  const now = Date.now();
  if (!forceRefresh && cachedSecureTokenJwks && cachedSecureTokenJwks.expiresAt > now) {
    return cachedSecureTokenJwks.keys;
  }
  const res = await fetchWithDeadline(
    fetchFn,
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
  );
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase securetoken JWKS (HTTP ${res.status}).`);
  }
  const data = (await res.json()) as { keys?: CachedJwks['keys'] };
  const keys = Array.isArray(data.keys) ? data.keys : [];
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedSecureTokenJwks = { keys, expiresAt: now + ttlMs };
  return keys;
}

async function verifyRs256WithJwks(
  kid: string,
  signingInput: string,
  signature: Buffer,
  fetchFn: FetchLike,
): Promise<boolean> {
  let keys = await getSecureTokenJwks(fetchFn);
  let jwk = keys.find((k) => k.kid === kid && k.kty === 'RSA' && k.n && k.e);
  if (!jwk) {
    // Key rotation: cache purana ho sakta hai, ek baar fresh leke dekho.
    keys = await getSecureTokenJwks(fetchFn, true);
    jwk = keys.find((k) => k.kid === kid && k.kty === 'RSA' && k.n && k.e);
  }
  if (!jwk) throw new Error('Unknown Firebase signing key ID.');
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WebCrypto subtle uplabdh nahi hai.');
  const key = await subtle.importKey(
    'jwk',
    { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', use: 'sig' },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  return subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    new Uint8Array(signature),
    new TextEncoder().encode(signingInput),
  );
}

/**
 * Cryptographically verifies a Firebase Auth ID Token (RS256) against Google's official
 * securetoken x509 public keys and validates aud, iss, exp, iat, and sub.
 */
export async function verifyFirebaseIdToken(
  rawToken: string,
  expectedProjectId?: string,
  options?: {
    fetchFn?: FetchLike;
    certsLoader?: () => Promise<Record<string, string>>;
    nowSeconds?: number;
  }
): Promise<DecodedFirebaseIdToken> {
  const token = rawToken.trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase ID token format.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<string, unknown>;
  } catch {
    throw new Error('Malformed Firebase ID token encoding.');
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported Firebase ID token algorithm or missing key ID.');
  }

  const signature = base64UrlDecode(sigB64);
  let signatureOk = false;
  if (options?.certsLoader) {
    const certs = await options.certsLoader();
    const certPem = certs[header.kid];
    if (!certPem) {
      throw new Error('Unknown Firebase signing key ID.');
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    signatureOk = verifier.verify(certPem, signature);
  } else {
    try {
      signatureOk = await verifyRs256WithJwks(
        header.kid,
        `${headerB64}.${payloadB64}`,
        signature,
        options?.fetchFn || fetch,
      );
    } catch (jwksErr) {
      // JWKS path hi fail ho (network/key na mile) to purana x509 PEM
      // path fallback; signature galat hone par verify false deta hai,
      // throw nahi karta, isliye galat token yahan se pass nahi hoga.
      console.warn('Firebase JWKS verify path fail, x509 fallback:', jwksErr instanceof Error ? jwksErr.message : 'unknown');
      const certs = await getFirebasePublicCerts(options?.fetchFn || fetch);
      const certPem = certs[header.kid];
      if (!certPem) {
        throw new Error('Unknown Firebase signing key ID.');
      }
      const verifier = crypto.createVerify('RSA-SHA256');
      verifier.update(`${headerB64}.${payloadB64}`);
      verifier.end();
      signatureOk = verifier.verify(certPem, signature);
    }
  }
  if (!signatureOk) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const projectId = expectedProjectId || getServerProjectConfig().projectId;
  const nowSec = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const authTime = Number(payload.auth_time || 0);
  const aud = String(payload.aud || '');
  const iss = String(payload.iss || '');
  const sub = String(payload.sub || '');

  if (!sub || sub.length > 128) {
    throw new Error('Firebase ID token missing valid subject UID.');
  }
  if (aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (!exp || exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (!iat || iat > nowSec + 300) {
    throw new Error('Firebase ID token issued-at timestamp is invalid.');
  }

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: Boolean(payload.email_verified),
    authTime,
    iat,
    exp,
    aud,
    iss,
    sub,
  };
}

/**
 * Verifies that a decoded Firebase Auth ID token has NOT been revoked or disabled
 * by checking Identity Toolkit accounts:lookup (validSince & disabled).
 */
export async function verifyFirebaseTokenNotRevoked(params: {
  projectId: string;
  uid: string;
  iat: number;
  accessToken: string;
  fetchFn?: FetchLike;
}): Promise<RevocationCheckResult> {
  const fetchFn = params.fetchFn || fetch;
  try {
    const res = await fetchWithDeadline(
      fetchFn,
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
        params.projectId
      )}/accounts:lookup`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${params.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ localId: [params.uid] }),
      }
    );

    if (!res.ok) {
      return {
        ok: false,
        status: 503,
        code: 'TOKEN_REVOCATION_CHECK_UNAVAILABLE',
        error: `Unable to verify token revocation status (HTTP ${res.status}).`,
      };
    }

    const payload = (await res.json()) as {
      users?: Array<{
        localId?: string;
        disabled?: boolean;
        validSince?: string | number;
      }>;
    };

    const userRecord = Array.isArray(payload.users)
      ? payload.users.find((u) => u.localId === params.uid) || payload.users[0]
      : undefined;

    if (!userRecord || userRecord.localId !== params.uid) {
      return {
        ok: false,
        status: 401,
        code: 'USER_NOT_FOUND',
        error: 'Authenticated user record no longer exists.',
      };
    }

    if (userRecord.disabled === true) {
      return {
        ok: false,
        status: 403,
        code: 'USER_DISABLED',
        error: 'This user account has been disabled.',
      };
    }

    const validSince = Number(userRecord.validSince || 0);
    // Firebase Identity Toolkit sets validSince (Unix seconds) whenever refresh tokens are revoked
    // or password/email changes. Any ID token issued strictly before validSince is revoked.
    if (Number.isFinite(validSince) && validSince > 0 && params.iat < validSince) {
      return {
        ok: false,
        status: 401,
        code: 'TOKEN_REVOKED',
        error: 'Your authentication session was revoked. Please sign in again.',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'TOKEN_REVOCATION_CHECK_UNAVAILABLE',
      error: 'Could not reach Firebase Auth to verify token revocation status.',
    };
  }
}

export function resolveAppCheckEnforcementMode(override?: string): AppCheckEnforcementMode {
  const raw = (override ?? process.env.APPCHECK_ENFORCEMENT_MODE ?? 'monitor')
    .trim()
    .toLowerCase();
  if (raw === 'enforce') return 'enforce';
  if (raw === 'off' || raw === 'disabled') return 'off';
  return 'monitor';
}

function getHeaderCaseInsensitive(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? String(v[0] || '') : String(v || '');
    }
  }
  return '';
}

/**
 * Verifies the X-Firebase-AppCheck JWT on custom server APIs using a safe staged rollout:
 * - APPCHECK_ENFORCEMENT_MODE=off     -> bypasses verification
 * - APPCHECK_ENFORCEMENT_MODE=monitor -> verifies token when provided, logs warnings on missing/invalid, allows request
 * - APPCHECK_ENFORCEMENT_MODE=enforce -> strictly requires a valid RS256 App Check token (HTTP 401 otherwise)
 */
export async function verifyFirebaseAppCheckToken(params: {
  headers: Record<string, string | string[] | undefined>;
  projectId: string;
  projectNumber: string;
  enforcementMode?: AppCheckEnforcementMode;
  fetchFn?: FetchLike;
  jwksLoader?: () => Promise<CachedJwks['keys']>;
  nowSeconds?: number;
}): Promise<AppCheckVerificationResult> {
  const mode = params.enforcementMode ?? resolveAppCheckEnforcementMode();
  if (mode === 'off') {
    return { allowed: true, verified: false, mode: 'off' };
  }

  const rawToken = getHeaderCaseInsensitive(params.headers, 'x-firebase-appcheck').trim();
  const rejectOrMonitor = (
    code: string,
    reason: string,
    error: string
  ): AppCheckVerificationResult => {
    if (mode === 'enforce') {
      return {
        allowed: false,
        verified: false,
        mode,
        status: 401,
        code,
        reason,
        error,
      };
    }
    return {
      allowed: true,
      verified: false,
      mode: 'monitor',
      code,
      reason,
    };
  };

  if (!rawToken) {
    return rejectOrMonitor(
      'APP_CHECK_REQUIRED',
      'missing_token',
      'Missing Firebase App Check token.'
    );
  }

  const parts = rawToken.split('.');
  if (parts.length !== 3) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'invalid_format',
      'Invalid Firebase App Check token format.'
    );
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string; typ?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
      typ?: string;
    };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Record<string, unknown>;
  } catch {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'malformed_encoding',
      'Malformed Firebase App Check token encoding.'
    );
  }

  if (header.alg !== 'RS256' || !header.kid) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'invalid_header',
      'Unsupported Firebase App Check token algorithm or missing key ID.'
    );
  }

  let keys: CachedJwks['keys'];
  try {
    keys = params.jwksLoader
      ? await params.jwksLoader()
      : await getFirebaseAppCheckJwks(params.fetchFn || fetch);
  } catch {
    return rejectOrMonitor(
      'APP_CHECK_JWKS_UNAVAILABLE',
      'jwks_fetch_failed',
      'Could not fetch Firebase App Check verification keys.'
    );
  }

  const jwk = keys.find((k) => k.kid === header.kid && k.kty === 'RSA' && k.n && k.e);
  if (!jwk) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'unknown_kid',
      'Unknown Firebase App Check signing key.'
    );
  }

  try {
    const publicKey = crypto.createPublicKey({
      key: { kty: 'RSA', n: jwk.n!, e: jwk.e! },
      format: 'jwk',
    });
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = base64UrlDecode(sigB64);
    if (!verifier.verify(publicKey, signature)) {
      return rejectOrMonitor(
        'INVALID_APP_CHECK_TOKEN',
        'bad_signature',
        'Invalid Firebase App Check token signature.'
      );
    }
  } catch {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'signature_error',
      'Firebase App Check signature verification failed.'
    );
  }

  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const sub = String(payload.sub || '');
  const iss = String(payload.iss || '');
  const audList = Array.isArray(payload.aud)
    ? payload.aud.map((a) => String(a))
    : typeof payload.aud === 'string'
    ? [payload.aud]
    : [];

  if (!sub) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'missing_sub',
      'Firebase App Check token missing subject app ID.'
    );
  }
  if (!exp || exp <= nowSec) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'expired',
      'Firebase App Check token has expired.'
    );
  }
  if (!iat || iat > nowSec + 300) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'invalid_iat',
      'Firebase App Check token issued-at time is invalid.'
    );
  }

  const expectedIss = params.projectNumber
    ? `https://firebaseappcheck.googleapis.com/${params.projectNumber}`
    : '';
  if (expectedIss && iss !== expectedIss) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'issuer_mismatch',
      'Firebase App Check token issuer mismatch.'
    );
  }

  const validAuds = new Set<string>([
    `projects/${params.projectId}`,
    ...(params.projectNumber ? [`projects/${params.projectNumber}`] : []),
  ]);
  const hasValidAud = audList.some((a) => validAuds.has(a));
  if (!hasValidAud) {
    return rejectOrMonitor(
      'INVALID_APP_CHECK_TOKEN',
      'audience_mismatch',
      'Firebase App Check token audience mismatch.'
    );
  }

  return {
    allowed: true,
    verified: true,
    mode,
    appId: sub,
  };
}

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function getServiceAccountFromEnv(): ServiceAccountCredentials | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as ServiceAccountCredentials;
      if (parsed.client_email && parsed.private_key) {
        return {
          client_email: parsed.client_email,
          private_key: parsed.private_key.replace(/\\n/g, '\n'),
          token_uri: parsed.token_uri || 'https://oauth2.googleapis.com/token',
        };
      }
    } catch {
      return null;
    }
  }

  const email = process.env.FIREBASE_CLIENT_EMAIL;
  const key = process.env.FIREBASE_PRIVATE_KEY;
  if (email && key) {
    return {
      client_email: email,
      private_key: key.replace(/\\n/g, '\n'),
      token_uri: 'https://oauth2.googleapis.com/token',
    };
  }

  return null;
}

/**
 * Mints a short-lived Google OAuth2 access token using a configured Firebase Service Account
 * (stored strictly in server-only Vercel env vars, never prefixed with VITE_).
 */
export async function getServerAccessToken(fetchFn: FetchLike = fetch): Promise<string | null> {
  const now = Date.now();
  if (cachedAccessToken && cachedAccessToken.expiresAt > now + 60_000) {
    return cachedAccessToken.accessToken;
  }

  const sa = getServiceAccountFromEnv();
  if (!sa) return null;

  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const iat = Math.floor(now / 1000);
  const exp = iat + 3600;

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: [
        'https://www.googleapis.com/auth/datastore',
        'https://www.googleapis.com/auth/identitytoolkit',
        'https://www.googleapis.com/auth/devstorage.read_write',
      ].join(' '),
      aud: tokenUri,
      iat,
      exp,
    })
  );

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claimSet}`);
  signer.end();
  const signature = base64UrlEncode(signer.sign(sa.private_key));
  const assertion = `${header}.${claimSet}.${signature}`;

  const res = await fetchWithDeadline(fetchFn, tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Failed to mint server Google access token (HTTP ${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) {
    throw new Error('Google OAuth token endpoint did not return an access_token.');
  }

  cachedAccessToken = {
    accessToken: data.access_token,
    expiresAt: now + Math.max(300, Number(data.expires_in || 3600)) * 1000,
  };
  return data.access_token;
}

export function extractBearerToken(authHeader?: string | string[]): string | null {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || typeof raw !== 'string') return null;
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/**
 * Helpers to encode/decode Firestore REST API Value objects cleanly.
 */
export function toFirestoreValue(val: unknown): Record<string, unknown> {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((v) => toFirestoreValue(v)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function toFirestoreFields(obj: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFirestoreValue(v);
  }
  return fields;
}

export function fromFirestoreValue(val: any): any {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return String(val.stringValue);
  if ('timestampValue' in val) return String(val.timestampValue);
  if ('arrayValue' in val) {
    const arr = val.arrayValue?.values;
    return Array.isArray(arr) ? arr.map((v: any) => fromFirestoreValue(v)) : [];
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function fromFirestoreDoc(docObj: any): Record<string, any> {
  const fields = docObj?.fields || {};
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

export function firestoreBaseUrl(config: ServerProjectConfig): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    config.projectId
  )}/databases/${encodeURIComponent(config.firestoreDatabaseId)}`;
}

export function firestoreDocumentName(config: ServerProjectConfig, relDocPath: string): string {
  const cleanRel = relDocPath.replace(/^\/+/, '');
  return `projects/${config.projectId}/databases/${config.firestoreDatabaseId}/documents/${cleanRel}`;
}

export async function firestoreRequest(
  config: ServerProjectConfig,
  accessToken: string,
  relativePath: string,
  init: RequestInit = {},
  fetchFn: FetchLike = fetch
): Promise<Response> {
  const url = `${firestoreBaseUrl(config)}/${relativePath.replace(/^\/+/, '')}`;
  return fetchWithDeadline(fetchFn, url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
}

export interface FirestoreBeginTxResult {
  ok: boolean;
  transaction?: string;
  httpStatus?: number;
  error?: string;
}

export async function firestoreBeginTransaction(
  config: ServerProjectConfig,
  accessToken: string,
  fetchFn: FetchLike = fetch
): Promise<FirestoreBeginTxResult> {
  try {
    const res = await firestoreRequest(
      config,
      accessToken,
      'documents:beginTransaction',
      {
        method: 'POST',
        body: JSON.stringify({ options: { readWrite: {} } }),
      },
      fetchFn
    );
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        error: `beginTransaction failed (HTTP ${res.status}).`,
      };
    }
    const payload = (await res.json()) as { transaction?: unknown };
    if (!payload || typeof payload.transaction !== 'string' || !payload.transaction.trim()) {
      return {
        ok: false,
        httpStatus: 502,
        error: 'Malformed beginTransaction response from Firestore.',
      };
    }
    return { ok: true, transaction: payload.transaction };
  } catch (err) {
    return {
      ok: false,
      httpStatus: 503,
      error: err instanceof Error ? err.message : 'Network error starting Firestore transaction.',
    };
  }
}

export type FirestoreTxGetResult =
  | { status: 'found'; data: Record<string, any>; updateTime?: string; raw: Record<string, any> }
  | { status: 'not_found' }
  | { status: 'error'; httpStatus: number; error: string };

export async function firestoreGetInTransaction(
  config: ServerProjectConfig,
  accessToken: string,
  relDocPath: string,
  transaction: string,
  fetchFn: FetchLike = fetch
): Promise<FirestoreTxGetResult> {
  try {
    const cleanRel = relDocPath.replace(/^\/+/, '');
    const res = await firestoreRequest(
      config,
      accessToken,
      `documents/${cleanRel}?transaction=${encodeURIComponent(transaction)}`,
      { method: 'GET' },
      fetchFn
    );
    if (res.status === 404) {
      return { status: 'not_found' };
    }
    if (!res.ok) {
      return {
        status: 'error',
        httpStatus: res.status,
        error: `Transactional GET ${cleanRel} failed (HTTP ${res.status}).`,
      };
    }
    const raw = (await res.json()) as Record<string, any>;
    if (!raw || typeof raw !== 'object' || !raw.fields || typeof raw.fields !== 'object') {
      return {
        status: 'error',
        httpStatus: 502,
        error: `Malformed Firestore document payload for ${cleanRel}.`,
      };
    }
    return {
      status: 'found',
      data: fromFirestoreDoc(raw),
      updateTime: typeof raw.updateTime === 'string' ? raw.updateTime : undefined,
      raw,
    };
  } catch (err) {
    return {
      status: 'error',
      httpStatus: 503,
      error: err instanceof Error ? err.message : 'Network error reading Firestore document.',
    };
  }
}

export interface FirestoreCommitResult {
  ok: boolean;
  conflict?: boolean;
  httpStatus?: number;
  error?: string;
}

export async function firestoreCommitTransaction(
  config: ServerProjectConfig,
  accessToken: string,
  transaction: string,
  writes: Array<Record<string, unknown>>,
  fetchFn: FetchLike = fetch
): Promise<FirestoreCommitResult> {
  try {
    const res = await firestoreRequest(
      config,
      accessToken,
      'documents:commit',
      {
        method: 'POST',
        body: JSON.stringify({ transaction, writes }),
      },
      fetchFn
    );
    if (res.ok) {
      return { ok: true, httpStatus: res.status };
    }
    const errText = await res.text().catch(() => '');
    const isConflict =
      res.status === 409 ||
      res.status === 400 && (errText.includes('FAILED_PRECONDITION') || errText.includes('ALREADY_EXISTS')) ||
      errText.includes('ABORTED') ||
      errText.includes('ALREADY_EXISTS') ||
      errText.includes('FAILED_PRECONDITION');
    return {
      ok: false,
      conflict: isConflict,
      httpStatus: res.status,
      error: `Firestore commit failed (HTTP ${res.status}): ${errText.slice(0, 200)}`,
    };
  } catch (err) {
    return {
      ok: false,
      conflict: false,
      httpStatus: 503,
      error: err instanceof Error ? err.message : 'Network error committing Firestore transaction.',
    };
  }
}

export async function firestoreRollbackTransaction(
  config: ServerProjectConfig,
  accessToken: string,
  transaction: string,
  fetchFn: FetchLike = fetch
): Promise<void> {
  try {
    await firestoreRequest(
      config,
      accessToken,
      'documents:rollback',
      {
        method: 'POST',
        body: JSON.stringify({ transaction }),
      },
      fetchFn
    );
  } catch {
    // Best-effort rollback cleanup
  }
}

export interface DistributedRateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  store: 'upstash' | 'firestore' | 'memory';
  error?: string;
}

export interface DistributedRateLimitOptions {
  key: string;
  maxRequests: number;
  windowMs: number;
  nowMs?: number;
  config?: ServerProjectConfig;
  accessToken?: string | null;
  fetchFn?: FetchLike;
  upstashUrl?: string;
  upstashToken?: string;
  /** When true, fail closed if distributed backend errors (default false when memory pre-check passed, true for strict competitive endpoints). */
  failClosed?: boolean;
}

function buildRateLimitDocId(key: string, windowBucket: number): string {
  const hash = crypto
    .createHash('sha256')
    .update(`omrwallah:v28.1:ratelimit:${key}:${windowBucket}`)
    .digest('hex')
    .slice(0, 32);
  return `rl_${hash}`;
}

/**
 * Reliable distributed rate limiter for sensitive serverless APIs without requiring paid services:
 *  1. L1 in-memory sliding-window pre-check stops single-instance floods immediately.
 *  2. If optional free-tier Upstash Redis REST credentials are configured, uses atomic Redis INCR + PEXPIRE.
 *  3. Otherwise, when a Firestore server accessToken is available, enforces an atomic Firestore
 *     read-write transaction counter in server-only `rateLimits/{bucketId}` shared across all instances.
 */
export async function checkDistributedRateLimit(
  options: DistributedRateLimitOptions
): Promise<DistributedRateLimitResult> {
  const nowMs = options.nowMs ?? Date.now();
  const fetchFn = options.fetchFn || fetch;

  // L1 fast in-memory burst pre-filter
  const mem = checkRateLimit(options.key, options.maxRequests, options.windowMs, nowMs);
  if (!mem.allowed) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: mem.retryAfterSeconds,
      store: 'memory',
    };
  }

  const windowBucket = Math.floor(nowMs / options.windowMs);
  const windowEndMs = (windowBucket + 1) * options.windowMs;
  const retryAfterSeconds = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));

  // Distributed Store A: Optional Upstash Redis REST (only when owner explicitly sets env vars)
  const upstashUrl = (options.upstashUrl ?? process.env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
  const upstashToken = (options.upstashToken ?? process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();

  if (upstashUrl && upstashToken) {
    try {
      const redisKey = `omrwallah:rl:${buildRateLimitDocId(options.key, windowBucket)}`;
      const res = await fetchWithDeadline(fetchFn, `${upstashUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PEXPIRE', redisKey, String(options.windowMs), 'NX'],
          ['PTTL', redisKey],
        ]),
      });

      if (!res.ok) {
        throw new Error(`Upstash REST returned HTTP ${res.status}`);
      }
      const pipeline = (await res.json()) as Array<{ result?: unknown; error?: string }>;
      if (!Array.isArray(pipeline) || pipeline.length < 1 || pipeline[0]?.error) {
        throw new Error('Malformed Upstash pipeline response.');
      }
      const count = Number(pipeline[0]?.result);
      if (!Number.isFinite(count) || count < 1) {
        throw new Error('Invalid Upstash counter value.');
      }
      const pttlMs = Number(pipeline[2]?.result);
      const ttlSec =
        Number.isFinite(pttlMs) && pttlMs > 0
          ? Math.max(1, Math.ceil(pttlMs / 1000))
          : retryAfterSeconds;

      if (count > options.maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: ttlSec,
          store: 'upstash',
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, options.maxRequests - count),
        retryAfterSeconds: 0,
        store: 'upstash',
      };
    } catch (err) {
      if (options.failClosed) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: 5,
          store: 'upstash',
          error: err instanceof Error ? err.message : 'Distributed rate limiter unavailable.',
        };
      }
      // Fall through to Firestore transactional store if configured
    }
  }

  // Distributed Store B: Zero-extra-service Firestore atomic transactional counter in `rateLimits/{docId}`
  if (options.config && options.accessToken) {
    const docId = buildRateLimitDocId(options.key, windowBucket);
    const relPath = `rateLimits/${encodeURIComponent(docId)}`;
    const fullDocName = firestoreDocumentName(options.config, `rateLimits/${docId}`);
    const expiresAt = new Date(windowEndMs + options.windowMs).toISOString();

    const maxRateLimitRetries = 10;
    for (let attempt = 0; attempt < maxRateLimitRetries; attempt++) {
      const txStart = await firestoreBeginTransaction(options.config, options.accessToken, fetchFn);
      if (!txStart.ok || !txStart.transaction) {
        if (options.failClosed) {
          return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: 5,
            store: 'firestore',
            error: txStart.error || 'Unable to start distributed rate-limit transaction.',
          };
        }
        return {
          allowed: true,
          remaining: mem.remaining,
          retryAfterSeconds: 0,
          store: 'memory',
        };
      }

      const tx = txStart.transaction;
      const existing = await firestoreGetInTransaction(
        options.config,
        options.accessToken,
        relPath,
        tx,
        fetchFn
      );

      if (existing.status === 'error') {
        await firestoreRollbackTransaction(options.config, options.accessToken, tx, fetchFn);
        if (options.failClosed) {
          return {
            allowed: false,
            remaining: 0,
            retryAfterSeconds: 5,
            store: 'firestore',
            error: existing.error,
          };
        }
        return {
          allowed: true,
          remaining: mem.remaining,
          retryAfterSeconds: 0,
          store: 'memory',
        };
      }

      let currentCount = 0;
      if (existing.status === 'found') {
        const parsedCount = Number(existing.data.count);
        if (!Number.isInteger(parsedCount) || parsedCount < 0) {
          await firestoreRollbackTransaction(options.config, options.accessToken, tx, fetchFn);
          if (options.failClosed) {
            return {
              allowed: false,
              remaining: 0,
              retryAfterSeconds: 5,
              store: 'firestore',
              error: 'Corrupted rate-limit counter state.',
            };
          }
          return { allowed: true, remaining: mem.remaining, retryAfterSeconds: 0, store: 'memory' };
        }
        currentCount = parsedCount;
      }

      if (currentCount >= options.maxRequests) {
        await firestoreRollbackTransaction(options.config, options.accessToken, tx, fetchFn);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
          store: 'firestore',
        };
      }

      const nextCount = currentCount + 1;
      const commitRes = await firestoreCommitTransaction(
        options.config,
        options.accessToken,
        tx,
        [
          {
            update: {
              name: fullDocName,
              fields: toFirestoreFields({
                keyHash: docId,
                windowBucket,
                count: nextCount,
                maxRequests: options.maxRequests,
                updatedAt: new Date(nowMs).toISOString(),
                expiresAt,
              }),
            },
            currentDocument:
              existing.status === 'found' && existing.updateTime
                ? { updateTime: existing.updateTime }
                : existing.status === 'found'
                ? { exists: true }
                : { exists: false },
          },
        ],
        fetchFn
      );

      if (commitRes.ok) {
        return {
          allowed: true,
          remaining: Math.max(0, options.maxRequests - nextCount),
          retryAfterSeconds: 0,
          store: 'firestore',
        };
      }

      if (commitRes.conflict && attempt < maxRateLimitRetries - 1) {
        const jitterMs = 2 + Math.floor(Math.random() * (6 + attempt * 4));
        await new Promise((resolve) => setTimeout(resolve, jitterMs));
        continue;
      }

      if (options.failClosed) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: 5,
          store: 'firestore',
          error: commitRes.error || 'Distributed rate-limit commit failed.',
        };
      }
      return {
        allowed: true,
        remaining: mem.remaining,
        retryAfterSeconds: 0,
        store: 'memory',
      };
    }
  }

  return {
    allowed: true,
    remaining: mem.remaining,
    retryAfterSeconds: 0,
    store: 'memory',
  };
}

