/** Rules-fix jaanch: health, redirect allowlist, PKCE pair, locked PDF URL. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHealthHandler, resetHealthMemoForTests } from '../api/_lib/health';
import { safeInternalPath } from '../src/lib/supabase';

function mockRes() {
  const out: any = { code: 0, body: null, headers: {} as Record<string, string> };
  out.status = (c: number) => { out.code = c; return out; };
  out.setHeader = (k: string, v: string) => { out.headers[k] = v; };
  out.json = (b: unknown) => { out.body = b; return out; };
  return out;
}

async function main() {
  // Health shallow
  resetHealthMemoForTests();
  const ok = createHealthHandler({ pingDb: async () => ({ configured: true, reachable: true, latencyMs: 5 }) });
  let res = mockRes();
  await ok({ method: 'GET', url: '/api/health' }, res);
  assert.equal(res.code, 200); assert.equal(res.body.ok, true);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  console.log('ok - health shallow 200');

  // Health POST 405
  res = mockRes();
  await ok({ method: 'POST', url: '/api/health' }, res);
  assert.equal(res.code, 405);
  console.log('ok - health POST 405');

  // Health deep fail 503, koi secret/error leak nahi
  resetHealthMemoForTests();
  const bad = createHealthHandler({ pingDb: async () => { throw new Error('secret-key-xyz leak'); } });
  res = mockRes();
  await bad({ method: 'GET', url: '/api/health?deep=1' }, res);
  assert.equal(res.code, 503); assert.equal(res.body.ok, false);
  assert.ok(!JSON.stringify(res.body).includes('secret'), 'error leak nahi');
  console.log('ok - health deep fail 503 bina leak');

  // Redirect allowlist
  assert.equal(safeInternalPath('/pyq/ctet/paper/practice'), '/pyq/ctet/paper/practice');
  assert.equal(safeInternalPath('//evil.com'), null);
  assert.equal(safeInternalPath('/\\evil.com'), null);
  assert.equal(safeInternalPath('https://evil.com'), null);
  assert.equal(safeInternalPath('javascript:alert(1)'), null);
  assert.equal(safeInternalPath(''), null);
  assert.equal(safeInternalPath(null), null);
  console.log('ok - safeInternalPath allowlist');

  // PKCE code maujood hai (browser crypto verify script me nahi chalta)
  const supa = fs.readFileSync(new URL('../src/lib/supabase.ts', import.meta.url), 'utf8');
  assert.ok(supa.includes('code_challenge_method'), 'PKCE challenge');
  assert.ok(supa.includes("grant_type=pkce"), 'PKCE exchange');
  assert.ok(supa.includes('omr_pkce_verifier'), 'PKCE verifier storage');
  console.log('ok - PKCE authorize + exchange code');

  // Locked paper PDF URL strip
  const catalog = fs.readFileSync(new URL('../api/public/catalog.ts', import.meta.url), 'utf8');
  assert.ok(catalog.includes('pdfUrl: doc.isFreeDemo ? source.pdfUrl : undefined'), 'locked pdfUrl strip');
  assert.ok(catalog.includes('__health'), 'health dispatch');
  const vercel = fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8');
  assert.ok(vercel.includes('"/api/health"'), 'health rewrite');
  console.log('ok - locked PDF URL strip + health rewrite');

  console.log('verifyRulesFix: sab pass');
}

main().catch((e) => { console.error(e); process.exit(1); });
