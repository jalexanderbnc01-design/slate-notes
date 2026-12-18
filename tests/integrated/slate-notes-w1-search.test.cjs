// W1.5: Universal Search is mounted on the shared search coordinator (one
// implementation for the shell and Node), with per-source status and ranking.
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const shellCoordinatorPath = path.join(__dirname, '..', 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesSearchCoordinator.js');
const serverCoordinatorPath = path.join(__dirname, '..', 'server', 'services', 'slate-notes-search-coordinator.js');
const bridge = fs.readFileSync(path.join(__dirname, '..', 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
const vm = require('vm');

const checks = [];
const check = (name, fn) => checks.push([name, fn]);

check('the server path re-exports the single shell implementation', () => {
    assert.equal(require(serverCoordinatorPath), require(shellCoordinatorPath));
    const serverSource = fs.readFileSync(serverCoordinatorPath, 'utf8');
    assert.ok(!/function searchLocalNotes/.test(serverSource), 'no second implementation on the server path');
});
check('the coordinator registers on window.VAM when loaded as a browser script', () => {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(shellCoordinatorPath, 'utf8'), sandbox);
    assert.equal(typeof sandbox.window.VAM.SlateNotesSearchCoordinator.searchLocalNotes, 'function');
    assert.equal(typeof sandbox.window.VAM.SlateNotesSearchCoordinator.searchProviders, 'function');
});
check('provider status can be precise (NOT_AUTHORIZED) or auth-derived', async () => {
    const { searchProviders } = require(shellCoordinatorPath);
    const out = await searchProviders('q', [
        { name: 'grant', search: async () => { throw Object.assign(new Error('no grant'), { providerStatus: 'NOT_AUTHORIZED' }); } },
        { name: 'auth', authRequired: true, search: async () => { throw new Error('login'); } },
        { name: 'down', search: async () => { throw new Error('down'); } },
    ]);
    assert.deepEqual(out.map((o) => o.status), ['NOT_AUTHORIZED', 'AUTH_REQUIRED', 'UNAVAILABLE']);
});
check('local results rank exact titles above body matches', () => {
    const { searchLocalNotes } = require(shellCoordinatorPath);
    const ranked = searchLocalNotes([
        { id: 'body', title: 'Weekly log', content: '<p>the master plan</p>' },
        { id: 'exact', title: 'Master', content: '' },
        { id: 'prefix', title: 'Master plan', content: '' },
        { id: 'gone', title: 'Master', content: '', trashed: true },
    ], 'master');
    assert.deepEqual(ranked.map((r) => r.sourceId), ['exact', 'prefix', 'body']);
});
check('Universal Search uses the coordinator for local, provider fan-out and ranking', () => {
    assert.match(bridge, /coordinator\.searchLocalNotes\(candidates, q, \{ source, type, limit: 100 \}\)/);
    assert.match(bridge, /const outcomes = await coordinator\.searchProviders\(q, providers\);/);
    assert.match(bridge, /const ranked = coordinator\.rankResult\(raw, q\);/);
    assert.ok(!/allNotes\(\)\.filter\(n => !n\.trashed && \(!q \|\| \[n\.title, n\.content/.test(bridge), 'old unranked local filter is gone');
    assert.match(bridge, /script\.src = '\.\/src\/ui\/windows\/slate-notes\/SlateNotesSearchCoordinator\.js';/);
});
check('Google Docs search respects the Slate app grant and Drive read operation', () => {
    assert.match(bridge, /serviceId: 'drive', operationId: 'drive\.files\.list', source: 'slate-notes'/);
    assert.match(bridge, /payload\?\.code === 'APPLICATION_NOT_AUTHORIZED'\) throw Object\.assign\(new Error\(payload\.error\), \{ providerStatus: 'NOT_AUTHORIZED' \}\)/);
});

(async () => {
    let failures = 0;
    for (const [name, fn] of checks) {
        try { await fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n${e.stack || e.message}`); }
    }
    if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
    console.log('slate-notes-w1-search.test: PASS');
})();
