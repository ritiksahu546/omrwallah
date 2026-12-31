/**
 * Chunk-load recovery jaanch:
 * deploy ke baad purana chunk 404 ho to ek auto-reload, loop kabhi nahi,
 * 10 minute baad phir ek mauka, asal error par reload nahi.
 */
import assert from 'node:assert/strict';
import {
  CHUNK_RELOAD_GUARD_KEY,
  CHUNK_RELOAD_GUARD_WINDOW_MS,
  isChunkLoadError,
  recoverFromChunkLoadError,
  shouldAutoReloadForChunk,
  installChunkLoadRecovery,
  isChunkReloadStarted,
  __resetChunkReloadStartedForTest,
} from '../src/lib/chunkLoadRecovery';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

// 1) Browser variants pehchano
const chunkErrors: unknown[] = [
  new Error('Failed to fetch dynamically imported module: https://omrwallah.in/assets/HomeBelowFoldDetails-abc123.js'),
  new Error('Importing a module script failed.'),
  new Error('Loading chunk 42 failed.'),
  Object.assign(new Error('Loading chunk home failed'), { name: 'ChunkLoadError' }),
  'Failed to fetch dynamically imported module',
];
for (const err of chunkErrors) {
  assert.equal(isChunkLoadError(err), true, `chunk error pehchana: ${String(err).slice(0, 60)}`);
}
console.log('ok - chunk error variants pehchane');

// 2) Asal error chunk nahi hai
for (const err of [new Error('Cannot read properties of undefined'), new TypeError('x is not a function'), null, undefined, 'random']) {
  assert.equal(isChunkLoadError(err), false, `asal error chunk nahi: ${String(err).slice(0, 40)}`);
}
console.log('ok - asal error chunk nahi maana');

// 3) Pehli baar reload, guard reload se pehle set, dusri baar block
{
  const storage = fakeStorage();
  const now = 1_800_000_000_000;
  let reloads = 0;
  let guardAtReload: string | null = null;
  const reload = () => {
    reloads += 1;
    guardAtReload = storage.getItem(CHUNK_RELOAD_GUARD_KEY);
  };
  const err = new Error('Failed to fetch dynamically imported module: /assets/x.js');
  assert.equal(recoverFromChunkLoadError(err, { storage, nowMs: now, reload }), true);
  assert.equal(reloads, 1);
  assert.equal(guardAtReload, String(now), 'guard reload se pehle set hua');

  // Turant dusra fail: loop nahi, error boundary dikhegi
  assert.equal(
    recoverFromChunkLoadError(err, { storage, nowMs: now + 1000, reload }),
    false,
    'dusri baar guard ne roka'
  );
  assert.equal(reloads, 1, 'reload loop nahi bana');
  console.log('ok - ek auto-reload, dusri baar guard block, loop nahi');
}

// 4) 10 minute baad naya deploy: phir ek reload mile
{
  const storage = fakeStorage();
  const now = 1_800_000_000_000;
  storage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
  assert.equal(shouldAutoReloadForChunk(storage, now + CHUNK_RELOAD_GUARD_WINDOW_MS - 1), false);
  assert.equal(shouldAutoReloadForChunk(storage, now + CHUNK_RELOAD_GUARD_WINDOW_MS), true);
  let reloads = 0;
  assert.equal(
    recoverFromChunkLoadError(new Error('Importing a module script failed.'), {
      storage,
      nowMs: now + CHUNK_RELOAD_GUARD_WINDOW_MS,
      reload: () => {
        reloads += 1;
      },
    }),
    true
  );
  assert.equal(reloads, 1);
  console.log('ok - 10 minute baad phir ek reload mauka');
}

// 5) Asal error par reload kabhi nahi, storage na mile to bhi loop-risk nahi
{
  const storage = fakeStorage();
  let reloads = 0;
  const reload = () => {
    reloads += 1;
  };
  assert.equal(recoverFromChunkLoadError(new Error('boom'), { storage, reload }), false);
  assert.equal(
    recoverFromChunkLoadError(new Error('Failed to fetch dynamically imported module'), {
      storage: null,
      reload,
    }),
    false,
    'storage na mile to reload nahi (loop risk)'
  );
  assert.equal(reloads, 0);
  console.log('ok - asal error / bina storage reload nahi');
}

// 6) Preload handler preventDefault nahi karta (OMRWALLAH-3 regression)
{
  __resetChunkReloadStartedForTest();
  let handler: ((e:any)=>void)|null=null;
  let prevented=false;
  (globalThis as any).window={ addEventListener:(n:string,f:any)=>{ if(n==='vite:preloadError') handler=f; }, sessionStorage: fakeStorage(), location:{ reload:()=>{} } };
  installChunkLoadRecovery();
  assert.ok(handler,'preload handler laga');
  handler!({ preventDefault:()=>{ prevented=true; } });
  assert.equal(prevented,false,'preventDefault nahi hua, import undefined nahi hoga');
  assert.equal(isChunkReloadStarted(),true,'reload flag set hua');
  console.log('ok - preload handler preventDefault nahi karta');
}
console.log('verifyChunkLoadRecovery: sab pass');
