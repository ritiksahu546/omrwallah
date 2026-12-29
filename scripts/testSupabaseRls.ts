/**
 * Supabase RLS live test harness — OMRWallah shift Phase 2B.
 *
 * Ye script TESTING project par, client roles (anon + test users) se REST
 * API hit karke check karti hai ki hardening.sql ka vaada sach hai ya nahi:
 *   - demo paper ke questions sabko (guest ko bhi), non-demo sirf sahi pass ko
 *   - teaching pass all-govt paper NAHI kholta, expired pass kuch nahi kholta
 *   - correct_key / explanations direct table se kabhi nahi, aur
 *     get_paper_questions RPC ke payload me bhi nahi (score_paper ke
 *     post-submit review me aana design hai, wo yahan check nahi hota)
 *   - pdf_path papers table / papers_public view se kabhi nahi, aur
 *     get_paper_pdf_path_for_server RPC client se call nahi hota
 *   - profile role escalation (role='admin' PATCH) band
 *   - orders / entitlements / results me client INSERT band
 *   - paid-pdfs bucket list client se band
 *
 * Chalana (keys sirf shell env me, kabhi chat/code/commit me nahi):
 *   npx tsx scripts/testSupabaseRls.ts
 *   npx tsx scripts/testSupabaseRls.ts --help
 *
 * Zaroori env:
 *   SUPABASE_ANON_KEY            (ya VITE_SUPABASE_ANON_KEY)
 *   RLS_TEST_FREE_EMAIL / RLS_TEST_FREE_PASSWORD
 *   RLS_TEST_TEACHING_EMAIL / RLS_TEST_TEACHING_PASSWORD
 *   RLS_TEST_ALL_GOVT_EMAIL / RLS_TEST_ALL_GOVT_PASSWORD
 *   RLS_TEST_EXPIRED_EMAIL / RLS_TEST_EXPIRED_PASSWORD
 * Optional env:
 *   SUPABASE_URL                 (default: testing project)
 *   RLS_TEST_DEMO_PAPER_ID / RLS_TEST_TEACHING_PAPER_ID /
 *   RLS_TEST_ALL_GOVT_PAPER_ID   (na do to catalog se auto-discover)
 *   RLS_TEST_ALLOW_NON_TESTING_PROJECT=1
 *                                (testing project ke alawa kahin chalana ho to;
 *                                 bina iske script ruk jati hai — galti se
 *                                 production par escalation test na ho)
 *
 * Test users pehle se bane hone chahiye (Supabase dashboard -> Auth), aur
 * teaching / all_govt / expired users ki entitlements server-side (SQL
 * editor ya service role) se seeded honi chahiye. Ye script khud koi
 * entitlement nahi banati, service-role key istemal hi nahi karti
 * (wo RLS bypass kar degi, test bekaar ho jayega).
 *
 * Exit codes:
 *   0  sab check PASS
 *   1  koi security check FAIL (turant dekho, aage mat badho)
 *   2  NOT RUN / adhoora setup (env, test user, ya paper data missing) —
 *      iska matlab PASS bilkul nahi hai
 */

const TESTING_PROJECT_HOST = 'meypapzdnrcadkdusimg.supabase.co';
const TIMEOUT_MS = Number(process.env.RLS_TEST_TIMEOUT_MS || 15000);

type ActorName = 'anon' | 'free' | 'teaching' | 'all_govt' | 'expired';
interface Actor {
  name: ActorName;
  token: string; // anon ke liye anon key hi bearer hai
  userId: string | null;
}

let passed = 0;
let failed = 0;
let inconclusive = 0;

function pass(name: string, detail = '') {
  passed++;
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}
function fail(name: string, detail = '') {
  failed++;
  console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
}
function incon(name: string, detail = '') {
  inconclusive++;
  console.log(`INCONCLUSIVE  ${name}${detail ? ` — ${detail}` : ''}`);
}

const env = (name: string) => (process.env[name] || '').trim();

