const assert = require('node:assert/strict');
const { normalizeResult, searchLocalNotes, searchProviders } = require('./_require-server.cjs')('slate-notes-search-coordinator');
const notes = [
  { id: 'a', title: 'Chapter One', content: '<p>Resonance signal</p>', tags: ['#story'], workspace: 'Story', type: 'chapter', updatedAt: '2026-09-18T10:00:00Z' },
  { id: 'b', title: 'Vance', content: '<p>Character notes</p>', tags: ['#character'], workspace: 'Story', type: 'character', updatedAt: '2026-09-17T10:00:00Z' },
];
assert.equal(normalizeResult({ source: 'slate-notes', sourceId: 'a', title: 'Chapter One' }).resultId, 'slate-notes:a');
assert.equal(searchLocalNotes(notes, 'resonance')[0].sourceId, 'a');
assert.equal(searchLocalNotes(notes, 'story', { source: 'slate-notes' })[0].sourceId, 'a');
assert.equal(searchLocalNotes(notes, '', { type: 'character' })[0].sourceId, 'b');
searchProviders('q', [{ name: 'ready', search: async () => [normalizeResult({ source: 'x', sourceId: '1' })] }, { name: 'offline', search: async () => { throw new Error('offline'); } }]).then((statuses) => {
  assert.equal(statuses.find((item) => item.provider === 'ready').status, 'READY');
  assert.equal(statuses.find((item) => item.provider === 'offline').status, 'UNAVAILABLE');
  console.log('Phase 9 search coordinator checks passed');
}).catch((error) => { console.error(error); process.exitCode = 1; });

