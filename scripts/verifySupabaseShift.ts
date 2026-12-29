/**
 * Supabase shift Phase-1 static checks — bina network/secret ke chalta hai.
 * npx tsx scripts/verifySupabaseShift.ts
 */
import { readFileSync, existsSync } from 'fs';

let failed = 0;
function check(name: string, ok: boolean) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
const read = (p: string) => (existsSync(p) ? readFileSync(p, 'utf8') : '');

const client = read('src/lib/supabase.ts');
const server = read('api/_lib/supabaseServer.ts');
const sql = read('supabase/hardening.sql');
const migrate = read('scripts/migrateFirestoreToSupabase.ts');
const envExample = read('.env.example');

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
check('migration bonus ALL', migrate.includes("return 'ALL'"));
check('env example me VITE_BACKEND default firebase', envExample.includes('VITE_BACKEND="firebase"'));
check('env example me service key VITE_ nahi', !envExample.includes('VITE_SUPABASE_SERVICE'));

if (failed) {
  console.error(`${failed} check FAIL`);
  process.exit(1);
}
console.log('Sab check PASS');