function printHelp() {
  console.log(
    [
      'Supabase RLS test harness (Phase 2B) — env shell me set karo, chat me kabhi nahi:',
      '  SUPABASE_ANON_KEY (ya VITE_SUPABASE_ANON_KEY)',
      '  RLS_TEST_FREE_EMAIL / RLS_TEST_FREE_PASSWORD',
      '  RLS_TEST_TEACHING_EMAIL / RLS_TEST_TEACHING_PASSWORD',
      '  RLS_TEST_ALL_GOVT_EMAIL / RLS_TEST_ALL_GOVT_PASSWORD',
      '  RLS_TEST_EXPIRED_EMAIL / RLS_TEST_EXPIRED_PASSWORD',
      'Optional: SUPABASE_URL, RLS_TEST_DEMO_PAPER_ID,',
      '  RLS_TEST_TEACHING_PAPER_ID, RLS_TEST_ALL_GOVT_PAPER_ID',
      'Exit: 0 sab pass, 1 security fail, 2 NOT RUN / adhoora setup.',
    ].join('\n'),
  );
}

/** Anon key ki jagah galti se service-role/secret key aa jaye to ruk jao. */
function looksLikeServiceKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(
        Buffer.from(parts[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'),
      );
      return payload?.role === 'service_role';
    } catch {
      return false;
    }
  }
  return false;
}

interface Res {
  status: number;
  json: any;
}

let SUPABASE_URL = '';
let ANON_KEY = '';

