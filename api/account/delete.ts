import {
  AppCheckEnforcementMode,
  AppCheckVerificationResult,
  DecodedFirebaseIdToken,
  FetchLike,
  RevocationCheckResult,
  ServerProjectConfig,
  checkDistributedRateLimit,
  checkRateLimit,
  extractBearerToken,
  firestoreRequest,
  getClientIp,
  getServerAccessToken,
  getServerProjectConfig,
  parseJsonBodySafe,
  verifyFirebaseAppCheckToken,
  verifyFirebaseIdToken,
  verifyFirebaseTokenNotRevoked,
} from '../_lib/firebaseServerAuth.js';

export interface VercelLikeRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

interface DeletionStepResult {
  step: string;
  ok: boolean;
  deletedCount: number;
  error?: string;
}

export interface DeleteAccountHandlerDeps {
  getConfig?: () => ServerProjectConfig;
  getAccessToken?: () => Promise<string | null>;
  verifyIdToken?: (token: string, projectId: string) => Promise<DecodedFirebaseIdToken>;
  verifyNotRevoked?: (params: {
    projectId: string;
    uid: string;
    iat: number;
    accessToken: string;
  }) => Promise<RevocationCheckResult>;
  verifyAppCheck?: (params: {
    headers: Record<string, string | string[] | undefined>;
    projectId: string;
    projectNumber: string;
    enforcementMode?: AppCheckEnforcementMode;
  }) => Promise<AppCheckVerificationResult>;
  fetchFn?: FetchLike;
  enforcementMode?: AppCheckEnforcementMode;
  nowSeconds?: () => number;
  ipRateLimitPerMin?: number;
  uidRateLimitPerMin?: number;
}

const RECENT_AUTH_WINDOW_SECONDS = 5 * 60; // 5 minutes

async function listOwnedFirestoreDocPaths(
  config: ServerProjectConfig,
  accessToken: string,
  collectionId: string,
  uid: string,
  fetchFn: FetchLike
): Promise<string[]> {
  const res = await firestoreRequest(
    config,
    accessToken,
    'documents:runQuery',
    {
      method: 'POST',
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'userId' },
              op: 'EQUAL',
              value: { stringValue: uid },
            },
          },
          select: { fields: [{ fieldPath: 'userId' }] },
          limit: 500,
        },
      }),
    },
    fetchFn
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Query ${collectionId} failed (HTTP ${res.status}): ${text}`);
  }

  const rows = (await res.json()) as Array<{ document?: { name?: string } }>;
  const names: string[] = [];
  for (const row of rows) {
    if (row?.document?.name) {
      names.push(row.document.name);
    }
  }
  return names;
}

async function deleteFirestoreDocByFullName(
  accessToken: string,
  fullName: string,
  fetchFn: FetchLike
): Promise<void> {
  const url = `https://firestore.googleapis.com/v1/${fullName}`;
  const res = await fetchFn(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404) {
    const text = await res.text().catch(() => '');
    throw new Error(`Failed deleting ${fullName} (HTTP ${res.status}): ${text}`);
  }
}

