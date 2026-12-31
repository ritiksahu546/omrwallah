/**
 * Sentry khaali-rejection noise jaanch:
 * 31 Dec 19:17 homepage wala "Non-Error promise rejection undefined"
 * filter ho, lekin message wala asal error kabhi filter na ho.
 */
import assert from 'node:assert/strict';
import { isEmptyRejectionEvent, isEmptyRejectionValue } from '../src/lib/sentry';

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

console.log('verifySentryNoise: sab pass');