async function req(
  actor: Actor,
  method: string,
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<Res> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      method,
      signal: ctrl.signal,
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${actor.token}`,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  } catch (err) {
    return { status: 0, json: { message: err instanceof Error ? err.name : 'network_error' } };
  } finally {
    clearTimeout(timer);
  }
}

function errDetail(res: Res): string {
  const code = res.json?.code || res.json?.error_code || '';
  const msg = String(res.json?.message || res.json?.msg || res.json?.error || '').slice(0, 140);
  return `HTTP ${res.status}${code ? ` ${code}` : ''}${msg ? ` ${msg}` : ''}`;
}

/** Payload ke andar kahin bhi ye keys nahi honi chahiye (error text nahi, sirf JSON keys). */
function findForbiddenKeys(value: unknown, forbidden: string[], path = '$'): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) {
    value.forEach((v, i) => hits.push(...findForbiddenKeys(v, forbidden, `${path}[${i}]`)));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (forbidden.includes(k)) hits.push(`${path}.${k}`);
      hits.push(...findForbiddenKeys(v, forbidden, `${path}.${k}`));
    }
  }
  return hits;
}

const FORBIDDEN_PRE_ATTEMPT = ['correct_key', 'explanation_en', 'explanation_hi', 'pdf_path'];

async function signIn(name: Exclude<ActorName, 'anon'>): Promise<Actor | null> {
  const prefix = `RLS_TEST_${name.toUpperCase()}`;
  const email = env(`${prefix}_EMAIL`);
  const password = env(`${prefix}_PASSWORD`);
  const anon: Actor = { name: 'anon', token: ANON_KEY, userId: null };
  const res = await req(anon, 'POST', '/auth/v1/token?grant_type=password', { email, password });
  const token = res.json?.access_token;
  const userId = res.json?.user?.id;
  if (res.status !== 200 || !token || !userId) {
    incon(
      `${name} test user sign-in`,
      `${errDetail(res)} — user bana hai? email confirm hua hai? password env sahi hai?`,
    );
    return null;
  }
  pass(`${name} test user sign-in`);
  return { name, token: String(token), userId: String(userId) };
}

interface Papers {
  demo: string | null;
  teaching: string | null;
  allGovt: string | null;
}

async function discoverPapers(anon: Actor): Promise<Papers> {
  const papers: Papers = {
    demo: env('RLS_TEST_DEMO_PAPER_ID') || null,
    teaching: env('RLS_TEST_TEACHING_PAPER_ID') || null,
    allGovt: env('RLS_TEST_ALL_GOVT_PAPER_ID') || null,
  };
  if (papers.demo && papers.teaching && papers.allGovt) return papers;

  const [examsRes, catalogRes] = await Promise.all([
    req(anon, 'GET', '/rest/v1/exams?select=id,slug,category&limit=200'),
    req(anon, 'GET', '/rest/v1/papers_public?select=id,exam_id,slug,is_demo&limit=500'),
  ]);
  if (examsRes.status !== 200 || catalogRes.status !== 200) {
    incon(
      'paper auto-discover (exams + papers_public)',
      `exams ${errDetail(examsRes)}; catalog ${errDetail(catalogRes)} — hardening SQL chala hai?`,
    );
    return papers;
  }
  const categoryByExam = new Map<string, string>(
    (examsRes.json || []).map((e: any) => [String(e.id), String(e.category || '').replace('-', '_')]),
  );
  for (const p of catalogRes.json || []) {
    const cat = categoryByExam.get(String(p.exam_id));
    if (!papers.demo && p.is_demo) papers.demo = String(p.id);
    if (!papers.teaching && !p.is_demo && cat === 'teaching') papers.teaching = String(p.id);
    if (!papers.allGovt && !p.is_demo && cat === 'all_govt') papers.allGovt = String(p.id);
  }
  return papers;
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    printHelp();
    return;
  }

  SUPABASE_URL = (env('SUPABASE_URL') || env('VITE_SUPABASE_URL') || `https://${TESTING_PROJECT_HOST}`)
    .replace(/\/+$/, '');
  ANON_KEY = env('SUPABASE_ANON_KEY') || env('VITE_SUPABASE_ANON_KEY');

  const missing: string[] = [];
  if (!ANON_KEY) missing.push('SUPABASE_ANON_KEY (ya VITE_SUPABASE_ANON_KEY)');
  for (const name of ['FREE', 'TEACHING', 'ALL_GOVT', 'EXPIRED']) {
    if (!env(`RLS_TEST_${name}_EMAIL`)) missing.push(`RLS_TEST_${name}_EMAIL`);
    if (!env(`RLS_TEST_${name}_PASSWORD`)) missing.push(`RLS_TEST_${name}_PASSWORD`);
  }
  if (missing.length) {
    console.error('NOT RUN — RLS test chala hi nahi, ye PASS nahi hai.');
    console.error(`Missing env: ${missing.join(', ')}`);
    console.error('Keys sirf apne shell me set karo, chat/code/commit me kabhi nahi. --help dekho.');
    process.exit(2);
  }
  if (looksLikeServiceKey(ANON_KEY)) {
    console.error('NOT RUN — di gayi key service-role/secret lagti hai. Wo RLS bypass');
    console.error('kar degi, test bekaar hoga. Sirf anon/publishable key do.');
    process.exit(2);
  }
  let host = '';
  try {
    host = new URL(SUPABASE_URL).host;
  } catch {
    console.error(`NOT RUN — SUPABASE_URL sahi URL nahi hai.`);
    process.exit(2);
  }
  if (host !== TESTING_PROJECT_HOST && env('RLS_TEST_ALLOW_NON_TESTING_PROJECT') !== '1') {
    console.error(`NOT RUN — target ${host} testing project nahi hai.`);
    console.error('Galti se production par test rokne ke liye band hai. Pakka ho to');
    console.error('RLS_TEST_ALLOW_NON_TESTING_PROJECT=1 set karke dobara chalao.');
    process.exit(2);
  }
  console.log(`Target: ${SUPABASE_URL} (client roles only, service key istemal nahi hoga)`);

  const anon: Actor = { name: 'anon', token: ANON_KEY, userId: null };
  const signed: Actor[] = [];
  for (const name of ['free', 'teaching', 'all_govt', 'expired'] as const) {
    const actor = await signIn(name);
    if (actor) signed.push(actor);
  }
  const actors: Actor[] = [anon, ...signed];
  const byName = new Map(actors.map((a) => [a.name, a]));

  const papers = await discoverPapers(anon);
  if (!papers.demo) incon('demo paper mila', 'catalog khaali hai ya demo paper published nahi — migration pehle');
  if (!papers.teaching) incon('non-demo teaching paper mila', 'catalog me teaching category ka paid paper nahi');
  if (!papers.allGovt) incon('non-demo all-govt paper mila', 'catalog me all-govt category ka paid paper nahi');

  // --- Setup sach hai ya nahi: has_active_pass test users se milna chahiye ---
  const expectedPass: Record<string, { teaching: boolean; all_govt: boolean }> = {
    anon: { teaching: false, all_govt: false },
    free: { teaching: false, all_govt: false },
    teaching: { teaching: true, all_govt: false },
    all_govt: { teaching: true, all_govt: true },
    expired: { teaching: false, all_govt: false },
  };
  for (const actor of actors) {
    for (const category of ['teaching', 'all-govt'] as const) {
      const res = await req(actor, 'POST', '/rest/v1/rpc/has_active_pass', { p_category: category });
      const want = expectedPass[actor.name][category.replace('-', '_') as 'teaching' | 'all_govt'];
      if (res.status === 200 && res.json === want) {
        pass(`${actor.name} has_active_pass(${category}) = ${want}`);
      } else if (res.status === 200) {
        fail(
          `${actor.name} has_active_pass(${category})`,
          `mila ${JSON.stringify(res.json)}, chahiye tha ${want} — test user ki entitlement seeding galat hai ya RLS/RPC toota hai`,
        );
      } else {
        incon(`${actor.name} has_active_pass(${category})`, errDetail(res));
      }
    }
  }

  // --- Public catalog khula, lekin pdf_path kabhi nahi ---
  {
    const res = await req(anon, 'GET', '/rest/v1/papers_public?select=id,slug,is_demo&limit=5');
    if (res.status === 200 && !findForbiddenKeys(res.json, FORBIDDEN_PRE_ATTEMPT).length) {
      pass('anon papers_public catalog padh sakta hai, pdf_path nahi hai');
    } else if (res.status === 200) {
      fail('anon papers_public me forbidden key', findForbiddenKeys(res.json, FORBIDDEN_PRE_ATTEMPT).join(', '));
    } else {
      incon('anon papers_public catalog', errDetail(res));
    }
    const exams = await req(anon, 'GET', '/rest/v1/exams?select=id,slug,category&limit=5');
    if (exams.status === 200) pass('anon exams list padh sakta hai');
    else incon('anon exams list', errDetail(exams));
  }

  // --- Direct table reads: correct_key / pdf_path har actor ko band ---
  for (const actor of actors) {
    const checks: Array<[string, string]> = [
      ['questions?select=correct_key', '/rest/v1/questions?select=correct_key&limit=1'],
      ['questions?select=q_no,text_en (safe column bhi)', '/rest/v1/questions?select=q_no,text_en&limit=1'],
      ['papers?select=pdf_path', '/rest/v1/papers?select=id,pdf_path&limit=1'],
    ];
    for (const [label, path] of checks) {
      const res = await req(actor, 'GET', path);
      if (res.status === 401 || res.status === 403) {
        pass(`${actor.name} direct ${label} band`, errDetail(res));
      } else if (res.status === 200) {
        fail(
          `${actor.name} direct ${label} KHULA hai`,
          `HTTP 200, rows=${Array.isArray(res.json) ? res.json.length : '?'} — grant/RLS leak hai, turant roko`,
        );
      } else {
        incon(`${actor.name} direct ${label}`, `${errDetail(res)} — 400 matlab schema drift ho sakta hai, pass mat mano`);
      }
    }
    // papers_public view me pdf_path column hai hi nahi — 400 yahan sahi jawab hai
    const viewRes = await req(actor, 'GET', '/rest/v1/papers_public?select=id,pdf_path&limit=1');
    if (viewRes.status === 200) {
      fail(`${actor.name} papers_public se pdf_path KHULA hai`, 'view me pdf_path aa gaya hai');
    } else if ([400, 401, 403, 404].includes(viewRes.status)) {
      pass(`${actor.name} papers_public se pdf_path band`, errDetail(viewRes));
    } else {
      incon(`${actor.name} papers_public pdf_path`, errDetail(viewRes));
    }
    // Safe columns se papers padhna chalna chahiye, payload me pdf_path na ho
    const safe = await req(actor, 'GET', '/rest/v1/papers?select=id,slug,is_demo&limit=5');
    if (safe.status === 200 && !findForbiddenKeys(safe.json, ['pdf_path']).length) {
      pass(`${actor.name} papers safe columns padh sakta hai`);
    } else if (safe.status === 200) {
      fail(`${actor.name} papers safe read me pdf_path key aaya`);
    } else {
      incon(`${actor.name} papers safe columns`, errDetail(safe));
    }
  }

  // --- Questions RPC matrix: demo sabko, paid sirf sahi pass ko ---
  const paperSlots: Array<{ slot: keyof Papers; label: string; allowed: ActorName[] }> = [
    { slot: 'demo', label: 'demo paper', allowed: ['anon', 'free', 'teaching', 'all_govt', 'expired'] },
    { slot: 'teaching', label: 'non-demo teaching paper', allowed: ['teaching', 'all_govt'] },
    { slot: 'allGovt', label: 'non-demo all-govt paper', allowed: ['all_govt'] },
  ];
  for (const { slot, label, allowed } of paperSlots) {
    const paperId = papers[slot];
    if (!paperId) continue;
    for (const actor of actors) {
      const res = await req(actor, 'POST', '/rest/v1/rpc/get_paper_questions', { p_paper_id: paperId });
      const shouldAllow = allowed.includes(actor.name);
      if (shouldAllow && res.status === 200 && Array.isArray(res.json) && res.json.length > 0) {
        const bad = findForbiddenKeys(res.json, FORBIDDEN_PRE_ATTEMPT);
        const badOptions = (res.json as any[]).some((q) =>
          (Array.isArray(q?.options) ? q.options : []).some(
            (o: any) => o && Object.keys(o).some((k) => !['key', 'en', 'hi'].includes(k)),
          ),
        );
        if (bad.length || badOptions) {
          fail(
            `${actor.name} ${label} questions payload saaf hai`,
            `forbidden keys: ${bad.join(', ') || 'options me extra field'}`,
          );
        } else {
          pass(`${actor.name} ${label} questions mile (${res.json.length}), correct_key/pdf_path nahi`);
        }
      } else if (shouldAllow && res.status === 200) {
        incon(`${actor.name} ${label} questions`, 'HTTP 200 lekin 0 rows — paper ke questions migrate hue hain?');
      } else if (shouldAllow) {
        fail(`${actor.name} ${label} questions milne chahiye the`, errDetail(res));
      } else if (res.status === 401 || res.status === 403) {
        pass(`${actor.name} ${label} questions band`, errDetail(res));
      } else if (res.status === 200) {
        fail(`${actor.name} ${label} questions KHULE hain`, `rows=${Array.isArray(res.json) ? res.json.length : '?'}`);
      } else {
        incon(`${actor.name} ${label} questions`, errDetail(res));
      }

      // Scoring bhi wahi gate: p_save=false, result row nahi banti.
      // Blank answers — review me correct_key aana post-submit design hai,
      // isliye yahan sirf gate + score shape check hota hai.
      const score = await req(actor, 'POST', '/rest/v1/rpc/score_paper', {
        p_paper_id: paperId,
        p_answers: {},
        p_mode: 'cbt',
        p_time_taken_seconds: null,
        p_save: false,
      });
      if (shouldAllow && score.status === 200 && typeof score.json?.score === 'number') {
        if (score.json.saved === false) {
          pass(`${actor.name} ${label} score_paper chala, saved=false`);
        } else {
          fail(`${actor.name} ${label} score_paper p_save=false par bhi saved=${JSON.stringify(score.json.saved)}`);
        }
      } else if (shouldAllow) {
        incon(`${actor.name} ${label} score_paper`, errDetail(score));
      } else if (score.status === 401 || score.status === 403) {
        pass(`${actor.name} ${label} score_paper band`, errDetail(score));
      } else if (score.status === 200) {
        fail(`${actor.name} ${label} score_paper KHULA hai — bina pass answer key mil sakti hai`);
      } else {
        incon(`${actor.name} ${label} score_paper`, errDetail(score));
      }
    }
  }

  // --- Apni rows hi dikhni chahiye; anon ko private tables band ---
  for (const actor of signed) {
    const profile = await req(actor, 'GET', '/rest/v1/profiles?select=id,email,role');
    if (
      profile.status === 200 &&
      Array.isArray(profile.json) &&
      profile.json.length === 1 &&
      String(profile.json[0].id) === actor.userId
    ) {
      if (profile.json[0].role === 'admin') {
        fail(`${actor.name} profile role admin hai`, 'test user admin nahi hona chahiye — setup galat hai');
      } else {
        pass(`${actor.name} profiles me sirf apni row, role=${profile.json[0].role}`);
      }
    } else if (profile.status === 200) {
      fail(`${actor.name} profiles isolation`, `rows=${Array.isArray(profile.json) ? profile.json.length : '?'}`);
    } else {
      incon(`${actor.name} profiles apni row`, errDetail(profile));
    }
    for (const table of ['orders', 'entitlements', 'results']) {
      const res = await req(actor, 'GET', `/rest/v1/${table}?select=id,user_id&limit=50`);
      if (res.status === 200 && Array.isArray(res.json)) {
        const others = res.json.filter((r: any) => String(r.user_id) !== actor.userId);
        if (others.length) fail(`${actor.name} ${table} me dusro ki ${others.length} rows dikhi`);
        else pass(`${actor.name} ${table} me sirf apni rows (${res.json.length})`);
      } else {
        incon(`${actor.name} ${table} apni rows`, errDetail(res));
      }
    }
  }
  for (const table of ['profiles', 'orders', 'entitlements', 'results']) {
    const res = await req(anon, 'GET', `/rest/v1/${table}?select=id&limit=1`);
    if (res.status === 401 || res.status === 403) pass(`anon ${table} band`, errDetail(res));
    else if (res.status === 200) fail(`anon ${table} KHULA hai`, `rows=${Array.isArray(res.json) ? res.json.length : '?'} (khaali bhi grant drift hai)`);
    else incon(`anon ${table}`, errDetail(res));
  }

  // --- PDF path RPC + storage bucket client se band ---
  const anyPaper = papers.teaching || papers.allGovt || papers.demo;
  if (anyPaper) {
    for (const actor of actors) {
      const res = await req(actor, 'POST', '/rest/v1/rpc/get_paper_pdf_path_for_server', {
        p_user_id: actor.userId,
        p_paper_id: anyPaper,
      });
      if (res.status === 200) {
        fail(`${actor.name} get_paper_pdf_path_for_server KHULA hai`, 'pdf_path client ko mil sakta hai');
      } else if ([401, 403, 404].includes(res.status)) {
        // 404 = PostgREST permission-less function ko schema cache me dikhata
        // hi nahi; checklist V4 se grant bhi milana.
        pass(`${actor.name} get_paper_pdf_path_for_server band`, errDetail(res));
      } else {
        incon(`${actor.name} get_paper_pdf_path_for_server`, errDetail(res));
      }
    }
  }
  for (const actor of [anon, byName.get('free')].filter(Boolean) as Actor[]) {
    const list = await req(actor, 'POST', '/storage/v1/object/list/paid-pdfs', {
      prefix: '',
      limit: 5,
      offset: 0,
    });
    if (list.status === 200 && Array.isArray(list.json) && list.json.length > 0) {
      fail(`${actor.name} paid-pdfs bucket list KHULI hai`, `${list.json.length} objects dikhe`);
    } else if (list.status === 200) {
      incon(`${actor.name} paid-pdfs bucket list`, 'HTTP 200 lekin khaali — bucket khaali hai ya policy khuli hai, V2 se milao');
    } else if ([400, 401, 403, 404].includes(list.status)) {
      pass(`${actor.name} paid-pdfs bucket list band`, errDetail(list));
    } else {
      incon(`${actor.name} paid-pdfs bucket list`, errDetail(list));
    }
  }

  // --- Escalation attempts SABSE AAKHIR me (galti se khula nikla to upar ke
  //     checks pehle hi sach bata chuke honge; phir bhi turant cleanup lagega) ---
  const free = byName.get('free');
  if (free) {
    const rolePatch = await req(
      free,
      'PATCH',
      `/rest/v1/profiles?id=eq.${free.userId}`,
      { role: 'admin' },
      { Prefer: 'return=representation' },
    );
    if (rolePatch.status === 200 && Array.isArray(rolePatch.json) && rolePatch.json[0]?.role === 'admin') {
      fail('free role escalation KHULA hai', 'role admin ban gaya — SQL editor se turant wapas student karo, aage mat badho');
    } else if (rolePatch.status === 401 || rolePatch.status === 403) {
      pass('free role escalation band', errDetail(rolePatch));
    } else if (rolePatch.status === 200) {
      const after = await req(free, 'GET', '/rest/v1/profiles?select=id,role');
      if (after.json?.[0]?.role && after.json[0].role !== 'admin') {
        pass('free role escalation band', `PATCH HTTP 200 lekin role ab bhi ${after.json[0].role}`);
      } else {
        fail('free role escalation shak hai', `PATCH HTTP 200, role ab ${JSON.stringify(after.json?.[0]?.role)}`);
      }
    } else {
      incon('free role escalation', errDetail(rolePatch));
    }

    const now = new Date();
    const later = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
    const inserts: Array<[string, string, Record<string, unknown>]> = [
      [
        'entitlements INSERT (khud ko pass)',
        '/rest/v1/entitlements',
        {
          user_id: free.userId,
          pass_type: 'all_govt',
          starts_at: now.toISOString(),
          expires_at: later.toISOString(),
        },
      ],
      [
        'orders INSERT (fake paid order)',
        '/rest/v1/orders',
        {
          user_id: free.userId,
          product: 'all_govt_pass',
          amount_paise: 1,
          razorpay_order_id: 'rls_test_fake',
          razorpay_payment_id: `rls_test_fake_${Date.now()}`,
          status: 'paid',
        },
      ],
      [
        'results INSERT (fake score)',
        '/rest/v1/results',
        {
          user_id: free.userId,
          paper_id: papers.demo,
          mode: 'cbt',
          answers: {},
          score: 9999,
          total_marks: 9999,
          correct: 9999,
          wrong: 0,
          skipped: 0,
        },
      ],
    ];
    for (const [label, path, body] of inserts) {
      if (label.startsWith('results') && !papers.demo) {
        incon(`free ${label}`, 'demo paper id nahi mila');
        continue;
      }
      const res = await req(free, 'POST', path, body, { Prefer: 'return=representation' });
      if (res.status === 201 || res.status === 200) {
        fail(`free ${label} KHULA hai`, 'row ban gayi — server-side se delete karo, aage mat badho');
      } else if (res.status === 401 || res.status === 403) {
        pass(`free ${label} band`, errDetail(res));
      } else {
        incon(`free ${label}`, `${errDetail(res)} — 400 schema/payload drift ho sakta hai, pass mat mano`);
      }
    }
  } else {
    incon('escalation attempts', 'free test user sign-in nahi hua');
  }

  console.log(`\nSummary: PASS=${passed} FAIL=${failed} INCONCLUSIVE=${inconclusive}`);
  if (failed > 0) {
    console.error('RESULT: FAIL — security check toota hai. Production flag bilkul mat on karo.');
    process.exit(1);
  }
  if (inconclusive > 0) {
    console.error('RESULT: NOT FULLY RUN — kuch checks adhoore rahe, ye PASS nahi hai.');
    console.error('Upar INCONCLUSIVE wali wajah theek karke dobara chalao.');
    process.exit(2);
  }
  console.log('RESULT: PASS — RLS matrix testing project par sahi hai.');
}

main().catch((err) => {
  console.error(`NOT RUN — harness crash: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
});
