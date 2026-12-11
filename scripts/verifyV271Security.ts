/**
 * OMRWallah V27.1 Server Security, Client Scoring Integration & SEO Routing Verification Suite
 *
 * Tests real cryptographic RS256 verification, revocation, staged App Check,
 * anti-overwrite atomic create-only scoring, idempotency, ownership, anti-oracle limits,
 * rate limiting, fail-closed account deletion, client scoring provenance, and real 404/410/SSG routing.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkDistributedRateLimit,
  resetServerAuthCachesForTests,
  toFirestoreFields,
  verifyFirebaseAppCheckToken,
  verifyFirebaseIdToken,
} from '../api/_lib/firebaseServerAuth';
import {
  buildScoringQuotaId,
  buildServerEvaluationId,
  createScoringHandler,
  type VercelLikeResponse,
} from '../api/scoring/evaluate';
import { createStartAttemptHandler } from '../api/attempts/start';
import { createDeleteAccountHandler } from '../api/account/delete';
import goneHandler from '../api/gone';
import {
  applyServerEvaluationToUnifiedResult,
  isCompetitiveServerOnlyPaper,
  isPaperEligibleForServerScoring,
} from '../src/services/omrFirebaseService';
import { evaluateCBTAttempt, evaluatePaperAttempt } from '../src/utils/unifiedScoringEngine';
import { DEMO_CTET_PAPER_RECORD } from '../src/data/demoPyqPaper';
import { DEMO_SSC_CBT_PAPER_RECORD } from '../src/data/demoCbtPaper';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PUBLIC = path.join(ROOT, 'public');

interface TestItem {
  group: string;
  name: string;
  passed: boolean;
  detail: string;
}

const results: TestItem[] = [];
function assertTest(group: string, name: string, condition: boolean, detail: string) {
  results.push({ group, name, passed: condition, detail });
  console.log(`[${condition ? 'PASS' : 'FAIL'}] (${group}) ${name} — ${detail}`);
}

function base64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signRs256Jwt(
  privateKeyPem: string,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): string {
  const h = base64Url(JSON.stringify(header));
  const p = base64Url(JSON.stringify(payload));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${h}.${p}`);
  signer.end();
  const sig = base64Url(signer.sign(privateKeyPem));
  return `${h}.${p}.${sig}`;
}

function createMockRes() {
  let statusCode = 200;
  const headers: Record<string, string> = {};
  let jsonBody: any = null;
  let textBody: string | null = null;
  const res: VercelLikeResponse & { send?: (b: string) => void } = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    json(body: unknown) {
      jsonBody = body;
    },
    send(body: string) {
      textBody = body;
    },
  };
  return {
    res,
    getStatus: () => statusCode,
    getHeaders: () => headers,
    getJson: () => jsonBody,
    getText: () => textBody,
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// =========================================================================
// In-Memory Firestore + Storage + Identity Toolkit REST Simulator
// =========================================================================
interface SimulatedUser {
  localId: string;
  disabled?: boolean;
  validSince?: string;
}

class InMemoryGoogleSimulator {
  docs = new Map<string, Record<string, any>>();
  docVersions = new Map<string, number>();
  users = new Map<string, SimulatedUser>();
  storageObjects = new Map<string, string[]>();
  authDeleteCalls: string[] = [];
  patchCalls: string[] = [];
  createCalls: string[] = [];
  txCommitCalls: string[][] = [];
  activeTransactions = new Set<string>();
  txCounter = 0;
  forceRaceConflictOnce = new Set<string>();
  failStepCollection: string | null = null;
  quotaFailureMode: null | 'http_500' | 'http_403' | 'malformed' | 'network_throw' | 'begin_tx_503' | 'quota_begin_tx_503' = null;
  beginTxSkipCount = 0;

  private bumpVersion(key: string): string {
    const next = (this.docVersions.get(key) || 0) + 1;
    this.docVersions.set(key, next);
    return `2026-12-10T00:00:${String(next).padStart(2, '0')}.000000Z`;
  }

  private getUpdateTime(key: string): string {
    const ver = this.docVersions.get(key) || 1;
    return `2026-12-10T00:00:${String(ver).padStart(2, '0')}.000000Z`;
  }

  seedDoc(collectionPath: string, docId: string, data: Record<string, any>) {
    const key = `${collectionPath}/${docId}`;
    this.docs.set(key, { ...data });
    this.bumpVersion(key);
  }

  getDoc(collectionPath: string, docId: string): Record<string, any> | undefined {
    return this.docs.get(`${collectionPath}/${docId}`);
  }

  seedUser(uid: string, opts: { disabled?: boolean; validSince?: number } = {}) {
    this.users.set(uid, {
      localId: uid,
      disabled: opts.disabled,
      validSince: opts.validSince !== undefined ? String(opts.validSince) : undefined,
    });
  }

  fetchFn: typeof fetch = async (input, init) => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method || 'GET').toUpperCase();
    const rawBody = typeof init?.body === 'string' ? init.body : '';

    // 1. Identity Toolkit accounts:lookup
    if (urlStr.includes('identitytoolkit.googleapis.com') && urlStr.endsWith('/accounts:lookup')) {
      const parsed = JSON.parse(rawBody || '{}') as { localId?: string[] };
      const uids = parsed.localId || [];
      const found = uids.map((u) => this.users.get(u)).filter(Boolean);
      return jsonResponse(200, { users: found });
    }

    // 2. Identity Toolkit accounts:delete
    if (urlStr.includes('identitytoolkit.googleapis.com') && urlStr.endsWith('/accounts:delete')) {
      const parsed = JSON.parse(rawBody || '{}') as { localId?: string };
      if (parsed.localId) {
        this.authDeleteCalls.push(parsed.localId);
        this.users.delete(parsed.localId);
      }
      return jsonResponse(200, { kind: 'identitytoolkit#DeleteAccountResponse' });
    }

    // 3. Storage list / delete
    if (urlStr.includes('storage.googleapis.com/storage/v1/b/')) {
      if (this.failStepCollection === 'storage_private_files') {
        return jsonResponse(500, { error: 'Simulated storage outage' });
      }
      const u = new URL(urlStr);
      if (method === 'GET' && u.pathname.endsWith('/o')) {
        const prefix = u.searchParams.get('prefix') || '';
        const items: Array<{ name: string }> = [];
        for (const list of this.storageObjects.values()) {
          for (const obj of list) {
            if (obj.startsWith(prefix)) items.push({ name: obj });
          }
        }
        return jsonResponse(200, { items });
      }
      if (method === 'DELETE') {
        const objName = decodeURIComponent(u.pathname.split('/o/')[1] || '');
        for (const [k, list] of this.storageObjects.entries()) {
          this.storageObjects.set(
            k,
            list.filter((n) => n !== objName)
          );
        }
        return new Response(null, { status: 204 });
      }
    }

    // 4. Firestore REST API
    if (urlStr.includes('firestore.googleapis.com/v1/')) {
      const u = new URL(urlStr);

      // beginTransaction
      if (method === 'POST' && u.pathname.endsWith('/documents:beginTransaction')) {
        if (this.quotaFailureMode === 'begin_tx_503') {
          return jsonResponse(503, { error: { status: 'UNAVAILABLE' } });
        }
        if (this.quotaFailureMode === 'quota_begin_tx_503') {
          if (this.beginTxSkipCount > 0) {
            this.beginTxSkipCount -= 1;
          } else {
            return jsonResponse(503, { error: { status: 'UNAVAILABLE' } });
          }
        }
        const txId = `tx_${++this.txCounter}`;
        this.activeTransactions.add(txId);
        return jsonResponse(200, { transaction: txId });
      }

      // rollback
      if (method === 'POST' && u.pathname.endsWith('/documents:rollback')) {
        const body = JSON.parse(rawBody || '{}');
        if (body.transaction) this.activeTransactions.delete(body.transaction);
        return jsonResponse(200, {});
      }

      // atomic transactional commit
      if (method === 'POST' && u.pathname.endsWith('/documents:commit')) {
        const body = JSON.parse(rawBody || '{}') as {
          transaction?: string;
          writes?: Array<{
            update?: { name: string; fields: Record<string, any> };
            updateMask?: { fieldPaths?: string[] };
            currentDocument?: { exists?: boolean; updateTime?: string };
          }>;
        };
        const writes = body.writes || [];

        // Validate ALL preconditions atomically before mutating any document
        for (const w of writes) {
          const fullName = w.update?.name || '';
          const relKey = fullName.split('/documents/')[1] || '';
          if (this.forceRaceConflictOnce.has(relKey)) {
            this.forceRaceConflictOnce.delete(relKey);
            if (!this.docs.has(relKey) && w.update?.fields) {
              this.docs.set(relKey, decodeFields(w.update.fields));
              this.bumpVersion(relKey);
            }
            return jsonResponse(409, { error: { status: 'ABORTED', message: 'ALREADY_EXISTS' } });
          }

          const existsNow = this.docs.has(relKey);
          const cond = w.currentDocument;
          if (cond) {
            if (cond.exists === false && existsNow) {
              return jsonResponse(409, { error: { status: 'ALREADY_EXISTS' } });
            }
            if (cond.exists === true && !existsNow) {
              return jsonResponse(409, { error: { status: 'FAILED_PRECONDITION' } });
            }
            if (cond.updateTime && (!existsNow || this.getUpdateTime(relKey) !== cond.updateTime)) {
              return jsonResponse(409, { error: { status: 'ABORTED', message: 'FAILED_PRECONDITION' } });
            }
          }
        }

        // Apply all writes atomically
        const writtenKeys: string[] = [];
        for (const w of writes) {
          const fullName = w.update?.name || '';
          const relKey = fullName.split('/documents/')[1] || '';
          const decoded = decodeFields(w.update?.fields || {});
          if (w.updateMask?.fieldPaths && this.docs.has(relKey)) {
            const merged = { ...(this.docs.get(relKey) || {}) };
            for (const fp of w.updateMask.fieldPaths) {
              if (fp in decoded) merged[fp] = decoded[fp];
            }
            this.docs.set(relKey, merged);
          } else {
            this.docs.set(relKey, decoded);
          }
          this.bumpVersion(relKey);
          writtenKeys.push(relKey);
          if (w.currentDocument?.exists === false) {
            this.createCalls.push(relKey);
          }
        }
        this.txCommitCalls.push(writtenKeys);
        if (body.transaction) this.activeTransactions.delete(body.transaction);
        return jsonResponse(200, { writeResults: writtenKeys.map(() => ({})) });
      }

      // runQuery
      if (method === 'POST' && u.pathname.endsWith('/documents:runQuery')) {
        const body = JSON.parse(rawBody || '{}');
        const sq = body.structuredQuery || {};
        const colId = sq.from?.[0]?.collectionId;
        if (this.failStepCollection && colId === this.failStepCollection) {
          return jsonResponse(500, { error: `Simulated failure on ${colId}` });
        }
        const filters = sq.where?.compositeFilter?.filters || (sq.where?.fieldFilter ? [sq.where] : []);
        const matched: Array<{ document: { name: string; fields: Record<string, unknown> } }> = [];
        for (const [key, docData] of this.docs.entries()) {
          if (!key.startsWith(`${colId}/`)) continue;
          let ok = true;
          for (const f of filters) {
            const ff = f.fieldFilter;
            if (!ff) continue;
            const field = ff.field?.fieldPath;
            const expected = ff.value?.stringValue ?? ff.value?.booleanValue;
            if (docData[field] !== expected) {
              ok = false;
              break;
            }
          }
          if (ok) {
            matched.push({
              document: {
                name: `projects/omrwallah/databases/test-db/documents/${key}`,
                fields: toFirestoreFields(docData),
              },
            });
          }
        }
        return jsonResponse(200, matched.length > 0 ? matched : [{ readTime: new Date().toISOString() }]);
      }

      // Extract path after /documents/
      const docSplit = u.pathname.split('/documents/');
      const rel = decodeURIComponent(docSplit[1] || '');

      // Atomic CREATE-ONLY: POST /documents/<col>?documentId=<id>
      if (method === 'POST' && u.searchParams.has('documentId')) {
        const col = rel.replace(/\/+$/, '');
        const docId = u.searchParams.get('documentId')!;
        const fullKey = `${col}/${docId}`;
        this.createCalls.push(fullKey);
        if (this.docs.has(fullKey)) {
          return jsonResponse(409, { error: { status: 'ALREADY_EXISTS' } });
        }
        const body = JSON.parse(rawBody || '{}');
        this.docs.set(fullKey, decodeFields(body.fields || {}));
        this.bumpVersion(fullKey);
        return jsonResponse(200, { name: `projects/omrwallah/databases/test-db/documents/${fullKey}` });
      }

      // PATCH (track to ensure evaluate.ts NEVER calls PATCH to overwrite serverEvaluations)
      if (method === 'PATCH') {
        this.patchCalls.push(rel);
        const body = JSON.parse(rawBody || '{}');
        this.docs.set(rel, decodeFields(body.fields || {}));
        this.bumpVersion(rel);
        return jsonResponse(200, { name: `projects/omrwallah/databases/test-db/documents/${rel}` });
      }

      if (method === 'GET') {
        if (rel.startsWith('scoringQuotas/') && this.quotaFailureMode) {
          if (this.quotaFailureMode === 'http_500') return jsonResponse(500, { error: 'Internal' });
          if (this.quotaFailureMode === 'http_403') return jsonResponse(403, { error: 'Permission denied' });
          if (this.quotaFailureMode === 'malformed') return jsonResponse(200, { unexpected: true });
          if (this.quotaFailureMode === 'network_throw') throw new TypeError('fetch failed');
        }
        const docData = this.docs.get(rel);
        if (!docData) return jsonResponse(404, { error: { status: 'NOT_FOUND' } });
        return jsonResponse(200, {
          name: `projects/omrwallah/databases/test-db/documents/${rel}`,
          fields: toFirestoreFields(docData),
          updateTime: this.getUpdateTime(rel),
        });
      }

      if (method === 'DELETE') {
        const col = rel.split('/')[0];
        if (this.failStepCollection && col === this.failStepCollection) {
          return jsonResponse(500, { error: `Simulated delete failure on ${col}` });
        }
        this.docs.delete(rel);
        this.docVersions.delete(rel);
        return jsonResponse(200, {});
      }
    }

    return jsonResponse(404, { error: `Unhandled simulated URL: ${method} ${urlStr}` });
  };
}

function decodeFields(fields: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(fields)) {
    if ('stringValue' in v) out[k] = v.stringValue;
    else if ('booleanValue' in v) out[k] = Boolean(v.booleanValue);
    else if ('integerValue' in v) out[k] = Number(v.integerValue);
    else if ('doubleValue' in v) out[k] = Number(v.doubleValue);
    else if ('nullValue' in v) out[k] = null;
    else if ('arrayValue' in v) {
      out[k] = (v.arrayValue?.values || []).map((x: any) => decodeFields({ v: x }).v);
    } else if ('mapValue' in v) {
      out[k] = decodeFields(v.mapValue?.fields || {});
    }
  }
  return out;
}

async function runSuite() {
  resetServerAuthCachesForTests();
  const nowSec = Math.floor(Date.now() / 1000);

  // =========================================================================
  // 1. REAL RS256 CRYPTOGRAPHIC JWT VERIFICATION (Firebase Auth + App Check)
  // =========================================================================
  const authKeys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const appCheckKeys = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const appCheckPublicJwk = appCheckKeys.publicKey.export({ format: 'jwk' }) as {
    kty: string;
    n: string;
    e: string;
  };
  const appCheckPrivatePem = appCheckKeys.privateKey.export({
    type: 'pkcs8',
    format: 'pem',
  }) as string;

  const validIdToken = signRs256Jwt(
    authKeys.privateKey,
    { alg: 'RS256', kid: 'kid-auth-1', typ: 'JWT' },
    {
      aud: 'omrwallah',
      iss: 'https://securetoken.google.com/omrwallah',
      sub: 'uid-alice',
      email: 'alice@example.com',
      email_verified: true,
      auth_time: nowSec - 30,
      iat: nowSec - 20,
      exp: nowSec + 3600,
    }
  );
  const expiredIdToken = signRs256Jwt(
    authKeys.privateKey,
    { alg: 'RS256', kid: 'kid-auth-1', typ: 'JWT' },
    {
      aud: 'omrwallah',
      iss: 'https://securetoken.google.com/omrwallah',
      sub: 'uid-alice',
      auth_time: nowSec - 7200,
      iat: nowSec - 7200,
      exp: nowSec - 10,
    }
  );
  const tamperedIdToken = `${validIdToken.slice(0, -4)}AAAA`;

  const decodedOk = await verifyFirebaseIdToken(validIdToken, 'omrwallah', {
    certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
    nowSeconds: nowSec,
  });
  let expiredRejected = false;
  try {
    await verifyFirebaseIdToken(expiredIdToken, 'omrwallah', {
      certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
      nowSeconds: nowSec,
    });
  } catch {
    expiredRejected = true;
  }
  let tamperedRejected = false;
  try {
    await verifyFirebaseIdToken(tamperedIdToken, 'omrwallah', {
      certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
      nowSeconds: nowSec,
    });
  } catch {
    tamperedRejected = true;
  }
  assertTest(
    'Auth Crypto',
    'verifyFirebaseIdToken verifies real RS256 signatures and rejects expired/tampered JWTs',
    decodedOk.uid === 'uid-alice' && expiredRejected && tamperedRejected,
    `uid=${decodedOk.uid}, expiredRejected=${expiredRejected}, tamperedRejected=${tamperedRejected}`
  );

  // App Check RS256 verification across off / monitor / enforce modes
  const validAppCheckJwt = signRs256Jwt(
    appCheckPrivatePem,
    { alg: 'RS256', kid: 'kid-ac-1', typ: 'JWT' },
    {
      iss: 'https://firebaseappcheck.googleapis.com/442690858936',
      aud: ['projects/442690858936', 'projects/omrwallah'],
      sub: '1:442690858936:web:abc123',
      iat: nowSec - 10,
      exp: nowSec + 1800,
    }
  );
  const jwksLoader = async () => [{ kid: 'kid-ac-1', ...appCheckPublicJwk }];

  const acMonitorMissing = await verifyFirebaseAppCheckToken({
    headers: {},
    projectId: 'omrwallah',
    projectNumber: '442690858936',
    enforcementMode: 'monitor',
    jwksLoader,
    nowSeconds: nowSec,
  });
  const acEnforceMissing = await verifyFirebaseAppCheckToken({
    headers: {},
    projectId: 'omrwallah',
    projectNumber: '442690858936',
    enforcementMode: 'enforce',
    jwksLoader,
    nowSeconds: nowSec,
  });
  const acEnforceValid = await verifyFirebaseAppCheckToken({
    headers: { 'x-firebase-appcheck': validAppCheckJwt },
    projectId: 'omrwallah',
    projectNumber: '442690858936',
    enforcementMode: 'enforce',
    jwksLoader,
    nowSeconds: nowSec,
  });
  const acEnforceTampered = await verifyFirebaseAppCheckToken({
    headers: { 'x-firebase-appcheck': `${validAppCheckJwt.slice(0, -4)}ZZZZ` },
    projectId: 'omrwallah',
    projectNumber: '442690858936',
    enforcementMode: 'enforce',
    jwksLoader,
    nowSeconds: nowSec,
  });
  assertTest(
    'App Check',
    'Staged Firebase App Check verifies real RS256 JWKS tokens across monitor & enforce modes',
    acMonitorMissing.allowed === true &&
      acMonitorMissing.verified === false &&
      acEnforceMissing.allowed === false &&
      acEnforceMissing.status === 401 &&
      acEnforceValid.allowed === true &&
      acEnforceValid.verified === true &&
      acEnforceTampered.allowed === false,
    `monitorMissing=${acMonitorMissing.allowed}, enforceMissing=${acEnforceMissing.status}, enforceValid=${acEnforceValid.verified}, enforceTampered=${acEnforceTampered.allowed}`
  );

  // =========================================================================
  // 2. SERVER SCORING API (/api/scoring/evaluate) HARDENING TESTS
  // =========================================================================
  const sim = new InMemoryGoogleSimulator();
  sim.seedUser('uid-alice', { validSince: nowSec - 100 });
  sim.seedUser('uid-bob', { validSince: nowSec - 100 });
  sim.seedUser('uid-revoked', { validSince: nowSec + 10 }); // token issued before validSince
  sim.seedUser('uid-disabled', { disabled: true });

  // Seed published competitive paper (5 options A-E, multi-key A|E, multiple_correct, dropped bonus)
  sim.seedDoc('papers', 'paper-comp-1', {
    id: 'paper-comp-1',
    status: 'published',
    competitiveLocked: true,
    scoringMode: 'server_only',
    totalQuestions: 4,
    marksPerCorrect: 4,
    negativeMarks: -1,
    droppedPolicy: 'bonus_all',
    publishedVersionNumber: 2,
  });
  sim.seedDoc('competitiveAnswerKeys', 'paper-comp-1', {
    totalQuestions: 4,
    marksPerCorrect: 4,
    negativeMarks: -1,
    droppedPolicy: 'bonus_all',
    answerKey: {
      '1': { acceptedAnswers: ['A', 'E'], questionType: 'single_correct' },
      '2': { acceptedAnswers: ['B', 'C'], questionType: 'multiple_correct' },
      '3': { acceptedAnswers: ['D'], questionType: 'single_correct' },
      '4': { acceptedAnswers: [], isDropped: true },
    },
  });
  sim.seedDoc('papers', 'paper-draft-1', {
    id: 'paper-draft-1',
    status: 'draft',
    totalQuestions: 4,
  });
  sim.seedDoc('papers', 'paper-demo-1', {
    id: 'paper-demo-1',
    status: 'published',
    isDemonstration: true,
    totalQuestions: 4,
  });
  sim.seedDoc('papers', 'paper-org-1', {
    id: 'paper-org-1',
    status: 'published',
    organizationId: 'org-private-99',
    totalQuestions: 4,
  });
  const futureDeadline = new Date((nowSec + 3600) * 1000).toISOString();
  const pastDeadline = new Date((nowSec - 600) * 1000).toISOString();
  sim.seedUser('uid-concurrent', { validSince: nowSec - 100 });
  sim.seedDoc('attempts', 'att-owned-by-alice', {
    id: 'att-owned-by-alice',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'in_progress',
    serverAuthorized: true,
    deadlineAt: futureDeadline,
  });
  sim.seedDoc('attempts', 'att-race-2', {
    id: 'att-race-2',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'in_progress',
    serverAuthorized: true,
    deadlineAt: futureDeadline,
  });
  sim.seedDoc('attempts', 'att-oracle-probe-3', {
    id: 'att-oracle-probe-3',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'in_progress',
    serverAuthorized: true,
    deadlineAt: futureDeadline,
  });
  sim.seedDoc('attempts', 'att-forged-client', {
    id: 'att-forged-client',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'in_progress',
    serverAuthorized: false,
    deadlineAt: futureDeadline,
  });
  sim.seedDoc('attempts', 'att-expired-comp', {
    id: 'att-expired-comp',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'in_progress',
    serverAuthorized: true,
    deadlineAt: pastDeadline,
  });
  sim.seedDoc('attempts', 'att-cancelled-comp', {
    id: 'att-cancelled-comp',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    status: 'cancelled',
    serverAuthorized: true,
    deadlineAt: futureDeadline,
  });
  sim.seedDoc('serverEvaluations', 'legacy-alice-eval', {
    evaluationId: 'legacy-alice-eval',
    userId: 'uid-alice',
    paperId: 'paper-comp-1',
    score: 12,
  });

  const makeTokenFor = (uid: string, iatOffset = -20, authTimeOffset = -30) =>
    signRs256Jwt(
      authKeys.privateKey,
      { alg: 'RS256', kid: 'kid-auth-1', typ: 'JWT' },
      {
        aud: 'omrwallah',
        iss: 'https://securetoken.google.com/omrwallah',
        sub: uid,
        auth_time: nowSec + authTimeOffset,
        iat: nowSec + iatOffset,
        exp: nowSec + 3600,
      }
    );

  const scoringHandler = createScoringHandler({
    getConfig: () => ({
      projectId: 'omrwallah',
      projectNumber: '442690858936',
      firestoreDatabaseId: 'test-db',
      storageBucket: 'omrwallah.firebasestorage.app',
    }),
    getAccessToken: async () => 'mock-server-access-token',
    verifyIdToken: (tok, pid) =>
      verifyFirebaseIdToken(tok, pid, {
        certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
        nowSeconds: nowSec,
      }),
    fetchFn: sim.fetchFn,
    enforcementMode: 'enforce',
    verifyAppCheck: (p) =>
      verifyFirebaseAppCheckToken({
        ...p,
        jwksLoader,
        nowSeconds: nowSec,
      }),
    maxCompetitiveAttemptsPerPaper: 3,
    ipRateLimitPerMin: 100,
    uidRateLimitPerMin: 50,
  });

  const aliceToken = makeTokenFor('uid-alice');
  const bobToken = makeTokenFor('uid-bob');
  const revokedToken = makeTokenFor('uid-revoked', -50);
  const disabledToken = makeTokenFor('uid-disabled');

  const callScoring = async (
    body: unknown,
    opts: { token?: string; appCheck?: string; method?: string; ip?: string } = {}
  ) => {
    const mock = createMockRes();
    await scoringHandler(
      {
        method: opts.method ?? 'POST',
        headers: {
          'x-forwarded-for': opts.ip || '203.0.113.10',
          ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
          ...(opts.appCheck !== undefined
            ? opts.appCheck
              ? { 'x-firebase-appcheck': opts.appCheck }
              : {}
            : { 'x-firebase-appcheck': validAppCheckJwt }),
        },
        body,
      },
      mock.res
    );
    return { status: mock.getStatus(), body: mock.getJson(), headers: mock.getHeaders() };
  };

  // 2a. Malformed JSON (400) & oversized payload (413)
  const badJson = await callScoring('{bad-json', { token: aliceToken });
  const bigBody = await callScoring(JSON.stringify({ pad: 'x'.repeat(70_000) }), { token: aliceToken });
  const badOption = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-bad-opt', answers: { '1': 'Z' } },
    { token: aliceToken }
  );
  assertTest(
    'Scoring Validation',
    'Rejects malformed JSON (400), >64KB payload (413), and invalid option token Z (400)',
    badJson.status === 400 && bigBody.status === 413 && badOption.status === 400,
    `malformed=${badJson.status}, oversized=${bigBody.status}, badOption=${badOption.status}`
  );

  // 2b. Missing App Check in enforce mode (401), revoked token (401), disabled user (403)
  const noAcRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-no-ac', answers: { '1': 'A' } },
    { token: aliceToken, appCheck: '' }
  );
  const revokedRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-rev', answers: { '1': 'A' } },
    { token: revokedToken }
  );
  const disabledRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-dis', answers: { '1': 'A' } },
    { token: disabledToken }
  );
  assertTest(
    'Scoring Auth',
    'Rejects missing App Check in enforce mode (401), revoked token (401), and disabled account (403)',
    noAcRes.status === 401 &&
      noAcRes.body?.code === 'APP_CHECK_REQUIRED' &&
      revokedRes.status === 401 &&
      revokedRes.body?.code === 'TOKEN_REVOKED' &&
      disabledRes.status === 403 &&
      disabledRes.body?.code === 'USER_DISABLED',
    `noAppCheck=${noAcRes.status}/${noAcRes.body?.code}, revoked=${revokedRes.status}/${revokedRes.body?.code}, disabled=${disabledRes.status}/${disabledRes.body?.code}`
  );

  // 2c. Paper publication & eligibility checks
  const draftRes = await callScoring(
    { paperId: 'paper-draft-1', attemptId: 'att-draft', answers: { '1': 'A' } },
    { token: aliceToken }
  );
  const demoRes = await callScoring(
    { paperId: 'paper-demo-1', attemptId: 'att-demo', answers: { '1': 'A' } },
    { token: aliceToken }
  );
  const orgRes = await callScoring(
    { paperId: 'paper-org-1', attemptId: 'att-org', answers: { '1': 'A' } },
    { token: aliceToken }
  );
  const missingPaperRes = await callScoring(
    { paperId: 'paper-does-not-exist', attemptId: 'att-404', answers: { '1': 'A' } },
    { token: aliceToken }
  );
  assertTest(
    'Scoring Eligibility',
    'Rejects draft (403), demo (403), private org (403), and missing papers (404)',
    draftRes.status === 403 &&
      demoRes.status === 403 &&
      orgRes.status === 403 &&
      missingPaperRes.status === 404,
    `draft=${draftRes.status}, demo=${demoRes.status}, org=${orgRes.status}, missing=${missingPaperRes.status}`
  );

  // 2d. Attempt ownership, paper mismatch, & server-authorized competitive exam checks (V28.1 Blocker 3)
  const bobStealsAttempt = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-owned-by-alice', answers: { '1': 'E' } },
    { token: bobToken }
  );
  const bobStealsLegacyEval = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'legacy-alice-eval', answers: { '1': 'E' } },
    { token: bobToken }
  );
  const wrongPaperAttempt = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-wrong-paper', answers: { '1': 'E' } },
    { token: aliceToken }
  );
  // Seed mismatch attempt and test explicitly
  sim.seedDoc('attempts', 'att-wrong-paper-2', {
    id: 'att-wrong-paper-2',
    userId: 'uid-alice',
    paperId: 'paper-other',
    status: 'in_progress',
    serverAuthorized: true,
    deadlineAt: futureDeadline,
  });
  const mismatchRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-wrong-paper-2', answers: { '1': 'E' } },
    { token: aliceToken }
  );
  const forgedAttemptRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-forged-client', answers: { '1': 'E' } },
    { token: aliceToken }
  );
  const expiredAttemptRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-expired-comp', answers: { '1': 'E' } },
    { token: aliceToken }
  );
  const cancelledAttemptRes = await callScoring(
    { paperId: 'paper-comp-1', attemptId: 'att-cancelled-comp', answers: { '1': 'E' } },
    { token: aliceToken }
  );
  assertTest(
    'Scoring Ownership & Auth Attempts',
    'Blocks cross-user hijack (403), legacy hijack (403), missing/forged/expired/cancelled competitive attempts (403), and paper mismatch (400)',
    bobStealsAttempt.status === 403 &&
      bobStealsLegacyEval.status === 403 &&
      wrongPaperAttempt.status === 403 &&
      mismatchRes.status === 400 &&
      forgedAttemptRes.status === 403 &&
      forgedAttemptRes.body?.code === 'ATTEMPT_NOT_AUTHORIZED' &&
      expiredAttemptRes.status === 403 &&
      expiredAttemptRes.body?.code === 'ATTEMPT_EXPIRED' &&
      cancelledAttemptRes.status === 403 &&
      cancelledAttemptRes.body?.code === 'ATTEMPT_INVALID_STATE',
    `bob=${bobStealsAttempt.status}, legacy=${bobStealsLegacyEval.status}, missing=${wrongPaperAttempt.status}, mismatch=${mismatchRes.status}, forged=${forgedAttemptRes.status}, expired=${expiredAttemptRes.status}, cancelled=${cancelledAttemptRes.status}`
  );

  // 2d-bis. /api/attempts/start creates valid server-authorized attempt & links to /api/scoring/evaluate
  const startHandler = createStartAttemptHandler({
    getConfig: () => ({
      projectId: 'omrwallah',
      projectNumber: '442690858936',
      firestoreDatabaseId: 'test-db',
      storageBucket: 'omrwallah.firebasestorage.app',
    }),
    getAccessToken: async () => 'mock-server-access-token',
    verifyIdToken: (tok, pid) =>
      verifyFirebaseIdToken(tok, pid, {
        certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
        nowSeconds: nowSec,
      }),
    fetchFn: sim.fetchFn,
    enforcementMode: 'enforce',
    verifyAppCheck: (p) =>
      verifyFirebaseAppCheckToken({ ...p, jwksLoader, nowSeconds: nowSec }),
    nowMs: () => nowSec * 1000,
    maxCompetitiveAttemptsPerPaper: 3,
    ipRateLimitPerMin: 100,
    uidRateLimitPerMin: 100,
  });
  const startMock = createMockRes();
  await startHandler(
    {
      method: 'POST',
      headers: {
        'x-forwarded-for': '203.0.113.10',
        authorization: `Bearer ${bobToken}`,
        'x-firebase-appcheck': validAppCheckJwt,
      },
      body: { paperId: 'paper-comp-1', mode: 'cbt' },
    },
    startMock.res
  );
  const startedAttemptId = String(startMock.getJson()?.attemptId || '');
  const startedDoc = sim.getDoc('attempts', startedAttemptId);
  const bobValidScore = await callScoring(
    { paperId: 'paper-comp-1', attemptId: startedAttemptId, answers: { '1': 'A' }, timeTakenSeconds: 40 },
    { token: bobToken }
  );
  assertTest(
    'Server-Authorized Attempt Flow',
    '/api/attempts/start mints serverAuthorized attempt and /api/scoring/evaluate scores & marks it completed atomically',
    startMock.getStatus() === 200 &&
      startedDoc?.serverAuthorized === true &&
      bobValidScore.status === 200 &&
      bobValidScore.body?.verifiedByServer === true &&
      sim.getDoc('attempts', startedAttemptId)?.status === 'completed',
    `startStatus=${startMock.getStatus()}, attemptId=${startedAttemptId}, scoreStatus=${bobValidScore.status}, finalAttemptStatus=${sim.getDoc('attempts', startedAttemptId)?.status}`
  );

  // 2e. Valid competitive scoring (5-option E, multiple_correct B|C, wrong D->A, dropped Q4 bonus) + zero key leakage + atomic tx commit
  const aliceScore1 = await callScoring(
    {
      paperId: 'paper-comp-1',
      attemptId: 'att-owned-by-alice',
      answers: { '1': 'E', '2': 'C|B', '3': 'A' }, // Q1=+4 (E in A|E), Q2=+4 (exact set B|C), Q3=-1, Q4=+4 dropped bonus => 11/16
      timeTakenSeconds: 180,
    },
    { token: aliceToken }
  );
  const expectedAliceEvalId = buildServerEvaluationId('uid-alice', 'paper-comp-1', 'att-owned-by-alice');
  const serializedScore1 = JSON.stringify(aliceScore1.body || {});
  const leaksKeys =
    serializedScore1.includes('acceptedAnswers') ||
    serializedScore1.includes('answerKey') ||
    serializedScore1.includes('questionReviews');
  assertTest(
    'Scoring Accuracy & Anti-Leak',
    'Computes exact 5-option/multi-correct/dropped score (11/16) via atomic transaction with zero key leakage',
    aliceScore1.status === 200 &&
      aliceScore1.body?.ok === true &&
      aliceScore1.body?.verifiedByServer === true &&
      aliceScore1.body?.idempotent === false &&
      aliceScore1.body?.evaluationId === expectedAliceEvalId &&
      aliceScore1.body?.score === 11 &&
      aliceScore1.body?.maxScore === 16 &&
      aliceScore1.body?.correct === 2 &&
      aliceScore1.body?.wrong === 1 &&
      aliceScore1.body?.dropped === 1 &&
      !leaksKeys &&
      sim.patchCalls.length === 0 &&
      sim.createCalls.includes(`serverEvaluations/${expectedAliceEvalId}`),
    `score=${aliceScore1.body?.score}/${aliceScore1.body?.maxScore}, evalId=${aliceScore1.body?.evaluationId}, patchCalls=${sim.patchCalls.length}, leaksKeys=${leaksKeys}`
  );

  // 2f. Idempotent resubmission (Alice tries resubmitting SAME attemptId with different answers -> NO overwrite!)
  const aliceRetryDifferentAnswers = await callScoring(
    {
      paperId: 'paper-comp-1',
      attemptId: 'att-owned-by-alice',
      answers: { '1': 'A', '2': 'B|C', '3': 'D' },
      timeTakenSeconds: 190,
    },
    { token: aliceToken }
  );
  assertTest(
    'Scoring Idempotency',
    'Repeated submission of same attemptId returns original score (11) idempotently without overwriting',
    aliceRetryDifferentAnswers.status === 200 &&
      aliceRetryDifferentAnswers.body?.idempotent === true &&
      aliceRetryDifferentAnswers.body?.score === 11 &&
      aliceRetryDifferentAnswers.body?.evaluationId === expectedAliceEvalId &&
      sim.getDoc('serverEvaluations', expectedAliceEvalId)?.score === 11,
    `idempotent=${aliceRetryDifferentAnswers.body?.idempotent}, returnedScore=${aliceRetryDifferentAnswers.body?.score}, storedScore=${sim.getDoc('serverEvaluations', expectedAliceEvalId)?.score}`
  );

  // 2g. Concurrent race 409 ALREADY_EXISTS handling inside atomic transaction
  const raceEvalId = buildServerEvaluationId('uid-alice', 'paper-comp-1', 'att-race-2');
  sim.forceRaceConflictOnce.add(`serverEvaluations/${raceEvalId}`);
  const raceRes = await callScoring(
    {
      paperId: 'paper-comp-1',
      attemptId: 'att-race-2',
      answers: { '1': 'A', '2': 'B|C', '3': 'D' },
      timeTakenSeconds: 200,
    },
    { token: aliceToken }
  );
  assertTest(
    'Scoring Atomic Race',
    'Concurrent 409 ALREADY_EXISTS transaction race resolves safely & idempotently for owner',
    raceRes.status === 200 && raceRes.body?.idempotent === true && raceRes.body?.score === 16,
    `status=${raceRes.status}, idempotent=${raceRes.body?.idempotent}, score=${raceRes.body?.score}`
  );

  // 2h. V28.1 Blocker 1: Concurrent atomic evaluation cap (6 simultaneous submissions with cap=2 -> EXACTLY 2 succeed, 4 rejected with 429!)
  const concHandler = createScoringHandler({
    getConfig: () => ({
      projectId: 'omrwallah',
      projectNumber: '442690858936',
      firestoreDatabaseId: 'test-db',
      storageBucket: 'omrwallah.firebasestorage.app',
    }),
    getAccessToken: async () => 'mock-server-access-token',
    verifyIdToken: (tok, pid) =>
      verifyFirebaseIdToken(tok, pid, {
        certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
        nowSeconds: nowSec,
      }),
    fetchFn: sim.fetchFn,
    enforcementMode: 'enforce',
    verifyAppCheck: (p) =>
      verifyFirebaseAppCheckToken({ ...p, jwksLoader, nowSeconds: nowSec }),
    nowMs: () => nowSec * 1000,
    maxCompetitiveAttemptsPerPaper: 2,
    ipRateLimitPerMin: 200,
    uidRateLimitPerMin: 200,
    maxTxRetries: 8,
  });
  const concToken = makeTokenFor('uid-concurrent');
  for (let i = 1; i <= 6; i++) {
    sim.seedDoc('attempts', `att-conc-${i}`, {
      id: `att-conc-${i}`,
      userId: 'uid-concurrent',
      paperId: 'paper-comp-1',
      status: 'in_progress',
      serverAuthorized: true,
      deadlineAt: futureDeadline,
    });
  }
  const concResponses = await Promise.all(
    [1, 2, 3, 4, 5, 6].map(async (i) => {
      const m = createMockRes();
      await concHandler(
        {
          method: 'POST',
          headers: {
            'x-forwarded-for': '203.0.113.55',
            authorization: `Bearer ${concToken}`,
            'x-firebase-appcheck': validAppCheckJwt,
          },
          body: { paperId: 'paper-comp-1', attemptId: `att-conc-${i}`, answers: { '1': 'A' } },
        },
        m.res
      );
      return { status: m.getStatus(), code: m.getJson()?.code };
    })
  );
  const concSuccesses = concResponses.filter((r) => r.status === 200).length;
  const concBlocked = concResponses.filter(
    (r) => r.status === 429 && r.code === 'EVALUATION_ATTEMPT_LIMIT_REACHED'
  ).length;
  const concQuotaDoc = sim.getDoc(
    'scoringQuotas',
    buildScoringQuotaId('uid-concurrent', 'paper-comp-1')
  );
  assertTest(
    'Atomic Concurrent Cap',
    '6 concurrent competitive submissions with cap=2 yield EXACTLY 2 successes and 4 HTTP 429 blocks (zero cap overshoot)',
    concSuccesses === 2 && concBlocked === 4 && concQuotaDoc?.count === 2,
    `ok=${concSuccesses}, blocked429=${concBlocked}, quotaCount=${concQuotaDoc?.count}`
  );

  // 2h-bis. V28.1 Blocker 2: Fail-closed behavior on EVERY quota-check error (500, 403, malformed, network error, rate-limit beginTransaction 503, scoring beginTransaction 503)
  const failModes: Array<{
    mode: 'http_500' | 'http_403' | 'malformed' | 'network_throw' | 'begin_tx_503' | 'quota_begin_tx_503';
    expectedCode: string;
  }> = [
    { mode: 'http_500', expectedCode: 'QUOTA_CHECK_UNAVAILABLE' },
    { mode: 'http_403', expectedCode: 'QUOTA_CHECK_UNAVAILABLE' },
    { mode: 'malformed', expectedCode: 'QUOTA_CHECK_UNAVAILABLE' },
    { mode: 'network_throw', expectedCode: 'QUOTA_CHECK_UNAVAILABLE' },
    { mode: 'begin_tx_503', expectedCode: 'RATE_LIMIT_UNAVAILABLE' },
    { mode: 'quota_begin_tx_503', expectedCode: 'QUOTA_CHECK_UNAVAILABLE' },
  ];
  const failClosedResults: string[] = [];
  let allFailClosed = true;
  for (const { mode, expectedCode } of failModes) {
    sim.quotaFailureMode = mode;
    if (mode === 'quota_begin_tx_503') {
      // Allow the distributed rate-limit transaction (1st beginTransaction) to pass, then fail the scoring quota transaction (2nd beginTransaction)
      (sim as any).beginTxSkipCount = 1;
    }
    const resFail = await callScoring(
      { paperId: 'paper-comp-1', attemptId: 'att-oracle-probe-3', answers: { '1': 'B' } },
      { token: aliceToken }
    );
    failClosedResults.push(`${mode}=${resFail.status}/${resFail.body?.code}`);
    if (resFail.status !== 503 || resFail.body?.code !== expectedCode) {
      allFailClosed = false;
    }
  }
  sim.quotaFailureMode = null;
  assertTest(
    'Fail-Closed Quota Checks',
    'Any quota HTTP 500/403, malformed payload, network throw, or beginTransaction 503 rejects scoring with 503 (never fails open)',
    allFailClosed &&
      !sim.getDoc(
        'serverEvaluations',
        buildServerEvaluationId('uid-alice', 'paper-comp-1', 'att-oracle-probe-3')
      ),
    failClosedResults.join(', ')
  );

  // 2h-ter. V28.1 Blocker 5: Distributed Rate Limiting across separate serverless instances (Firestore transactional counter)
  resetServerAuthCachesForTests(); // Simulate Instance A cold start
  const distCfg = {
    projectId: 'omrwallah',
    projectNumber: '442690858936',
    firestoreDatabaseId: 'test-db',
    storageBucket: 'omrwallah.firebasestorage.app',
  };
  const r1 = await checkDistributedRateLimit({
    key: 'dist-test-uid',
    maxRequests: 2,
    windowMs: 60_000,
    nowMs: nowSec * 1000,
    config: distCfg,
    accessToken: 'mock-server-access-token',
    fetchFn: sim.fetchFn,
    failClosed: true,
  });
  resetServerAuthCachesForTests(); // Simulate Instance B (empty L1 memory!)
  const r2 = await checkDistributedRateLimit({
    key: 'dist-test-uid',
    maxRequests: 2,
    windowMs: 60_000,
    nowMs: nowSec * 1000 + 500,
    config: distCfg,
    accessToken: 'mock-server-access-token',
    fetchFn: sim.fetchFn,
    failClosed: true,
  });
  resetServerAuthCachesForTests(); // Simulate Instance C (empty L1 memory!)
  const r3 = await checkDistributedRateLimit({
    key: 'dist-test-uid',
    maxRequests: 2,
    windowMs: 60_000,
    nowMs: nowSec * 1000 + 1000,
    config: distCfg,
    accessToken: 'mock-server-access-token',
    fetchFn: sim.fetchFn,
    failClosed: true,
  });
  assertTest(
    'Distributed Rate Limit',
    'Firestore transactional rate limiter enforces limit across 3 separate cold-start serverless instances',
    r1.allowed === true &&
      r1.store === 'firestore' &&
      r2.allowed === true &&
      r2.store === 'firestore' &&
      r3.allowed === false &&
      r3.store === 'firestore',
    `instA=${r1.allowed}/${r1.store}, instB=${r2.allowed}/${r2.store}, instC=${r3.allowed}/${r3.store}`
  );

  // 2i. Rate limiter test on tight handler
  const tightHandler = createScoringHandler({
    getConfig: () => ({
      projectId: 'omrwallah',
      projectNumber: '442690858936',
      firestoreDatabaseId: 'test-db',
      storageBucket: 'omrwallah.firebasestorage.app',
    }),
    ipRateLimitPerMin: 2,
    uidRateLimitPerMin: 2,
    fetchFn: sim.fetchFn,
  });
  const rlStatuses: number[] = [];
  for (let i = 0; i < 3; i++) {
    const m = createMockRes();
    await tightHandler({ method: 'POST', headers: { 'x-forwarded-for': '198.51.100.77' }, body: {} }, m.res);
    rlStatuses.push(m.getStatus());
  }
  assertTest(
    'Rate Limiting',
    'Per-IP rate limiter returns HTTP 429 once sliding-window threshold is exceeded',
    rlStatuses[0] === 401 && rlStatuses[1] === 401 && rlStatuses[2] === 429,
    `statuses=${rlStatuses.join(',')}`
  );

  // =========================================================================
  // 3. SERVER ACCOUNT DELETION (/api/account/delete) TESTS
  // =========================================================================
  const delSim = new InMemoryGoogleSimulator();
  delSim.seedUser('uid-del-1', { validSince: nowSec - 200 });
  delSim.seedUser('uid-del-revoked', { validSince: nowSec + 50 });
  delSim.seedDoc('users', 'uid-del-1', { uid: 'uid-del-1', email: 'del@example.com' });
  delSim.seedDoc('omr_sheets', 'sheet-1', { userId: 'uid-del-1' });
  delSim.seedDoc('test_results', 'res-1', { userId: 'uid-del-1' });
  delSim.seedDoc('attempts', 'att-1', { userId: 'uid-del-1' });
  delSim.seedDoc('results', 'eval-1', { userId: 'uid-del-1' });
  delSim.seedDoc('bookmarks', 'bm-1', { userId: 'uid-del-1' });
  delSim.seedDoc('serverEvaluations', 'se-1', { userId: 'uid-del-1' });
  delSim.storageObjects.set('uid-del-1', ['users/uid-del-1/avatar.png']);

  const deleteHandler = createDeleteAccountHandler({
    getConfig: () => ({
      projectId: 'omrwallah',
      projectNumber: '442690858936',
      firestoreDatabaseId: 'test-db',
      storageBucket: 'omrwallah.firebasestorage.app',
    }),
    getAccessToken: async () => 'mock-server-access-token',
    verifyIdToken: (tok, pid) =>
      verifyFirebaseIdToken(tok, pid, {
        certsLoader: async () => ({ 'kid-auth-1': authKeys.publicKey }),
        nowSeconds: nowSec,
      }),
    verifyAppCheck: (p) =>
      verifyFirebaseAppCheckToken({
        ...p,
        jwksLoader,
        nowSeconds: nowSec,
      }),
    enforcementMode: 'enforce',
    fetchFn: delSim.fetchFn,
    nowSeconds: () => nowSec,
  });

  const callDelete = async (
    body: unknown,
    opts: { token?: string; appCheck?: string } = {}
  ) => {
    const mock = createMockRes();
    await deleteHandler(
      {
        method: 'POST',
        headers: {
          'x-forwarded-for': '198.51.100.88',
          ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
          ...(opts.appCheck !== undefined
            ? opts.appCheck
              ? { 'x-firebase-appcheck': opts.appCheck }
              : {}
            : { 'x-firebase-appcheck': validAppCheckJwt }),
        },
        body,
      },
      mock.res
    );
    return { status: mock.getStatus(), body: mock.getJson() };
  };

  const staleToken = makeTokenFor('uid-del-1', -20, -600); // auth_time 10 min ago
  const freshDelToken = makeTokenFor('uid-del-1', -20, -30);
  const revokedDelToken = makeTokenFor('uid-del-revoked', -20, -30);

  const staleDelRes = await callDelete({ confirm: 'DELETE' }, { token: staleToken });
  const revokedDelRes = await callDelete({ confirm: 'DELETE' }, { token: revokedDelToken });
  assertTest(
    'Account Deletion Auth',
    'Enforces recent auth (403 requiresReauth) and rejects revoked token (401 TOKEN_REVOKED)',
    staleDelRes.status === 403 &&
      staleDelRes.body?.requiresReauth === true &&
      revokedDelRes.status === 401 &&
      revokedDelRes.body?.code === 'TOKEN_REVOKED',
    `stale=${staleDelRes.status}/requiresReauth=${staleDelRes.body?.requiresReauth}, revoked=${revokedDelRes.status}/${revokedDelRes.body?.code}`
  );

  // Fail-closed test: storage fails -> must return 500, retryable=true, and NOT delete Firebase Auth user!
  delSim.failStepCollection = 'storage_private_files';
  const failedDelRes = await callDelete({ confirm: 'DELETE' }, { token: freshDelToken });
  const authSurvivedFailure = delSim.authDeleteCalls.length === 0 && delSim.users.has('uid-del-1');
  // Retry after storage recovers -> must succeed and delete remaining storage + Auth!
  delSim.failStepCollection = null;
  const retryDelRes = await callDelete({ confirm: 'DELETE' }, { token: freshDelToken });
  const allCleaned =
    delSim.authDeleteCalls.includes('uid-del-1') &&
    !delSim.users.has('uid-del-1') &&
    !delSim.docs.has('users/uid-del-1') &&
    !delSim.docs.has('serverEvaluations/se-1') &&
    (delSim.storageObjects.get('uid-del-1') || []).length === 0;
  assertTest(
    'Account Deletion Fail-Closed',
    'Preserves Auth login on partial cleanup failure (500 retryable) and completes cleanly on retry (200)',
    failedDelRes.status === 500 &&
      failedDelRes.body?.ok === false &&
      failedDelRes.body?.retryable === true &&
      authSurvivedFailure &&
      retryDelRes.status === 200 &&
      retryDelRes.body?.ok === true &&
      allCleaned,
    `failStatus=${failedDelRes.status}, authPreserved=${authSurvivedFailure}, retryStatus=${retryDelRes.status}, allCleaned=${allCleaned}`
  );

  // =========================================================================
  // 4. CLIENT SCORING PROVENANCE & GUEST PRACTICE INTEGRITY
  // =========================================================================
  const guestPyq = evaluatePaperAttempt({
    attemptId: 'guest-pyq-1',
    paper: DEMO_CTET_PAPER_RECORD,
    answers: { 1: 'A', 2: 'B' },
    timeTakenSeconds: 45,
  });
  const guestCbt = evaluateCBTAttempt({
    attemptId: 'guest-cbt-1',
    paper: DEMO_SSC_CBT_PAPER_RECORD,
    answers: { 1: 'A', 2: 'B' },
    timeTakenSeconds: 45,
  });
  const failedMerge = applyServerEvaluationToUnifiedResult(guestCbt, {
    ok: false,
    unavailable: true,
    verifiedByServer: false,
  });
  const spoofedMerge = applyServerEvaluationToUnifiedResult(guestCbt, {
    ok: true,
    verifiedByServer: false, // server did not assert verifiedByServer: true
    score: 99,
  });
  const verifiedMerge = applyServerEvaluationToUnifiedResult(guestCbt, {
    ok: true,
    verifiedByServer: true,
    evaluationId: 'se_verified_123',
    score: 4,
    maxScore: 48,
    percentage: 8.33,
    accuracy: 100,
    correct: 2,
    wrong: 0,
    unattempted: 22,
    dropped: 0,
    attempted: 2,
  });
  assertTest(
    'Client Scoring Provenance',
    'Client-generated results are always verifiedByServer=false; only valid server response sets verifiedByServer=true',
    guestPyq.verifiedByServer === false &&
      guestCbt.verifiedByServer === false &&
      failedMerge.verifiedByServer === false &&
      spoofedMerge.verifiedByServer === false &&
      verifiedMerge.verifiedByServer === true &&
      verifiedMerge.serverEvaluationId === 'se_verified_123' &&
      !isPaperEligibleForServerScoring(DEMO_CTET_PAPER_RECORD) &&
      isPaperEligibleForServerScoring({ id: 'pyq-real', status: 'published', paperType: 'pyq' }) &&
      isCompetitiveServerOnlyPaper({ id: 'comp-1', competitiveLocked: true }),
    `guestPyq=${guestPyq.verifiedByServer}, guestCbt=${guestCbt.verifiedByServer}, spoofed=${spoofedMerge.verifiedByServer}, verified=${verifiedMerge.verifiedByServer}`
  );

  // =========================================================================
  // 5. RETIRED /scan HTTP 410 HANDLER & SEO ROUTING (PRERENDERED 200 vs REAL 404)
  // =========================================================================
  const goneMock = createMockRes();
  goneHandler({ method: 'GET', url: '/scan' } as any, goneMock.res as any);
  assertTest(
    'SEO 410 Gone',
    '/api/gone returns genuine HTTP 410 Gone with X-Robots-Tag: noindex, nofollow',
    goneMock.getStatus() === 410 &&
      goneMock.getHeaders()['x-robots-tag'] === 'noindex, nofollow' &&
      String(goneMock.getText() || '').includes('noindex, nofollow'),
    `status=${goneMock.getStatus()}, x-robots-tag=${goneMock.getHeaders()['x-robots-tag']}`
  );

  // Simulate Vercel static + rewrite resolution against dist/ and vercel.json
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const firebaseCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8'));

  const rewrites: Array<{ source: string; destination: string }> = vercelCfg.rewrites || [];
  const hasWildcardSoft404 = rewrites.some((r) =>
    ['/blog/:path*', '/pyq/:path*', '/cbt/:path*', '/mock-tests/:path*'].includes(r.source)
  );
  const hasStaticIndexShadow = rewrites.some(
    (r) => r.destination === '/index.html'
  );
  const fbHasWildcardSoft404 = (firebaseCfg.hosting?.rewrites || []).some((r: any) =>
    ['/blog/**', '/pyq/**', '/cbt/**', '/mock-tests/**'].includes(r.source)
  );
  assertTest(
    'SEO Routing Config',
    'vercel.json & firebase.json have ZERO soft-404 wildcard rewrites and ZERO /index.html prerender shadowing',
    !hasWildcardSoft404 && !hasStaticIndexShadow && !fbHasWildcardSoft404,
    `vercelWildcard=${hasWildcardSoft404}, vercelIndexShadow=${hasStaticIndexShadow}, firebaseWildcard=${fbHasWildcardSoft404}`
  );

  function matchVercelRewrite(pathname: string): string | null {
    for (const r of rewrites) {
      const pattern =
        '^' +
        r.source
          .replace(/\/:path\*/g, '(?:/.*)?')
          .replace(/\/:[a-zA-Z0-9_]+/g, '/[^/]+') +
        '$';
      if (new RegExp(pattern).test(pathname)) {
        return r.destination;
      }
    }
    return null;
  }

  function simulateVercelRequest(pathname: string): { status: number; filePath: string; html: string } {
    const rewritten = matchVercelRewrite(pathname);
    if (rewritten === '/api/gone') {
      return { status: 410, filePath: '/api/gone', html: '' };
    }
    if (rewritten && rewritten.endsWith('.html')) {
      const abs = path.join(DIST, rewritten.replace(/^\/+/, ''));
      if (fs.existsSync(abs)) {
        return { status: 200, filePath: rewritten, html: fs.readFileSync(abs, 'utf8') };
      }
    }
    const clean = pathname.replace(/^\/+|\/+$/g, '');
    if (!clean) {
      const idx = path.join(DIST, 'index.html');
      return { status: 200, filePath: '/index.html', html: fs.readFileSync(idx, 'utf8') };
    }
    const flat = path.join(DIST, `${clean}.html`);
    if (fs.existsSync(flat)) {
      return { status: 200, filePath: `/${clean}.html`, html: fs.readFileSync(flat, 'utf8') };
    }
    const dirIdx = path.join(DIST, clean, 'index.html');
    if (fs.existsSync(dirIdx)) {
      return { status: 200, filePath: `/${clean}/index.html`, html: fs.readFileSync(dirIdx, 'utf8') };
    }
    const notFound = path.join(DIST, '404.html');
    return {
      status: 404,
      filePath: '/404.html',
      html: fs.existsSync(notFound) ? fs.readFileSync(notFound, 'utf8') : '',
    };
  }

  if (fs.existsSync(path.join(DIST, 'index.html'))) {
    const validRoutesToCheck = [
      { path: '/', expectCanonical: 'https://omrwallah.in/' },
      { path: '/creator', expectCanonical: 'https://omrwallah.in/creator' },
      { path: '/pyq', expectCanonical: 'https://omrwallah.in/pyq' },
      { path: '/pyq/reet', expectCanonical: 'https://omrwallah.in/pyq/reet' },
      {
        path: '/pyq/ctet/ctet-paper-1-february-2026-set-s',
        expectCanonical: 'https://omrwallah.in/pyq/ctet/ctet-paper-1-february-2026-set-s',
      },
      {
        path: '/cbt/mp-police/mp-police-constable-01-feb-2022-shift-1',
        expectCanonical: 'https://omrwallah.in/cbt/mp-police/mp-police-constable-01-feb-2022-shift-1',
      },
      { path: '/copyright-policy', expectCanonical: 'https://omrwallah.in/copyright-policy' },
    ];
    const brokenValid: string[] = [];
    for (const item of validRoutesToCheck) {
      const resp = simulateVercelRequest(item.path);
      if (
        resp.status !== 200 ||
        !resp.html.includes(`rel="canonical" href="${item.expectCanonical}"`) ||
        !resp.html.includes('<h1') ||
        !resp.html.includes('G-BRCKWGNR3M')
      ) {
        brokenValid.push(`${item.path} (status=${resp.status}, file=${resp.filePath})`);
      }
    }
    assertTest(
      'SEO Prerendered HTML',
      'Valid routes serve route-specific prerendered HTML (200) with canonicals, <h1>, and GA4 G-BRCKWGNR3M',
      brokenValid.length === 0,
      brokenValid.length === 0
        ? `All ${validRoutesToCheck.length} sampled valid routes serve prerendered static HTML cleanly`
        : `Failed: ${brokenValid.join(', ')}`
    );

    const invalidNestedRoutes = [
      '/blog/non-existent-article-v271',
      '/pyq/fake-exam/fake-paper-v271',
      '/cbt/fake-exam/fake-paper-v271',
      '/mock-tests/fake-exam/fake-mock-v271',
      '/completely-unknown-route',
    ];
    const soft404s = invalidNestedRoutes.filter((p) => {
      const r = simulateVercelRequest(p);
      return r.status !== 404 || !r.html.includes('noindex, nofollow');
    });
    assertTest(
      'SEO Real 404',
      'Invalid nested /blog/*, /pyq/*, /cbt/*, /mock-tests/* URLs return genuine HTTP 404 (no soft-404)',
      soft404s.length === 0,
      soft404s.length === 0
        ? `All ${invalidNestedRoutes.length} invalid nested URLs resolved to HTTP 404 /404.html`
        : `Soft-404 detected on: ${soft404s.join(', ')}`
    );

    const adminSub = simulateVercelRequest('/admin/papers');
    const scanRoot = simulateVercelRequest('/scan');
    const scanSub = simulateVercelRequest('/scan/legacy');
    const practiceSub = simulateVercelRequest('/pyq/ctet/ctet-paper-1-february-2026-set-s/practice');
    const customSub = simulateVercelRequest('/mock-tests/custom/cust_999/attempt');
    assertTest(
      'SEO Admin/Scan/Practice',
      '/admin/* serves noindex admin shell (200), /scan & /scan/* return 410, valid practice/custom attempt routes return 200',
      adminSub.status === 200 &&
        adminSub.filePath === '/admin/index.html' &&
        adminSub.html.includes('noindex, nofollow') &&
        scanRoot.status === 410 &&
        scanSub.status === 410 &&
        practiceSub.status === 200 &&
        customSub.status === 200,
      `admin=${adminSub.status}/${adminSub.filePath}, scanRoot=${scanRoot.status}, scanSub=${scanSub.status}, practice=${practiceSub.status}, custom=${customSub.status}`
    );

    const pubSitemap = fs.readFileSync(path.join(PUBLIC, 'sitemap.xml'), 'utf8');
    const distSitemap = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
    const pubUrls = Array.from(pubSitemap.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1]);
    const distUrls = Array.from(distSitemap.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1]);
    assertTest(
      'SEO Sitemap Integrity',
      'public/sitemap.xml & dist/sitemap.xml preserve all 58 published URLs (incl. 5 REET & Feb 2026 CTET papers)',
      pubUrls.length >= 58 &&
        pubUrls.length === distUrls.length &&
        pubUrls.includes('https://omrwallah.in/pyq/reet/reet-level-1-2024-shift-1-series-a') &&
        pubUrls.includes('https://omrwallah.in/pyq/ctet/ctet-paper-1-february-2026-set-s'),
      `public=${pubUrls.length}, dist=${distUrls.length}`
    );
  } else {
    assertTest(
      'SEO Dist Check',
      'dist/ build output must exist before running V27.1 SEO verification',
      false,
      'dist/index.html missing — run npm run build first'
    );
  }

  // Summary
  const failed = results.filter((r) => !r.passed);
  console.log('\n====================================================================');
  console.log(`OMRWallah V27.1 Security & SEO Suite: ${results.length - failed.length}/${results.length} PASSED`);
  console.log('====================================================================');
  if (failed.length > 0) {
    for (const f of failed) {
      console.error(`FAILED: (${f.group}) ${f.name} -> ${f.detail}`);
    }
    process.exit(1);
  }
  process.exit(0);
}

runSuite().catch((err) => {
  console.error('Fatal error in V27.1 security suite:', err);
  process.exit(1);
});
