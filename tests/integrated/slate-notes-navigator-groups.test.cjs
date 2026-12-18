// Phase 3: Notion hierarchy builder, child-ref extraction, and the custom
// groups store. Synthetic data only.
const fs = require('fs');
const assert = require('node:assert/strict');
const vm = require('vm');
const slatePaths = require('./_require-server.cjs').paths;

const bridge = fs.readFileSync(slatePaths.fromFrontend('src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
const noop = () => {};
const sandbox = {
    window: { VAM: {}, addEventListener: noop, removeEventListener: noop },
    document: { documentElement: { dataset: {} }, head: { appendChild: noop }, body: { appendChild: noop, style: {} }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, createElement: () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, appendChild: noop, addEventListener: noop }) },
    localStorage: { getItem: () => null, setItem: noop },
    console: { log: noop, error: noop, warn: noop },
    setTimeout: noop, clearTimeout: noop, MutationObserver: function () { this.observe = noop; },
};
vm.createContext(sandbox);
vm.runInContext(bridge, sandbox);
const { buildSlateNotesNotionHierarchy: build, extractSlateNotesNotionChildRefs: extract, SlateNotesCustomGroups: G } = sandbox.window.VAM;
assert.equal(typeof build, 'function'); assert.equal(typeof extract, 'function'); assert.equal(typeof G, 'object');
const plain = (value) => JSON.parse(JSON.stringify(value));

// ---- Notion hierarchy ----------------------------------------------------
const ws = { type: 'workspace', workspace: true };
const items = [
    { id: 'root-b', object: 'page', title: 'Beta', parent: ws },
    { id: 'root-a', object: 'page', title: 'Alpha', parent: ws },
    { id: 'child-1', object: 'page', title: 'Child 1', parent: { type: 'page_id', pageId: 'root-a' } },
    { id: 'blocky', object: 'page', title: 'Inside a column', parent: { type: 'block_id', blockId: 'blk-9' } },
    { id: 'lost', object: 'page', title: 'Parent not shared', parent: { type: 'page_id', pageId: 'not-accessible' } },
    { id: 'db', object: 'data_source', title: 'Tasks', parent: { type: 'page_id', pageId: 'root-b' } },
    { id: 'gone', object: 'page', title: 'Archived', parent: ws, archived: true },
];
let h = build(items);
assert.deepEqual(plain(h.roots), ['root-a', 'root-b'], 'roots sorted by title');
assert.deepEqual(plain(h.children['root-a']), ['child-1']);
assert.deepEqual(plain(h.children['root-b']), ['db']);
assert.equal(h.nodes.db.kind, 'database');
assert.deepEqual(plain(h.unplaced).sort(), ['blocky', 'lost'], 'unresolvable parents go to the fallback branch');
assert.equal(h.nodes.gone, undefined, 'archived pages are excluded');
assert.equal(h.unplacedReason.blocky, 'block', 'block-parented pages are labelled as inside blocks');
assert.equal(h.unplacedReason.lost, 'unshared', 'pages with an inaccessible parent are labelled unshared');

// Expanding root-a discovers the block-parented page: it is claimed from the fallback.
h = build(items, { 'root-a': [{ id: 'child-1', title: 'Child 1' }, { id: 'blocky', title: 'Inside a column' }, { id: 'new-one', title: 'Only via blocks', kind: 'page' }] });
assert.deepEqual(plain(h.children['root-a']), ['child-1', 'blocky', 'new-one'], 'discovered order is preserved');
assert.deepEqual(plain(h.unplaced), ['lost']);
assert.equal(h.unplacedReason.blocky, undefined, 'claimed nodes lose their fallback reason');
assert.equal(h.nodes['new-one'].title, 'Only via blocks');

// Cycles never hang and never drop nodes.
h = build([{ id: 'x', title: 'X', parent: { pageId: 'y' } }, { id: 'y', title: 'Y', parent: { pageId: 'x' } }]);
assert.equal(Object.keys(h.nodes).length, 2);
assert.ok(h.unplaced.length >= 1);
assert.ok(Object.values(h.unplacedReason).includes('cycle') || Object.values(h.unplacedReason).includes('unshared'));
// Self-discovery is ignored.
h = build([{ id: 'r', title: 'R', parent: ws }], { r: [{ id: 'r', title: 'R' }] });
assert.deepEqual(plain(h.roots), ['r']);

// ---- child refs ----------------------------------------------------------
const refs = extract([
    { id: 'p1', type: 'paragraph', text: 'hi' },
    { id: 'col', type: 'column_list', children: [{ id: 'c', type: 'column', children: [{ id: 'cp', type: 'child_page', text: 'In column' }] }] },
    { id: 'cp2', type: 'child_page', text: 'Direct', children: [{ id: 'grand', type: 'child_page', text: 'Grandchild' }] },
    { id: 'cdb', type: 'child_database', text: 'Inline DB' },
    { id: 'cp2', type: 'child_page', text: 'Duplicate' },
]);
assert.deepEqual(plain(refs), [
    { id: 'cp', title: 'In column', kind: 'page' },
    { id: 'cp2', title: 'Direct', kind: 'page' },
    { id: 'cdb', title: 'Inline DB', kind: 'database' },
], 'nested blocks are searched, child pages are not descended, duplicates dropped');

