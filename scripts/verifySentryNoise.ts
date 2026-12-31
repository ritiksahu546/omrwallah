/**
 * Sentry khaali-rejection noise jaanch:
 * 31 Dec 19:17 homepage wala "Non-Error promise rejection undefined"
 * aur 31 Dec 20:42 /neet-omr-sheet wala SW registration fetch-fail
 * filter ho, lekin message wala asal error kabhi filter na ho.
 * Saath me: auto registerSW band rahe, manual registration catch ke saath ho.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isEmptyRejectionEvent,
  isEmptyRejectionValue,
  isServiceWorkerNoiseEvent,
} from '../src/lib/sentry';
import { isServiceWorkerRegistrationError } from '../src/lib/serviceWorker';

// 1) Khaali value pehchano
for (const v of [undefined, null, '']) {
  assert.equal(isEmptyRejectionValue(v), true, `khaali value: ${String(v)}`);
}
for (const v of [new Error('boom'), 'boom', 0, false, {}]) {
  assert.equal(isEmptyRejectionValue(v), false, `asal value khaali nahi: ${String(v)}`);
}
console.log('ok - khaali value pehchani, asal value nahi');

// 2) Sentry event ke roop me aaya khaali rejection filter ho
const noiseEvents = [
  {
    exception: {
      values: [
        {
          type: 'UnhandledRejection',
          value: 'Non-Error promise rejection captured with value: undefined',
        },
      ],
    },
  },
  { exception: { values: [{ type: 'UnhandledRejection', value: '' }] } },
  { message: 'Non-Error promise rejection captured with value: null' },
];
for (const event of noiseEvents) {
  assert.equal(isEmptyRejectionEvent(event), true, 'khaali rejection event filter');
}
console.log('ok - khaali rejection event filter hua');

// 3) Asal error kabhi filter na ho
const realEvents = [
  { exception: { values: [{ type: 'TypeError', value: 'x is not a function' }] } },
  { exception: { values: [{ type: 'UnhandledRejection', value: 'Network request failed' }] } },
  { message: 'Cannot read properties of undefined (reading map)' },
  {},
];
for (const event of realEvents) {
  assert.equal(isEmptyRejectionEvent(event), false, 'asal error filter nahi hua');
}
console.log('ok - asal error filter nahi hua');

// 4) SW registration fetch-fail noise pehchano, asal error nahi
const swNoise =
  "Failed to register a ServiceWorker for scope ('https://omrwallah.in/') " +
  "with script ('https://omrwallah.in/sw.js'): An unknown error occurred " +
  'when fetching the script.';
assert.equal(isServiceWorkerRegistrationError(new Error(swNoise)), true, 'SW error pehchana');
assert.equal(isServiceWorkerRegistrationError(swNoise), true, 'SW message pehchana');
assert.equal(
  isServiceWorkerNoiseEvent({
    exception: { values: [{ type: 'TypeError', value: swNoise }] },
  }),
  true,
  'SW Sentry event filter'
);
for (const v of [new Error('boom'), 'Failed to fetch', '', undefined, null]) {
  assert.equal(isServiceWorkerRegistrationError(v), false, `asal value SW noise nahi: ${String(v)}`);
}
assert.equal(
  isServiceWorkerNoiseEvent({
    exception: { values: [{ type: 'TypeError', value: 'x is not a function' }] },
  }),
  false,
  'asal error SW filter nahi hua'
);
console.log('ok - SW registration noise filter hua, asal error nahi');

// 5) Auto registerSW band, manual registration catch ke saath
const viteConfig = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8');
assert.match(viteConfig, /injectRegister:\s*false/, 'auto registerSW band hai');
const swSource = readFileSync(new URL('../src/lib/serviceWorker.ts', import.meta.url), 'utf8');
assert.match(swSource, /serviceWorker\.register\('\/sw\.js'/, 'manual registration hai');
assert.match(swSource, /\.catch\(/, 'registration par catch hai');
const mainSource = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
assert.match(mainSource, /registerServiceWorker\(\)/, 'main se registration chalta hai');
console.log('ok - manual SW registration catch ke saath hai');

console.log('verifySentryNoise: sab pass');
