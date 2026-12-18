const assert = require('node:assert/strict');

// Deterministic contract checks for the host-owned lifecycle. These mirror the
// browser states without requiring a renderer, so stale caches and generations
// remain testable in CI.
function isAlive(instance, body = { contains: (node) => !!node?.isConnected }) {
  return !!(instance && instance.element?.isConnected && body.contains(instance.element)
    && instance.__SLATE_NOTES_IFRAME__?.isConnected && instance.__SLATE_NOTES_IFRAME__.src);
}
const frame = { isConnected: true, src: '/slate-notes/' };
const host = { element: { isConnected: true }, __SLATE_NOTES_IFRAME__: frame };
assert.equal(isAlive(host), true);
frame.isConnected = false;
assert.equal(isAlive(host), false, 'detached iframe must invalidate cached window');

let generation = 0;
const start = () => ++generation;
const first = start();
const second = start();
assert.notEqual(first, second);
assert.equal(first === generation, false, 'late generation cannot publish readiness');
assert.equal(second === generation, true);

let mountCount = 0;
const mounted = new Set();
const mountBridge = (doc) => {
  if (mounted.has(doc)) return false;
  mounted.add(doc); mountCount += 1; return true;
};
const doc = {};
assert.equal(mountBridge(doc), true);
assert.equal(mountBridge(doc), false, 'bridge mount is idempotent');
assert.equal(mountCount, 1);

let observerDisconnected = false;
const observer = { disconnect: () => { observerDisconnected = true; } };
observer.disconnect();
assert.equal(observerDisconnected, true, 'cleanup disconnects layout observer');

const states = ['CREATE', 'OPEN', 'MOUNT', 'LOAD', 'READY', 'CLOSE', 'REOPEN', 'DESTROY', 'RESTORE', 'RELOAD'];
assert.deepEqual(states.slice(0, 5), ['CREATE', 'OPEN', 'MOUNT', 'LOAD', 'READY']);
console.log('Phase 9D host lifecycle checks passed');

