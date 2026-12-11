/**
 * OMRWallah V28.1 Real Firebase Firestore & Storage Emulator Security Rules Test Suite
 *
 * STRICT POLICY:
 * - Executes REAL allow/deny HTTP requests against live Firebase Firestore & Storage Emulators
 *   running on Java 21+.
 * - Tests the REAL named Firestore database `ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40`
 *   as well as cross-service Storage Rules admin lookup against that exact named DB.
 * - NEVER marks skipped emulator tests as PASS — exits with non-zero code (1) whenever
 *   required emulators cannot run.
 */
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PROJECT_ID = 'omrwallah';
const NAMED_DB_ID = 'ai-studio-omrwallah-fd723d84-0096-4f63-a014-2dde82181e40';
const DEFAULT_DB_ID = '(default)';
const FIRESTORE_PORT = 8080;
const STORAGE_PORT = 9199;

interface RuleTestResult {
  service: 'Firestore' | 'Storage';
  name: string;
  passed: boolean;
  detail: string;
}

const results: RuleTestResult[] = [];
function record(service: 'Firestore' | 'Storage', name: string, passed: boolean, detail: string) {
  results.push({ service, name, passed, detail });
  console.log(`[${passed ? 'PASS' : 'FAIL'}] (${service} Rules) ${name} — ${detail}`);
}

function base64Url(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function mintEmulatorToken(params: {
  uid: string;
  email?: string;
  authTimeSeconds?: number;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'none', typ: 'JWT' };
  const payload = {
    iss: `https://securetoken.google.com/${PROJECT_ID}`,
    aud: PROJECT_ID,
    auth_time: params.authTimeSeconds ?? now - 30,
    user_id: params.uid,
    sub: params.uid,
    iat: now - 10,
    exp: now + 3600,
    email: params.email || `${params.uid}@example.com`,
    email_verified: true,
    firebase: { sign_in_provider: 'password' },
  };
  return `${base64Url(header)}.${base64Url(payload)}.`;
}

async function isPortReachable(url: string): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res.status > 0;
  } catch {
    return false;
  }
}

