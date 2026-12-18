// W1.9: Slate Notes writes to Notion are refused unless an operator approval
// for the exact operation and arguments is validated and consumed. No provider
// call happens without it. Uses a stub approval manager; no network.
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

const gate = require(path.join(__dirname, '..', '..', 'server', 'slate-notes-external-write-gate.js'));
const server = fs.readFileSync(path.join(__dirname, '..', '..', 'server.js'), 'utf8');

let failures = 0;
function check(name, fn) {
    try { fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n${e.stack || e.message}`); }
}
function stubManager(answer) {
    const calls = [];
    return { calls, validateAndConsume(id, opts) { calls.push({ id, opts }); return typeof answer === 'function' ? answer(id, opts) : answer; } };
}
function fakeRes() {
    const res = { statusCode: null, payload: null, status(code) { res.statusCode = code; return res; }, json(p) { res.payload = p; return res; } };
    return res;
}

check('no approval → 403 APPROVAL_REQUIRED and the manager is not consulted', () => {
    const manager = stubManager({ ok: true });
    const d = gate.checkExternalWrite({ approvalManager: manager, provider: 'notion', operation: 'append-block', approvalId: null, args: { pageId: 'p', text: 't' } });
    assert.equal(d.allowed, false);
    assert.equal(d.status, 403);
    assert.equal(d.body.code, 'APPROVAL_REQUIRED');
    assert.equal(d.body.toolId, 'slate-notes.notion.append-block');
    assert.equal(manager.calls.length, 0);
});
check('a valid approval is consumed for this tool and these exact args', () => {
    const manager = stubManager({ ok: true, code: 'APPROVAL_CONSUMED' });
    const args = { pageId: 'p', blockType: 'quote', text: 't' };
    const d = gate.checkExternalWrite({ approvalManager: manager, provider: 'notion', operation: 'append-block', approvalId: 'appr-1', args });
    assert.equal(d.allowed, true);
    assert.deepEqual(manager.calls, [{ id: 'appr-1', opts: { toolId: 'slate-notes.notion.append-block', args } }]);
});
for (const code of ['APPROVAL_NOT_FOUND', 'APPROVAL_ALREADY_CONSUMED', 'APPROVAL_DENIED', 'APPROVAL_EXPIRED', 'APPROVAL_TOOL_MISMATCH', 'APPROVAL_ARGS_MISMATCH']) {
    check(`manager refusal ${code} is passed through as 403`, () => {
        const d = gate.checkExternalWrite({ approvalManager: stubManager({ ok: false, code }), provider: 'notion', operation: 'add-comment', approvalId: 'appr-x', args: {} });
        assert.equal(d.allowed, false);
        assert.equal(d.status, 403);
        assert.equal(d.body.code, code);
    });
}
check('no approval manager → refused (fail closed)', () => {
    const d = gate.checkExternalWrite({ approvalManager: null, provider: 'notion', operation: 'add-comment', approvalId: 'appr-x', args: {} });
    assert.equal(d.allowed, false);
    assert.equal(d.status, 503);
});
check('express helper reads approvalId from body or header and sends the refusal', () => {
    const res = fakeRes();
    assert.equal(gate.requireExternalWriteApproval({ body: {} , get: () => undefined }, res, { getApprovalManager: () => stubManager({ ok: true }), provider: 'notion', operation: 'add-database-row', args: {} }), false);
    assert.equal(res.statusCode, 403);
    const manager = stubManager({ ok: true });
    assert.equal(gate.requireExternalWriteApproval({ body: {}, get: (h) => (h === 'x-slate-approval-id' ? 'appr-h' : undefined) }, fakeRes(), { getApprovalManager: () => manager, provider: 'notion', operation: 'add-database-row', args: { databaseId: 'd', titleText: 't' } }), true);
    assert.equal(manager.calls[0].id, 'appr-h');
});
check('every legacy Notion write route checks the gate before calling Notion', () => {
    for (const [route, operation, nextFetch] of [
        ['/api/slate-notes/notion-append-block', 'append-block', 'https://api.notion.com/v1/blocks/'],
        ['/api/slate-notes/notion-add-database-row', 'add-database-row', 'https://api.notion.com/v1/databases/'],
        ['/api/slate-notes/notion-add-comment', 'add-comment', "https://api.notion.com/v1/comments'"],
    ]) {
        const start = server.indexOf(`app.post('${route}'`);
        assert.ok(start > 0, route);
        const body = server.slice(start, server.indexOf('app.post(', start + 10));
        const gateAt = body.indexOf(`operation: '${operation}'`);
        const fetchAt = body.indexOf(nextFetch);
        assert.ok(gateAt > 0, `${route} has the gate`);
        assert.ok(fetchAt > gateAt, `${route} gate precedes the Notion call`);
    }
});
check('canonical /api/notion routes stay read-only (no Notion page writes added)', () => {
    const routes = fs.readFileSync(path.join(__dirname, '..', '..', 'server', 'notion-routes.js'), 'utf8');
    assert.ok(!/api\.notion\.com\/v1\/(pages|blocks\/[^`'"]*\/children|comments)[^\n]*method:\s*['"](POST|PATCH)/.test(routes));
});

if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('slate-notes-w1-write-gate.test: PASS');