// ---- custom groups -------------------------------------------------------
let rec = G.empty();
let r = G.createGroup(rec, { name: 'Research', id: 'g1' }); rec = r.record;
r = G.createGroup(rec, { name: 'Papers', parentId: 'g1', id: 'g2' }); rec = r.record;
r = G.createGroup(rec, { name: 'Deep', parentId: 'g2', id: 'g3' }); rec = r.record;
assert.throws(() => G.createGroup(rec, { name: 'dup', id: 'g1' }), /already exists/);
assert.throws(() => G.createGroup(rec, { name: 'x', parentId: 'nope' }), /Parent/);
assert.deepEqual(plain(G.childrenOf(rec, null).map((g) => g.id)), ['g1']);

// Rename / update.
rec = G.updateGroup(rec, 'g1', { name: '  Research 2026 ', pinned: true, color: '#f80' });
assert.equal(rec.groups.find((g) => g.id === 'g1').name, 'Research 2026');

// Reparent with cycle prevention.
assert.throws(() => G.reparentGroup(rec, 'g1', 'g3'), /own subgroup/);
assert.throws(() => G.reparentGroup(rec, 'g1', 'g1'), /itself/);
rec = G.reparentGroup(rec, 'g3', null);
assert.equal(rec.groups.find((g) => g.id === 'g3').parentId, null);

// References: duplicates rejected within a group, allowed across groups.
r = G.addRefs(rec, 'g2', [{ source: 'notion', documentId: 'p1', title: 'Page 1' }, { source: 'local', documentId: 'n1', title: 'Note' }, { source: 'notion', documentId: 'p1' }]);
assert.equal(r.added, 2); assert.equal(r.duplicates, 1); rec = r.record;
r = G.addRefs(rec, 'g1', [{ source: 'notion', documentId: 'p1' }]); assert.equal(r.added, 1); rec = r.record;
assert.deepEqual(plain(G.refsOf(rec, 'g2').map((x) => x.documentId)), ['p1', 'n1']);
rec = G.removeRef(rec, 'g2', 'local', 'n1');
assert.deepEqual(plain(G.refsOf(rec, 'g2').map((x) => x.documentId)), ['p1']);

// Delete: refs removed, subgroups promoted, nothing else touched.
r = G.createGroup(rec, { name: 'Sub of 2', parentId: 'g2', id: 'g4' }); rec = r.record;
const before = rec.refs.filter((x) => x.groupId !== 'g2').length;
rec = G.deleteGroup(rec, 'g2');
assert.equal(rec.groups.some((g) => g.id === 'g2'), false);
assert.equal(rec.groups.find((g) => g.id === 'g4').parentId, 'g1', 'subgroup moves to deleted group parent');
assert.equal(rec.refs.some((x) => x.groupId === 'g2'), false);
assert.equal(rec.refs.length, before);

// Validation repairs bad records.
const repaired = G.validate({
    version: 1,
    groups: [{ id: 'a', name: 'A', parentId: 'b' }, { id: 'b', name: 'B', parentId: 'a' }, { id: 'a', name: 'dup' }, { id: 'c', name: 'C', parentId: 'missing' }, { name: 'no id' }],
    refs: [{ groupId: 'a', source: 'local', documentId: '1' }, { groupId: 'a', source: 'local', documentId: '1' }, { groupId: 'zzz', source: 'local', documentId: '2' }],
});
assert.equal(repaired.record.groups.length, 3);
assert.ok(repaired.issues.some((i) => i.startsWith('CYCLE')));
assert.ok(repaired.issues.some((i) => i.startsWith('DUPLICATE_GROUP_ID')));
assert.equal(repaired.record.groups.find((g) => g.id === 'c').parentId, null);
assert.equal(repaired.record.refs.length, 1);
assert.deepEqual(plain(G.validate('garbage').record), plain(G.empty()));

// Storage: save keeps last-good; corrupt primary recovers from it.
const store = { data: {}, getItem(k) { return k in this.data ? this.data[k] : null; }, setItem(k, v) { this.data[k] = String(v); } };
G.save(store, rec);
G.save(store, G.createGroup(rec, { name: 'Later', id: 'g9' }).record);
store.data.slate_notes_custom_groups_v1 = '{broken';
const loaded = G.load(store);
assert.equal(loaded.recovered, true);
assert.equal(loaded.record.groups.some((g) => g.id === 'g9'), false, 'recovered to the previous good save');
assert.equal(loaded.record.groups.some((g) => g.id === 'g1'), true);
assert.equal(G.load({ getItem: () => null }).record.groups.length, 0);

// Export / import round trip.
const exported = JSON.parse(JSON.stringify(G.exportPayload(rec)));
const imported = G.importPayload(exported);
assert.deepEqual(plain(imported.record), plain(G.validate(rec).record));
assert.deepEqual(plain(G.importPayload({ groups: [] }).issues), ['NOT_A_GROUPS_EXPORT']);

console.log('slate-notes-navigator-groups.test: PASS');
