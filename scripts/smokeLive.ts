// Live smoke test — push/deploy ke baad chalao: npm run smoke
// Preview par: npm run smoke -- --base=https://preview-url
// Deep DB check: npm run smoke -- --deep
const args = process.argv.slice(2);
const baseArg = args.find((a) => a.startsWith('--base='));
const base = (baseArg ? baseArg.slice(7) : process.env.BASE_URL || 'https://omrwallah.in').replace(/\/+$/, '');
const deep = args.includes('--deep');

let pass = 0;
let fail = 0;
function check(label: string, ok: boolean, detail = '') {
  if (ok) { pass++; console.log(`PASS ${label}`); }
  else { fail++; console.log(`FAIL ${label}${detail ? ` — ${detail}` : ''}`); }
}

async function get(path: string, init: RequestInit = {}): Promise<{ status: number; text: string; headers: Headers }> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${base}${path}`, { ...init, signal: AbortSignal.timeout(15_000), redirect: 'manual' });
      const text = await res.text();
      if (res.status >= 500 && attempt === 0) { await new Promise((r) => setTimeout(r, 5000)); continue; }
      return { status: res.status, text, headers: res.headers };
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 5000));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('fetch failed');
}

async function main() {
  console.log(`Smoke: ${base}${deep ? ' (deep)' : ''}`);
  const pages = ['/', '/pyq', '/cbt', '/omr-sheet-pdf', '/creator', '/practice', '/test-pass', '/exam-planner', '/blog', '/templates', '/mock-tests', '/kids-games'];
  for (const p of pages) {
    try {
      const r = await get(p);
      check(`page ${p}`, r.status === 200 && r.text.includes('OMRWallah'), `status ${r.status}`);
    } catch (e) { check(`page ${p}`, false, String(e)); }
  }
  for (const p of ['/sitemap.xml', '/robots.txt', '/images/omrwallah-logo.png']) {
    try { const r = await get(p); check(`file ${p}`, r.status === 200, `status ${r.status}`); }
    catch (e) { check(`file ${p}`, false, String(e)); }
  }
  try {
    const r = await get('/api/health');
    const j = JSON.parse(r.text);
    check('api health', r.status === 200 && j.ok === true, `status ${r.status}`);
  } catch (e) { check('api health', false, String(e)); }
  if (deep) {
    try {
      const r = await get('/api/health?deep=1');
      const j = JSON.parse(r.text);
      check('api health deep (DB)', r.status === 200 && j.ok === true && j.db?.reachable === true, `status ${r.status}`);
    } catch (e) { check('api health deep (DB)', false, String(e)); }
  }
  try {
    const r = await get('/api/public/catalog?resource=version');
    const j = JSON.parse(r.text);
    check('catalog version', r.status === 200 && typeof j.catalogVersion === 'number', `status ${r.status}`);
  } catch (e) { check('catalog version', false, String(e)); }
  try {
    const r = await get('/api/public/catalog?resource=catalog&limit=5');
    const j = JSON.parse(r.text);
    const total = j.pagination?.totalPyq ?? j.totalPyq ?? (Array.isArray(j.pyqPapers) ? j.pyqPapers.length : 0);
    check('catalog papers', r.status === 200 && j.ok !== false && total > 0, `status ${r.status} total ${total}`);
  } catch (e) { check('catalog papers', false, String(e)); }
  try { const r = await get('/scan'); check('negative /scan 410', r.status === 410, `status ${r.status}`); }
  catch (e) { check('negative /scan 410', false, String(e)); }
  try { const r = await get('/smoke-no-such-page-xyz'); check('negative random 404', r.status === 404, `status ${r.status}`); }
  catch (e) { check('negative random 404', false, String(e)); }
  try { const r = await get('/api/health', { method: 'POST' }); check('negative POST health 405', r.status === 405, `status ${r.status}`); }
  catch (e) { check('negative POST health 405', false, String(e)); }

  console.log(`\nSmoke summary: ${pass} pass, ${fail} fail`);
  if (fail > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
