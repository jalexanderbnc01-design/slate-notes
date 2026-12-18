const assert = require('node:assert/strict');
const { SlateNotesKnowledgeGraph, normalizeEdge } = require('./_require-server.cjs')('slate-notes-knowledge-graph');

const notes = [
  { id: 'note-a', type: 'scene', workspace: 'Story', contextLinks: [{ linkId: 'link-a', targetType: 'project', targetId: 'proj-1', targetSource: 'slate-project-manager', relationType: 'project-context', label: 'Project' }], relationships: { characterIds: ['note-b'], locationId: 'missing-location' } },
  { id: 'note-b', type: 'character', workspace: 'Story', contextLinks: [{ linkId: 'suggested-1', targetType: 'note', targetId: 'note-a', relationType: 'similar-to', category: 'SUGGESTED' }] },
];
const graph = new SlateNotesKnowledgeGraph();
const first = graph.build({ notes });
assert.ok(first.edges.some((edge) => edge.relationType === 'project-context'));
assert.ok(graph.getBrokenEdges().some((edge) => edge.to.id === 'missing-location'));
assert.equal(graph.getEdges().find((edge) => edge.relationId === 'suggested-1').category, 'SUGGESTED');
const topology = first.edges.map(({ relationId, from, to, relationType, category, status }) => ({ relationId, from, to, relationType, category, status }));
graph.clear();
assert.equal(graph.getEdges().length, 0);
const rebuilt = graph.rebuild({ notes });
assert.deepEqual(rebuilt.edges.map(({ relationId, from, to, relationType, category, status }) => ({ relationId, from, to, relationType, category, status })), topology);
assert.equal(normalizeEdge({ from: { type: 'note', id: 'a' }, to: { type: 'note', id: 'b' }, relationType: 'links-to' }).category, 'EXPLICIT');
assert.equal(graph.getNeighbors({ type: 'scene', id: 'note-a' }, 1).length > 0, true);
console.log('Phase 8 knowledge graph unit checks passed');

