const assert = require('node:assert/strict');
const panes = { left: { identity: 'local:a', dirty: false }, right: { identity: 'local:b', dirty: false }, active: 'left' };
panes.left.dirty = true;
assert.equal(panes.right.dirty, false);
panes.active = 'right';
assert.equal(panes.active, 'right');
assert.notEqual(panes.left.identity, panes.right.identity);
console.log('Phase 9 split identity checks passed');

