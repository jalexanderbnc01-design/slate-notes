// Mount retry: a slow React reader must never strand the editor bridge, and
// retries must not flood the host while the reader is still blank.
const fs = require('fs');
const assert = require('node:assert/strict');
const vm = require('vm');
const slatePaths = require('./_require-server.cjs').paths;

const bridge = fs.readFileSync(slatePaths.fromFrontend('src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
const noop = () => {};

// Fake clock + timers.
let now = 0; let seq = 0; const timers = new Map();
const setTimeoutFake = (fn, ms = 0) => { const id = ++seq; timers.set(id, { at: now + ms, fn }); return id; };
const clearTimeoutFake = (id) => timers.delete(id);
const advance = (ms) => { const end = now + ms; for (;;) { const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0]; if (!next || next[1].at > end) break; timers.delete(next[0]); now = next[1].at; next[1].fn(); } now = end; };

let fetchCalls = 0;
const sandbox = {
    window: { VAM: {}, addEventListener: noop, removeEventListener: noop, fetch: () => { fetchCalls += 1; return new Promise(noop); } },
    document: { documentElement: { dataset: {} }, head: { appendChild: noop }, body: { appendChild: noop, style: {} }, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, createElement: () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop }, appendChild: noop, addEventListener: noop }) },
    localStorage: { getItem: () => null, setItem: noop },
    console: { log: noop, error: noop, warn: noop },
    setTimeout: setTimeoutFake, clearTimeout: clearTimeoutFake,
    MutationObserver: function () { this.observe = noop; this.disconnect = noop; },
    Date: { now: () => now },
};
sandbox.fetch = sandbox.window.fetch;
vm.createContext(sandbox);
vm.runInContext(bridge, sandbox);
const VAM = sandbox.window.VAM;

// Delay policy: fast, then backoff, then DOM watching.
assert.equal(VAM.slateNotesMountDelay(0), 150);
assert.equal(VAM.slateNotesMountDelay(2999), 150);
assert.equal(VAM.slateNotesMountDelay(3000), 500);
assert.equal(VAM.slateNotesMountDelay(14999), 500);
assert.equal(VAM.slateNotesMountDelay(15000), 1500);
assert.equal(VAM.slateNotesMountDelay(59999), 1500);
assert.equal(VAM.slateNotesMountDelay(60000), null);

// A blank reader (body present, React not rendered yet).
let observed = 0; let disconnected = 0;
function BlankObserver() { this.observe = () => { observed += 1; }; this.disconnect = () => { disconnected += 1; }; }
const blankDoc = {
    body: {}, documentElement: {},
    defaultView: { fetch: sandbox.window.fetch, MutationObserver: BlankObserver },
    getElementById: () => null, querySelector: () => null,
};
const frame = { isConnected: true, dataset: {}, contentDocument: blankDoc, addEventListener: noop };
VAM.mountSlateNotesEditor(frame);
assert.equal(frame.__slateNotesEditorLifecycle, 'IFRAME_LOADING');
advance(30000);
assert.equal(frame.__slateNotesEditorLifecycle, 'IFRAME_LOADING', 'still polling inside the budget');
assert.equal(fetchCalls, 0, 'no health request while the reader is blank (was one per 150 ms retry)');
advance(31000);
assert.equal(frame.__slateNotesEditorLifecycle, 'WAITING_FOR_READER', 'never gives up with ERROR; watches the reader instead');
assert.equal(observed, 1, 'watches the reader DOM for a late render');
const pendingAfterWatch = timers.size;
assert.ok(pendingAfterWatch <= 1, 'only the slow safety sweep remains scheduled');
advance(120000);
assert.equal(frame.__slateNotesEditorLifecycle, 'WAITING_FOR_READER');
assert.equal(fetchCalls, 0);

// A second mount call supersedes the first: one loop, observer released.
VAM.mountSlateNotesEditor(frame);
assert.equal(disconnected, 1, 'previous watcher disconnected');
assert.equal(frame.__slateNotesEditorLifecycle, 'IFRAME_LOADING');
const loops = timers.size;
assert.ok(loops <= 1, `exactly one retry loop scheduled (got ${loops})`);

// Detached frames stop cleanly.
frame.isConnected = false; advance(1000);
assert.equal(frame.__slateNotesEditorLifecycle, 'DETACHED');
assert.equal(timers.size, 0);

// Source contracts.
const cb = bridge.slice(bridge.indexOf('    function createEditorBridge(frame) {'));
assert.ok(cb.indexOf("requestSlateNotesHistory('/api/slate-notes/health')") > cb.indexOf("doc.getElementById('right-sidebar')) return false;"), 'health check runs after the readiness check');
assert.doesNotMatch(bridge, /attempts\+\+ > 60/);

console.log('slate-notes-mount-retry.test: PASS');