function hasJavaRuntime(): boolean {
  try {
    execSync('java -version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function hasFirebaseCli(): boolean {
  try {
    execSync('firebase --version', { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

async function runFirestoreRuleTests(firestoreHost: string) {
  const baseForDb = (dbId: string) =>
    `http://${firestoreHost}/v1/projects/${PROJECT_ID}/databases/${encodeURIComponent(dbId)}/documents`;
  const now = Math.floor(Date.now() / 1000);

  const aliceFresh = mintEmulatorToken({ uid: 'uid-alice', authTimeSeconds: now - 30 });
  const aliceStale = mintEmulatorToken({ uid: 'uid-alice', authTimeSeconds: now - 900 });
  const bobFresh = mintEmulatorToken({ uid: 'uid-bob', authTimeSeconds: now - 30 });
  const ownerAdmin = 'owner'; // Emulator admin bypass token

  const fsReq = (
    method: string,
    relPath: string,
    token?: string,
    body?: Record<string, unknown>,
    dbId: string = NAMED_DB_ID
  ) =>
    fetch(`${baseForDb(dbId)}/${relPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });

  // Clear both named DB and default DB before running tests
  await fetch(
    `http://${firestoreHost}/emulator/v1/projects/${PROJECT_ID}/databases/${encodeURIComponent(NAMED_DB_ID)}/documents`,
    { method: 'DELETE' }
  );
  await fetch(
    `http://${firestoreHost}/emulator/v1/projects/${PROJECT_ID}/databases/${encodeURIComponent(DEFAULT_DB_ID)}/documents`,
    { method: 'DELETE' }
  );

  // 1. Users: allow owner create with safe allowlisted student fields; deny role escalation
  const createSafeUser = await fsReq('PATCH', 'users/uid-alice', aliceFresh, {
    fields: {
      userId: { stringValue: 'uid-alice' },
      name: { stringValue: 'Alice Student' },
      email: { stringValue: 'uid-alice@example.com' },
      role: { stringValue: 'student' },
      plan: { stringValue: 'free' },
      createdAt: { stringValue: new Date().toISOString() },
      updatedAt: { stringValue: new Date().toISOString() },
    },
  });
  record(
    'Firestore',
    'Owner can create own users/{uid} in named DB with allowlisted fields and student/free defaults',
    createSafeUser.status === 200,
    `HTTP ${createSafeUser.status}`
  );

  const escalateRole = await fsReq('PATCH', 'users/uid-bob', bobFresh, {
    fields: {
      userId: { stringValue: 'uid-bob' },
      name: { stringValue: 'Bob Escalate' },
      email: { stringValue: 'uid-bob@example.com' },
      role: { stringValue: 'super_admin' },
      plan: { stringValue: 'free' },
    },
  });
  record(
    'Firestore',
    'Denies privilege escalation via role="super_admin" on users/{uid} create',
    escalateRole.status === 403,
    `HTTP ${escalateRole.status}`
  );

  const bobReadsAlice = await fsReq('GET', 'users/uid-alice', bobFresh);
  record(
    'Firestore',
    'Denies cross-user read of users/{uidA} by User B',
    bobReadsAlice.status === 403,
    `HTTP ${bobReadsAlice.status}`
  );

  // 2. Admins self-promotion blocked
  const selfPromoteAdmin = await fsReq('PATCH', 'admins/uid-bob', bobFresh, {
    fields: {
      uid: { stringValue: 'uid-bob' },
      role: { stringValue: 'super_admin' },
      active: { booleanValue: true },
    },
  });
  record(
    'Firestore',
    'Denies non-admin self-promotion into admins/{uid}',
    selfPromoteAdmin.status === 403,
    `HTTP ${selfPromoteAdmin.status}`
  );

  // 3. Recent-auth enforcement on users/{uid} deletion
  const staleDeleteUser = await fsReq('DELETE', 'users/uid-alice', aliceStale);
  record(
    'Firestore',
    'Denies users/{uid} delete with stale auth_time (>5 min)',
    staleDeleteUser.status === 403,
    `HTTP ${staleDeleteUser.status}`
  );

  const freshDeleteUser = await fsReq('DELETE', 'users/uid-alice', aliceFresh);
  record(
    'Firestore',
    'Allows users/{uid} delete with recent auth_time (<=5 min)',
    freshDeleteUser.status === 200,
    `HTTP ${freshDeleteUser.status}`
  );

  // 4. Competitive answer keys, serverEvaluations, scoringQuotas & rateLimits protection
  await fsReq('PATCH', 'competitiveAnswerKeys/comp-paper-1', ownerAdmin, {
    fields: { paperId: { stringValue: 'comp-paper-1' } },
  });
  await fsReq('PATCH', 'serverEvaluations/se_alice_1', ownerAdmin, {
    fields: {
      userId: { stringValue: 'uid-alice' },
      paperId: { stringValue: 'comp-paper-1' },
      score: { integerValue: '16' },
      verifiedByServer: { booleanValue: true },
    },
  });
  await fsReq('PATCH', 'scoringQuotas/sq_alice_comp1', ownerAdmin, {
    fields: {
      userId: { stringValue: 'uid-alice' },
      paperId: { stringValue: 'comp-paper-1' },
      count: { integerValue: '2' },
    },
  });
  await fsReq('PATCH', 'rateLimits/rl_bucket_1', ownerAdmin, {
    fields: { count: { integerValue: '5' } },
  });

  const aliceReadsCompKey = await fsReq('GET', 'competitiveAnswerKeys/comp-paper-1', aliceFresh);
  const aliceWritesCompKey = await fsReq('PATCH', 'competitiveAnswerKeys/comp-paper-1', aliceFresh, {
    fields: { hacked: { booleanValue: true } },
  });
  record(
    'Firestore',
    'Denies client read & write of competitiveAnswerKeys/{paperId}',
    aliceReadsCompKey.status === 403 && aliceWritesCompKey.status === 403,
    `read=HTTP ${aliceReadsCompKey.status}, write=HTTP ${aliceWritesCompKey.status}`
  );

  const aliceReadsOwnEval = await fsReq('GET', 'serverEvaluations/se_alice_1', aliceFresh);
  const bobReadsAliceEval = await fsReq('GET', 'serverEvaluations/se_alice_1', bobFresh);
  const aliceModifiesEval = await fsReq('PATCH', 'serverEvaluations/se_alice_1', aliceFresh, {
    fields: { userId: { stringValue: 'uid-alice' }, score: { integerValue: '999' } },
  });
  record(
    'Firestore',
    'serverEvaluations allows owner read only; denies cross-user read & all client writes',
    aliceReadsOwnEval.status === 200 &&
      bobReadsAliceEval.status === 403 &&
      aliceModifiesEval.status === 403,
    `ownerRead=${aliceReadsOwnEval.status}, otherRead=${bobReadsAliceEval.status}, clientWrite=${aliceModifiesEval.status}`
  );

  const aliceReadQuota = await fsReq('GET', 'scoringQuotas/sq_alice_comp1', aliceFresh);
  const aliceResetQuota = await fsReq('PATCH', 'scoringQuotas/sq_alice_comp1', aliceFresh, {
    fields: { count: { integerValue: '0' } },
  });
  const aliceReadRl = await fsReq('GET', 'rateLimits/rl_bucket_1', aliceFresh);
  const aliceDeleteRl = await fsReq('DELETE', 'rateLimits/rl_bucket_1', aliceFresh);
  record(
    'Firestore',
    'scoringQuotas & rateLimits are strictly server-only (client read/write/delete denied)',
    aliceReadQuota.status === 403 &&
      aliceResetQuota.status === 403 &&
      aliceReadRl.status === 403 &&
      aliceDeleteRl.status === 403,
    `readQuota=${aliceReadQuota.status}, resetQuota=${aliceResetQuota.status}, readRL=${aliceReadRl.status}, delRL=${aliceDeleteRl.status}`
  );

  // 5. Attempts anti-forgery: client cannot set serverAuthorized=true or mutate server-authorized attempts
  const forgeAttempt = await fsReq('PATCH', 'attempts/att_forged_1', aliceFresh, {
    fields: {
      id: { stringValue: 'att_forged_1' },
      userId: { stringValue: 'uid-alice' },
      paperId: { stringValue: 'comp-paper-1' },
      status: { stringValue: 'in_progress' },
      serverAuthorized: { booleanValue: true },
    },
  });
  await fsReq('PATCH', 'attempts/att_server_auth_1', ownerAdmin, {
    fields: {
      id: { stringValue: 'att_server_auth_1' },
      userId: { stringValue: 'uid-alice' },
      paperId: { stringValue: 'comp-paper-1' },
      status: { stringValue: 'in_progress' },
      serverAuthorized: { booleanValue: true },
      createdBy: { stringValue: 'server' },
    },
  });
  const tamperServerAttempt = await fsReq('PATCH', 'attempts/att_server_auth_1', aliceFresh, {
    fields: {
      id: { stringValue: 'att_server_auth_1' },
      userId: { stringValue: 'uid-alice' },
      paperId: { stringValue: 'comp-paper-1' },
      status: { stringValue: 'in_progress' },
      deadlineAt: { stringValue: '2099-01-01T00:00:00.000Z' },
    },
  });
  record(
    'Firestore',
    'attempts blocks client forgery of serverAuthorized=true and client tampering with server-authorized attempts',
    forgeAttempt.status === 403 && tamperServerAttempt.status === 403,
    `forgeCreate=${forgeAttempt.status}, tamperServerAttempt=${tamperServerAttempt.status}`
  );

  // 6. Owned omr_sheets cross-user isolation + field allowlist
  const aliceCreateSheet = await fsReq('PATCH', 'omr_sheets/sheet_alice_1', aliceFresh, {
    fields: {
      id: { stringValue: 'sheet_alice_1' },
      userId: { stringValue: 'uid-alice' },
      title: { stringValue: 'My Sheet' },
      questionsCount: { integerValue: '50' },
    },
  });
  const bobDeleteAliceSheet = await fsReq('DELETE', 'omr_sheets/sheet_alice_1', bobFresh);
  const aliceBadFieldSheet = await fsReq('PATCH', 'omr_sheets/sheet_alice_bad', aliceFresh, {
    fields: {
      id: { stringValue: 'sheet_alice_bad' },
      userId: { stringValue: 'uid-alice' },
      title: { stringValue: 'Bad Sheet' },
      questionsCount: { integerValue: '50' },
      isAdmin: { booleanValue: true },
    },
  });
  record(
    'Firestore',
    'omr_sheets enforces owner CRUD, blocks cross-user delete, and rejects disallowed fields',
    aliceCreateSheet.status === 200 &&
      bobDeleteAliceSheet.status === 403 &&
      aliceBadFieldSheet.status === 403,
    `create=${aliceCreateSheet.status}, bobDelete=${bobDeleteAliceSheet.status}, badField=${aliceBadFieldSheet.status}`
  );

  // Seed admin records for Storage Rules cross-service named-DB authorization tests:
  // 1. Real active super_admin in NAMED DB
  await fsReq(
    'PATCH',
    'admins/uid-superadmin',
    ownerAdmin,
    {
      fields: {
        uid: { stringValue: 'uid-superadmin' },
        role: { stringValue: 'super_admin' },
        active: { booleanValue: true },
      },
    },
    NAMED_DB_ID
  );
  // 2. Inactive admin in NAMED DB
  await fsReq(
    'PATCH',
    'admins/uid-inactive-admin',
    ownerAdmin,
    {
      fields: {
        uid: { stringValue: 'uid-inactive-admin' },
        role: { stringValue: 'super_admin' },
        active: { booleanValue: false },
      },
    },
    NAMED_DB_ID
  );
  // 3. Admin ONLY in (default) DB (NOT in named DB) -> must be DENIED by fixed storage.rules!
  await fsReq(
    'PATCH',
    'admins/uid-defaultdb-only',
    ownerAdmin,
    {
      fields: {
        uid: { stringValue: 'uid-defaultdb-only' },
        role: { stringValue: 'super_admin' },
        active: { booleanValue: true },
      },
    },
    DEFAULT_DB_ID
  );
}

async function runStorageRuleTests(storageHost: string) {
  const bucket = 'omrwallah.firebasestorage.app';
  const now = Math.floor(Date.now() / 1000);
  const aliceFresh = mintEmulatorToken({ uid: 'uid-alice', authTimeSeconds: now - 30 });
  const aliceStale = mintEmulatorToken({ uid: 'uid-alice', authTimeSeconds: now - 900 });
  const bobFresh = mintEmulatorToken({ uid: 'uid-bob', authTimeSeconds: now - 30 });
  const superAdminToken = mintEmulatorToken({ uid: 'uid-superadmin', authTimeSeconds: now - 30 });
  const inactiveAdminToken = mintEmulatorToken({ uid: 'uid-inactive-admin', authTimeSeconds: now - 30 });
  const defaultDbAdminToken = mintEmulatorToken({ uid: 'uid-defaultdb-only', authTimeSeconds: now - 30 });

  const upload = (objectPath: string, contentType: string, token?: string, body = 'hello') =>
    fetch(
      `http://${storageHost}/v0/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(
        objectPath
      )}`,
      {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'Content-Type': contentType,
        },
        body,
      }
    );

  const del = (objectPath: string, token: string) =>
    fetch(
      `http://${storageHost}/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectPath)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );

  const uploadPng = await upload('users/uid-alice/avatar.png', 'image/png', aliceFresh, 'PNGDATA');
  record(
    'Storage',
    'Allows owner to upload image/png under users/{uid}/',
    uploadPng.status === 200,
    `HTTP ${uploadPng.status}`
  );

  const uploadSvg = await upload(
    'users/uid-alice/xss.svg',
    'image/svg+xml',
    aliceFresh,
    '<svg onload=alert(1)></svg>'
  );
  record(
    'Storage',
    'Blocks SVG XSS upload (image/svg+xml) under users/{uid}/',
    uploadSvg.status === 403,
    `HTTP ${uploadSvg.status}`
  );

  const bobDelete = await del('users/uid-alice/avatar.png', bobFresh);
  const staleDelete = await del('users/uid-alice/avatar.png', aliceStale);
  const freshDelete = await del('users/uid-alice/avatar.png', aliceFresh);
  record(
    'Storage',
    'Blocks cross-user & stale-auth deletes; allows recent-auth owner delete (request.resource == null fix)',
    bobDelete.status === 403 &&
      staleDelete.status === 403 &&
      (freshDelete.status === 204 || freshDelete.status === 200),
    `bobDelete=${bobDelete.status}, staleDelete=${staleDelete.status}, freshDelete=${freshDelete.status}`
  );

  // V28.1 Blocker 4: Named Firestore DB Admin Authorization for CMS Media & Paper PDFs
  const adminUploadMedia = await upload(
    'cms/exam-media/ctet-banner.png',
    'image/png',
    superAdminToken,
    'PNGDATA'
  );
  const adminUploadPdf = await upload(
    'cms/paper-pdfs/ctet/paper1.pdf',
    'application/pdf',
    superAdminToken,
    '%PDF-1.4\n%%EOF'
  );
  record(
    'Storage',
    'Allows authorized Super Admin (in named Firestore DB) to upload CMS image & paper PDF',
    adminUploadMedia.status === 200 && adminUploadPdf.status === 200,
    `media=HTTP ${adminUploadMedia.status}, pdf=HTTP ${adminUploadPdf.status}`
  );

  const adminUploadSvg = await upload(
    'cms/exam-media/xss.svg',
    'image/svg+xml',
    superAdminToken,
    '<svg onload=alert(1)></svg>'
  );
  const userUploadMedia = await upload(
    'cms/exam-media/unauthorized.png',
    'image/png',
    aliceFresh,
    'PNGDATA'
  );
  const userUploadPdf = await upload(
    'cms/paper-pdfs/ctet/unauthorized.pdf',
    'application/pdf',
    aliceFresh,
    '%PDF-1.4'
  );
  const anonUploadPdf = await upload(
    'cms/paper-pdfs/ctet/anon.pdf',
    'application/pdf',
    undefined,
    '%PDF-1.4'
  );
  const inactiveAdminUpload = await upload(
    'cms/exam-media/inactive.png',
    'image/png',
    inactiveAdminToken,
    'PNGDATA'
  );
  const defaultDbAdminUpload = await upload(
    'cms/exam-media/wrongdb.png',
    'image/png',
    defaultDbAdminToken,
    'PNGDATA'
  );
  record(
    'Storage',
    'Blocks unauthorized user, anon, inactive admin, (default)-only admin & SVG XSS CMS uploads',
    adminUploadSvg.status === 403 &&
      userUploadMedia.status === 403 &&
      userUploadPdf.status === 403 &&
      anonUploadPdf.status === 403 &&
      inactiveAdminUpload.status === 403 &&
      defaultDbAdminUpload.status === 403,
    `adminSvg=${adminUploadSvg.status}, userMedia=${userUploadMedia.status}, userPdf=${userUploadPdf.status}, anonPdf=${anonUploadPdf.status}, inactiveAdmin=${inactiveAdminUpload.status}, defaultDbOnlyAdmin=${defaultDbAdminUpload.status}`
  );
}

async function main() {
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || `127.0.0.1:${FIRESTORE_PORT}`;
  const storageHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST || `127.0.0.1:${STORAGE_PORT}`;

  const fsUp = await isPortReachable(`http://${firestoreHost}/`);
  const stUp = await isPortReachable(`http://${storageHost}/`);

  if (!fsUp || !stUp) {
    if (process.env.OMRWALLAH_EMULATOR_EXEC_CHILD !== '1') {
      const javaOk = hasJavaRuntime();
      const cliOk = hasFirebaseCli();

      if (!javaOk || !cliOk) {
        const missing = [!javaOk ? 'Java Runtime (JDK 21+)' : null, !cliOk ? 'firebase CLI' : null]
          .filter(Boolean)
          .join(' and ');
        console.error(
          `\n[FAIL / BLOCKED] Mandatory Firestore & Storage Emulator rules tests could NOT execute: ${missing} is not available in this environment.`
        );
        console.error(
          'Per security policy, skipped emulator tests are NEVER reported as PASS. Install JDK 21+ and run:\n  npm run test:security:emulators'
        );
        process.exit(1);
      }

      console.log('[Emulator] Starting Firebase Firestore & Storage Emulators (Java 21+) for real rules testing...');
      const child = spawn(
        'firebase',
        [
          'emulators:exec',
          '--only',
          'firestore,storage',
          '--project',
          PROJECT_ID,
          'npx tsx scripts/testRulesEmulators.ts',
        ],
        {
          cwd: ROOT,
          stdio: 'inherit',
          env: {
            ...process.env,
            OMRWALLAH_EMULATOR_EXEC_CHILD: '1',
            FIRESTORE_EMULATOR_HOST: `127.0.0.1:${FIRESTORE_PORT}`,
            FIREBASE_STORAGE_EMULATOR_HOST: `127.0.0.1:${STORAGE_PORT}`,
          },
        }
      );

      child.on('exit', (code) => {
        process.exit(code ?? 1);
      });
      return;
    }

    console.error(
      `[FAIL] Emulators are not reachable (Firestore=${firestoreHost} up=${fsUp}, Storage=${storageHost} up=${stUp}).`
    );
    process.exit(1);
  }

  if (!fs.existsSync(path.join(ROOT, 'firestore.rules')) || !fs.existsSync(path.join(ROOT, 'storage.rules'))) {
    console.error('[FAIL] firestore.rules or storage.rules missing.');
    process.exit(1);
  }

  await runFirestoreRuleTests(firestoreHost);
  await runStorageRuleTests(storageHost);

  const failed = results.filter((r) => !r.passed);
  console.log('\n====================================================================');
  console.log(`Firebase Emulator Rules Suite: ${results.length - failed.length}/${results.length} PASSED`);
  console.log('====================================================================');
  if (failed.length > 0) {
    for (const f of failed) {
      console.error(`FAILED: (${f.service}) ${f.name} -> ${f.detail}`);
    }
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[FAIL] Fatal error in emulator rules test runner:', err);
  process.exit(1);
});