async function deleteOwnedCollection(
  config: ServerProjectConfig,
  accessToken: string,
  collectionId: string,
  uid: string,
  fetchFn: FetchLike
): Promise<DeletionStepResult> {
  try {
    let totalDeleted = 0;
    for (let batch = 0; batch < 10; batch++) {
      const names = await listOwnedFirestoreDocPaths(config, accessToken, collectionId, uid, fetchFn);
      if (names.length === 0) break;
      for (const name of names) {
        await deleteFirestoreDocByFullName(accessToken, name, fetchFn);
        totalDeleted += 1;
      }
      if (names.length < 500) break;
    }
    return { step: collectionId, ok: true, deletedCount: totalDeleted };
  } catch (err) {
    return {
      step: collectionId,
      ok: false,
      deletedCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function deleteUserStorageObjects(
  bucket: string,
  accessToken: string,
  uid: string,
  fetchFn: FetchLike
): Promise<DeletionStepResult> {
  try {
    const prefix = `users/${uid}/`;
    let deletedCount = 0;
    let pageToken: string | undefined;

    for (let page = 0; page < 10; page++) {
      const params = new URLSearchParams({ prefix, maxResults: '200' });
      if (pageToken) params.set('pageToken', pageToken);

      const listUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
        bucket
      )}/o?${params.toString()}`;
      const listRes = await fetchFn(listUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (listRes.status === 404) {
        return { step: 'storage_private_files', ok: true, deletedCount: 0 };
      }
      if (!listRes.ok) {
        const errText = await listRes.text().catch(() => '');
        throw new Error(`Storage list failed (HTTP ${listRes.status}): ${errText}`);
      }

      const data = (await listRes.json()) as {
        items?: Array<{ name?: string }>;
        nextPageToken?: string;
      };
      const items = data.items || [];
      for (const item of items) {
        if (!item.name) continue;
        const delUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
          bucket
        )}/o/${encodeURIComponent(item.name)}`;
        const delRes = await fetchFn(delUrl, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!delRes.ok && delRes.status !== 404) {
          const errText = await delRes.text().catch(() => '');
          throw new Error(`Failed deleting storage object ${item.name} (HTTP ${delRes.status}): ${errText}`);
        }
        deletedCount += 1;
      }

      if (!data.nextPageToken) break;
      pageToken = data.nextPageToken;
    }

    return { step: 'storage_private_files', ok: true, deletedCount };
  } catch (err) {
    return {
      step: 'storage_private_files',
      ok: false,
      deletedCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function deleteFirebaseAuthAccount(
  projectId: string,
  accessToken: string,
  uid: string,
  fetchFn: FetchLike
): Promise<DeletionStepResult> {
  try {
    const res = await fetchFn(
      `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/accounts:delete`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ localId: uid }),
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      if (text.includes('USER_NOT_FOUND')) {
        return { step: 'firebase_auth', ok: true, deletedCount: 0 };
      }
      throw new Error(`Identity Toolkit delete failed (HTTP ${res.status}): ${text}`);
    }

    return { step: 'firebase_auth', ok: true, deletedCount: 1 };
  } catch (err) {
    return {
      step: 'firebase_auth',
      ok: false,
      deletedCount: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Authenticated, fail-closed, retryable server-side account deletion workflow.
 *
 * V27.1 security guarantees:
 *  - Verifies Firebase ID token (RS256) + Identity Toolkit token revocation check.
 *  - Verifies staged Firebase App Check token (off|monitor|enforce).
 *  - Enforces rate limiting, payload validation, and recent authentication (auth_time <= 5 minutes).
 *  - Deletes owned omr_sheets, test_results, attempts, results, bookmarks, serverEvaluations,
 *    private Storage files (users/{uid}/**), and users/{uid} profile.
 *  - NEVER deletes Firebase Auth login or reports ok=true if ANY required cleanup step fails.
 */
export function createDeleteAccountHandler(deps: DeleteAccountHandlerDeps = {}) {
  const fetchFn = deps.fetchFn || fetch;
  const ipRateLimitPerMin = deps.ipRateLimitPerMin ?? 10;
  const uidRateLimitPerMin = deps.uidRateLimitPerMin ?? 5;

  return async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      res.status(405).json({ ok: false, message: 'Method not allowed. Use POST.' });
      return;
    }

    // 1. Per-IP rate limit
    const clientIp = getClientIp(req.headers);
    const ipLimit = checkRateLimit(`delete:ip:${clientIp}`, ipRateLimitPerMin, 60_000);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        retryable: true,
        message: 'Too many account deletion requests. Please wait a minute and try again.',
      });
      return;
    }

    // 2. Safe body parsing & explicit confirmation check
    const parsedBody = parseJsonBodySafe<{ confirm?: string }>(req.body, 8 * 1024);
    if (!parsedBody.ok || !parsedBody.data) {
      res.status(parsedBody.status || 400).json({
        ok: false,
        message: parsedBody.error || 'Malformed request body.',
      });
      return;
    }
    if (parsedBody.data.confirm !== 'DELETE') {
      res.status(400).json({
        ok: false,
        message: 'Explicit deletion confirmation ("DELETE") is required.',
      });
      return;
    }

    const idToken = extractBearerToken(req.headers.authorization || req.headers.Authorization);
    if (!idToken) {
      res.status(401).json({ ok: false, message: 'Missing Authorization Bearer token.' });
      return;
    }

    const config = deps.getConfig ? deps.getConfig() : getServerProjectConfig();

    // 3. Staged Firebase App Check verification
    const appCheckResult = deps.verifyAppCheck
      ? await deps.verifyAppCheck({
          headers: req.headers,
          projectId: config.projectId,
          projectNumber: config.projectNumber,
          enforcementMode: deps.enforcementMode,
        })
      : await verifyFirebaseAppCheckToken({
          headers: req.headers,
          projectId: config.projectId,
          projectNumber: config.projectNumber,
          enforcementMode: deps.enforcementMode,
          fetchFn,
        });

    if (!appCheckResult.allowed) {
      res.status(appCheckResult.status || 401).json({
        ok: false,
        code: appCheckResult.code || 'APP_CHECK_REQUIRED',
        message: appCheckResult.error || 'Valid Firebase App Check token is required.',
      });
      return;
    }

    // 4. Verify Firebase ID Token
    let decoded: DecodedFirebaseIdToken;
    try {
      decoded = deps.verifyIdToken
        ? await deps.verifyIdToken(idToken, config.projectId)
        : await verifyFirebaseIdToken(idToken, config.projectId, { fetchFn });
    } catch (err) {
      res.status(401).json({
        ok: false,
        message: err instanceof Error ? err.message : 'Invalid Firebase authentication token.',
      });
      return;
    }

    // 5. Per-UID rate limit
    const uidLimit = checkRateLimit(`delete:uid:${decoded.uid}`, uidRateLimitPerMin, 60_000);
    if (!uidLimit.allowed) {
      res.setHeader('Retry-After', String(uidLimit.retryAfterSeconds));
      res.status(429).json({
        ok: false,
        retryable: true,
        message: 'Too many account deletion attempts. Please wait a minute and retry.',
      });
      return;
    }

    // 6. Enforce recent authentication (<= 5 minutes)
    const nowSec = deps.nowSeconds ? deps.nowSeconds() : Math.floor(Date.now() / 1000);
    if (!decoded.authTime || nowSec - decoded.authTime > RECENT_AUTH_WINDOW_SECONDS) {
      res.status(403).json({
        ok: false,
        requiresReauth: true,
        retryable: true,
        message: 'Recent authentication (within 5 minutes) is required before permanent account deletion.',
      });
      return;
    }

    // 7. Acquire server access token
    let accessToken: string | null;
    try {
      accessToken = deps.getAccessToken
        ? await deps.getAccessToken()
        : await getServerAccessToken(fetchFn);
    } catch (err) {
      res.status(503).json({
        ok: false,
        retryable: true,
        message: err instanceof Error ? err.message : 'Server credentials failed to initialize.',
      });
      return;
    }

    if (!accessToken) {
      res.status(503).json({
        ok: false,
        retryable: true,
        message: 'Server-side deletion credentials are not configured in this environment.',
      });
      return;
    }

    // 7b. Distributed per-UID rate limit across all serverless instances
    const distUidLimit = await checkDistributedRateLimit({
      key: `delete:uid:${decoded.uid}`,
      maxRequests: uidRateLimitPerMin,
      windowMs: 60_000,
      nowMs: nowSec * 1000,
      config,
      accessToken,
      fetchFn,
      failClosed: true,
    });
    if (!distUidLimit.allowed) {
      res.setHeader('Retry-After', String(distUidLimit.retryAfterSeconds));
      res.status(distUidLimit.error ? 503 : 429).json({
        ok: false,
        retryable: true,
        message: distUidLimit.error
          ? 'Rate-limit service temporarily unavailable. Please retry shortly.'
          : 'Too many account deletion attempts. Please wait a minute and retry.',
      });
      return;
    }

    // 8. Verify token has NOT been revoked before deleting any user data
    const revocationResult = deps.verifyNotRevoked
      ? await deps.verifyNotRevoked({
          projectId: config.projectId,
          uid: decoded.uid,
          iat: decoded.iat,
          accessToken,
        })
      : await verifyFirebaseTokenNotRevoked({
          projectId: config.projectId,
          uid: decoded.uid,
          iat: decoded.iat,
          accessToken,
          fetchFn,
        });

    if (!revocationResult.ok) {
      res.status(revocationResult.status || 401).json({
        ok: false,
        requiresReauth: revocationResult.code === 'TOKEN_REVOKED',
        code: revocationResult.code || 'TOKEN_REVOKED',
        message: revocationResult.error || 'Authentication token has been revoked. Please sign in again.',
      });
      return;
    }

    const uid = decoded.uid;
    const steps: DeletionStepResult[] = [];

    // 9. Delete all user-owned Firestore collections
    const collections = [
      'omr_sheets',
      'test_results',
      'attempts',
      'results',
      'bookmarks',
      'serverEvaluations',
      'scoringQuotas',
    ] as const;
    const deletedCounts: Record<string, number> = {};

    for (const col of collections) {
      const stepRes = await deleteOwnedCollection(config, accessToken, col, uid, fetchFn);
      steps.push(stepRes);
      deletedCounts[col] = stepRes.deletedCount;
    }

    // 10. Delete all private Storage files under users/{uid}/**
    const storageRes = await deleteUserStorageObjects(config.storageBucket, accessToken, uid, fetchFn);
    steps.push(storageRes);
    deletedCounts.storageFiles = storageRes.deletedCount;

    // 11. Delete user profile document users/{uid}
    try {
      const profileRes = await firestoreRequest(
        config,
        accessToken,
        `documents/users/${encodeURIComponent(uid)}`,
        { method: 'DELETE' },
        fetchFn
      );
      if (profileRes.ok || profileRes.status === 404) {
        steps.push({ step: 'users_profile', ok: true, deletedCount: profileRes.ok ? 1 : 0 });
      } else {
        const text = await profileRes.text().catch(() => '');
        steps.push({
          step: 'users_profile',
          ok: false,
          deletedCount: 0,
          error: `Profile delete failed (HTTP ${profileRes.status}): ${text}`,
        });
      }
    } catch (err) {
      steps.push({
        step: 'users_profile',
        ok: false,
        deletedCount: 0,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    // Fail-closed gate: NEVER delete Firebase Auth account or claim success if any required cleanup step failed
    const failedSteps = steps.filter((s) => !s.ok).map((s) => s.step);
    if (failedSteps.length > 0) {
      res.status(500).json({
        ok: false,
        retryable: true,
        failedSteps,
        deletedCounts,
        message: `Account deletion paused because required cleanup failed for: ${failedSteps.join(
          ', '
        )}. Your account login was preserved so you can safely retry.`,
      });
      return;
    }

    // 12. All cloud data removed cleanly -> permanently delete Firebase Auth user record
    const authStep = await deleteFirebaseAuthAccount(config.projectId, accessToken, uid, fetchFn);
    steps.push(authStep);
    if (!authStep.ok) {
      res.status(500).json({
        ok: false,
        retryable: true,
        failedSteps: ['firebase_auth'],
        deletedCounts,
        message:
          'All cloud data was deleted, but deleting the authentication record failed temporarily. Please retry to finish.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      retryable: false,
      deletedCounts,
      message:
        'Your account, profile, OMR sheets, attempts, results, bookmarks, and private files have been permanently deleted.',
    });
  };
}

export default createDeleteAccountHandler();
