/**
 * Supabase shift static checks â€” bina network/secret ke chalta hai.
 *   npx tsx scripts/verifySupabaseShift.ts
 *   npx tsx scripts/verifySupabaseShift.ts --strict-wiring
 *
 * Phase 1 ke checks ke upar Phase 2B me ye badha hai:
 * - hardening.sql ke gehre static invariants (grants, RPC gate, bucket)
 * - scripts/testSupabaseRls.ts + supabase/PHASE2-CHECKLIST.md maujood hain
 * - nayi wiring files/flags cover: AuthContext, api/public/catalog,
 *   api/payments/verify + webhook (dual-write), client questions RPC.
 *   Wiring abhi na bani ho to PENDING print hota hai (FAIL nahi), taaki
 *   dusre agent ka adhoora kaam is check ko laal na kare; lekin wiring
 *   aate hi uske invariants (flag gate, Firebase/snapshot fallback,
 *   service key sirf server helper me) hard check ban jate hain.
 *   Phase 2 poora hone par --strict-wiring chalao: PENDING = FAIL.
 *
 * Ye script src/ aur api/ sirf PADHTI hai, badalti kuch nahi.
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

const STRICT_WIRING = process.argv.includes('--strict-wiring');

let failed = 0;
let pending = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
function pend(name: string) {
  if (STRICT_WIRING) {
    check(`${name} (--strict-wiring)`, false);
  } else {
    pending++;
    console.log(`PENDING  ${name}`);
  }
}
const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(p);
  }
  return out;
}
const norm = (p: string) => p.split('\\').join('/');

const client = read('src/lib/supabase.ts');
const server = read('api/_lib/supabaseServer.ts');
const sql = read('supabase/hardening.sql');
const migrate = read('scripts/migrateFirestoreToSupabase.ts');
const rlsTest = read('scripts/testSupabaseRls.ts');
const checklist = read('supabase/PHASE2-CHECKLIST.md');
const envExample = read('.env.example');

// --- Phase 1 (jaisa tha) ---
check('client exists', client.length > 0);
check('client default firebase (flag off = no supabase)', client.includes("env.VITE_BACKEND === 'supabase'"));
check('client me service-role nahi', !client.includes('SERVICE_ROLE'));
check('client score RPC score_paper', client.includes('/rpc/score_paper'));
check('server fail-closed bina key', server.includes('supabase_not_configured'));
check('server entitlement idempotent (payment id)', server.includes('on_conflict=razorpay_payment_id'));
check('hardening SQL exists', sql.length > 0);
check('SQL correct_key grant band', /revoke/i.test(sql) && sql.includes('correct_key'));
check('SQL score_paper RPC', sql.includes('score_paper'));
check('SQL get_paper_questions RPC', sql.includes('get_paper_questions'));
check('migration dry-run default', migrate.includes("process.argv.includes('--apply')"));
check('migration bonus ALL + accepted_keys', migrate.includes('accepted_keys') && migrate.includes("correctKey: 'ALL'"));
check('env example me VITE_BACKEND default firebase', envExample.includes('VITE_BACKEND="firebase"'));
check('env example me service key VITE_ nahi', !envExample.includes('VITE_SUPABASE_SERVICE'));

// --- Flags / env gehrai ---
check('client flag ke saath anon key bhi zaroori', /VITE_BACKEND === 'supabase' && SUPABASE_ANON_KEY/.test(client));
check('env example me anon key khaali (secret commit nahi)', envExample.includes('VITE_SUPABASE_ANON_KEY=""'));
check('env example me service key khaali', envExample.includes('SUPABASE_SERVICE_ROLE_KEY=""'));
check('server key sirf env se', server.includes('process.env.SUPABASE_SERVICE_ROLE_KEY'));
check('server pdf path RPC server helper me hai', server.includes('get_paper_pdf_path_for_server'));

// --- Hardening SQL static invariants (Phase 2B review) ---
const viewSection = sql.slice(sql.indexOf('create view public.papers_public'), sql.indexOf('comment on view'));
const questionsRpcStart = sql.indexOf('create or replace function public.get_paper_questions');
const questionsRpcSection = sql.slice(
  questionsRpcStart,
  sql.indexOf('end $$;', questionsRpcStart),
);
check('SQL papers_public security_invoker + barrier', viewSection.includes('security_invoker = true') && viewSection.includes('security_barrier = true'));
check('SQL papers_public view me pdf_path nahi', viewSection.length > 0 && !viewSection.includes('pdf_path'));
check('SQL get_paper_questions me correct_key/explanation return nahi',
  questionsRpcSection.length > 0 && !questionsRpcSection.includes('correct_key') && !questionsRpcSection.includes('explanation'));
check('SQL questions par client grant nahi',
  !/grant[^;]*on (table )?public\.questions[^;]*to (anon|authenticated)/i.test(sql));
check('SQL papers column grant me pdf_path nahi',
  !/grant select \([^)]*pdf_path[^)]*\) on table public\.papers/i.test(sql));
check('SQL pdf path RPC sirf service_role ko',
  /grant execute on function public\.get_paper_pdf_path_for_server\(uuid, uuid\)\s*\n?\s*to service_role;/.test(sql) &&
  !/grant execute on function public\.get_paper_pdf_path_for_server[^;]*to (anon|authenticated)/i.test(sql));
check('SQL has_active_pass starts_at + expires_at + refund (paid) check',
  sql.includes('e.starts_at <= now()') && sql.includes('e.expires_at > now()') && sql.includes("o.status = 'paid'"));
check('SQL all_govt/teaching category normalise', sql.includes("replace(lower(e.pass_type), '-', '_')"));
check('SQL score bonus ALL', sql.includes("upper(q.correct_key) = 'ALL'"));
check('SQL profile role guard trigger', sql.includes('protect_profile_fields') && sql.includes('omr_protect_profile_fields'));
check('SQL signup trigger role student', sql.includes('handle_new_user') && sql.includes("'student'"));
check('SQL paid-pdfs bucket private', /insert into storage\.buckets[\s\S]*?'paid-pdfs', 'paid-pdfs', false/.test(sql));
check('SQL saare definer function search_path band',
  (sql.match(/security definer/g) || []).length > 0 &&
  (sql.match(/set search_path = ''/g) || []).length >= (sql.match(/security definer/g) || []).length);
check('SQL exactly 8 RLS policy (section 10)', (sql.match(/create policy /g) || []).length === 8);
check('SQL preflight P1-P6 + verification V1-V5 header/footer me',
  ['P1', 'P6', 'V1', 'V5'].every((k) => sql.includes(k)));
check('SQL ek transaction (begin/commit)', /^begin;/m.test(sql) && /^commit;/m.test(sql));

// --- Phase 2B harness + checklist ---
check('RLS test harness exists', rlsTest.length > 0);
check('RLS harness keys na ho to NOT RUN exit 2 (exit 0 nahi)',
  rlsTest.includes('NOT RUN') && rlsTest.includes('process.exit(2)'));
check('RLS harness service key istemal nahi karta',
  !rlsTest.includes('process.env.SUPABASE_SERVICE_ROLE_KEY') && rlsTest.includes('looksLikeServiceKey'));
check('RLS harness chaaro test users cover karta hai',
  ['free', 'teaching', 'all_govt', 'expired'].every((n) => rlsTest.includes(`'${n}'`)));
check('RLS harness pdf_path + correct_key + role escalation check karta hai',
  rlsTest.includes('pdf_path') && rlsTest.includes('correct_key') && rlsTest.includes("role: 'admin'"));
check('RLS harness production guard (testing project)',
  rlsTest.includes('RLS_TEST_ALLOW_NON_TESTING_PROJECT'));
check('PHASE2 checklist exists', checklist.length > 0);
check('checklist me P1-P6, V1-V5 aur Ritik ke dashboard steps',
  ['P1', 'P6', 'V1', 'V5', 'SQL editor', 'Vercel'].every((k) => checklist.includes(k)));
check('checklist me keys chat me kabhi nahi wala rule', /chat me kabhi nahi/.test(checklist));

// --- Poore src/ + api/ scan (sirf padhna) ---
const srcFiles = walk('src');
const apiFiles = walk('api');
const srcText = new Map(srcFiles.map((f) => [norm(f), read(f)]));
const apiText = new Map(apiFiles.map((f) => [norm(f), read(f)]));

const srcServiceLeaks = [...srcText].filter(([, t]) => t.includes('SERVICE_ROLE')).map(([f]) => f);
check(`src/ me kahin SERVICE_ROLE nahi${srcServiceLeaks.length ? ` (${srcServiceLeaks.join(', ')})` : ''}`,
  srcServiceLeaks.length === 0);

const srcPdfRpc = [...srcText].filter(([, t]) => t.includes('get_paper_pdf_path_for_server')).map(([f]) => f);
check(`src/ se pdf_path RPC call nahi${srcPdfRpc.length ? ` (${srcPdfRpc.join(', ')})` : ''}`, srcPdfRpc.length === 0);

const srcDirectQuestions = [...srcText]
  .filter(([, t]) => /rest\/v1\/questions|from\(['"]questions['"]\)|select=[^'"`]*correct_key/.test(t))
  .map(([f]) => f);
check(`src/ direct questions table / correct_key select nahi${srcDirectQuestions.length ? ` (${srcDirectQuestions.join(', ')})` : ''}`,
  srcDirectQuestions.length === 0);

// Comment me flag ka naam chalega; asal env read sirf supabase.ts me ho,
// warna do jagah flag logic alag-alag ho sakti hai.
const flagReaders = [...srcText]
  .filter(([, t]) => /\.VITE_BACKEND\b|\[['"]VITE_BACKEND['"]\]/.test(t))
  .map(([f]) => f);
check(`VITE_BACKEND sirf src/lib/supabase.ts padhta hai (${flagReaders.join(', ') || 'koi nahi'})`,
  flagReaders.length === 1 && flagReaders[0] === 'src/lib/supabase.ts');

const apiServiceReaders = [...apiText]
  .filter(([, t]) => t.includes('process.env.SUPABASE_SERVICE_ROLE_KEY'))
  .map(([f]) => f);
check(`api/ me service key sirf _lib/supabaseServer.ts padhta hai (${apiServiceReaders.join(', ') || 'koi nahi'})`,
  apiServiceReaders.length === 1 && apiServiceReaders[0] === 'api/_lib/supabaseServer.ts');

const apiFlagReaders = [...apiText]
  .filter(([, t]) => /process\.env\.(VITE_BACKEND|BACKEND)\b/.test(t))
  .map(([f]) => f);
check(`api/ backend flag sirf _lib/supabaseServer.ts padhta hai (${apiFlagReaders.join(', ') || 'koi nahi'})`,
  apiFlagReaders.every((f) => f === 'api/_lib/supabaseServer.ts'));

// --- Nayi wiring: aayi hai to invariants, nahi to PENDING ---
if (client.includes('supabaseGetPaperQuestions') && client.includes('get_paper_questions')) {
  check('client questions RPC wrapper flag-gated hai', client.includes('isSupabaseActive'));
} else {
  pend('client get_paper_questions wrapper (src/lib/supabase.ts)');
}

const authContext = read('src/context/AuthContext.tsx');
if (/supabase/i.test(authContext)) {
  check('AuthContext Supabase wiring flag-gated (isSupabaseActive/backendMode)',
    authContext.includes('isSupabaseActive') || authContext.includes('backendMode'));
  check('AuthContext Firebase fallback bacha hai', /firebase/i.test(authContext));
  check('AuthContext me service key nahi', !authContext.includes('SERVICE_ROLE'));
} else {
  pend('AuthContext Supabase-first wiring (src/context/AuthContext.tsx)');
}

const catalog = read('api/public/catalog.ts');
if (/supabase/i.test(catalog)) {
  check('catalog Supabase path fail-closed helper se', /supabaseServer|isSupabaseServerConfigured|getSupabaseServerConfig|isSupabaseBackendEnabled/.test(catalog));
  check('catalog snapshot fallback bacha hai', /snapshot/i.test(catalog));
  check('catalog pdf_path select nahi karta', !/select=[^'"`]*pdf_path/.test(catalog));
} else {
  pend('catalog Supabase read path (api/public/catalog.ts)');
}

for (const [label, path] of [
  ['payments verify dual-write', 'api/payments/verify.ts'],
  ['payments webhook dual-write', 'api/payments/webhook.ts'],
] as const) {
  const text = read(path);
  if (text.includes('grantTestPassEntitlement') || text.includes('dualWriteTestPassEntitlement')) {
    check(`${label}: entitlement dual-write call hai`, true);
    check(`${label}: Firebase flow bacha hai`, /firebase/i.test(text));
    check(`${label}: service key direct nahi padhta`, !text.includes('process.env.SUPABASE_SERVICE_ROLE_KEY'));
  } else {
    pend(`${label} (${path})`);
  }
}

// --- Workspace UI wiring: PYQ/CBT start+scoring Supabase session se,
// questions get_paper_questions RPC se, paper detail Supabase rows se ---
for (const [label, path] of [
  ['PYQ workspace', 'src/pages/pyq/PYQPracticeWorkspace.tsx'],
  ['CBT workspace', 'src/pages/cbt/CBTExamWorkspace.tsx'],
] as const) {
  const text = read(path);
  check(`${label} useOptionalAuth + isSupabaseServerScoredPaper wiring`,
    text.includes('useOptionalAuth') && text.includes('isSupabaseServerScoredPaper'));
  check(`${label} auth.currentUser sirf flag-off fallback (1 jagah)`,
    (text.match(/auth\.currentUser/g) || []).length <= 2);
}
const cmsService = read('src/services/cmsFirestoreService.ts');
check('paper hydration supabaseGetPaperQuestions RPC se, flag-gated',
  cmsService.includes('supabaseGetPaperQuestions') && cmsService.includes('isSupabaseActive'));
check('catalog resource=paper Supabase detail path (loadSupabasePaperDetail)',
  catalog.includes('loadSupabasePaperDetail'));

if (failed) {
  console.error(`${failed} check FAIL${pending ? `, ${pending} wiring PENDING` : ''}`);
  process.exit(1);
}
console.log(`Sab hard check PASS${pending ? ` (${pending} wiring abhi PENDING â€” Phase 2 poora hone par --strict-wiring chalao)` : ''}`);
