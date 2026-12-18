// W1.6: POST /api/google/docs/read — id parsing, Docs JSON → HTML conversion,
// precise error states, and read-only use of the productivity service.
// Uses a stub productivity service; no Google request is made.
const path = require('path');
const assert = require('node:assert/strict');

const mod = require(path.join(__dirname, '..', '..', 'server', 'slate-google-docs-read.js'));
const { parseDocumentId, convertGoogleDocument, readGoogleDoc, createGoogleDocsReadHandler } = mod;

const results = [];
async function check(name, fn) {
    try { await fn(); results.push(true); console.log(`PASS ${name}`); } catch (e) { results.push(false); console.log(`FAIL ${name}\n${e.stack || e.message}`); }
}
const DOC_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789-xy';
const run = (text, style = {}) => ({ textRun: { content: text, textStyle: style } });
const para = (elements, named = 'NORMAL_TEXT', bullet = null) => ({ paragraph: { elements, paragraphStyle: { namedStyleType: named }, ...(bullet ? { bullet } : {}) } });
const sampleDoc = {
    documentId: DOC_ID,
    title: 'Plan <draft>',
    revisionId: 'rev-42',
    lists: {
        bul: { listProperties: { nestingLevels: [{ glyphSymbol: '●' }, { glyphSymbol: '○' }] } },
        num: { listProperties: { nestingLevels: [{ glyphType: 'DECIMAL' }] } },
    },
    body: {
        content: [
            { sectionBreak: {} },
            para([run('Overview\n')], 'HEADING_1'),
            para([run('Plain '), run('bold', { bold: true }), run(' and '), run('link', { link: { url: 'https://example.test/x' } }), run(' & <tags>\n')]),
            para([run('bad link', { link: { url: 'javascript:alert(1)' } }), run('\n')]),
            para([run('one\n')], 'NORMAL_TEXT', { listId: 'bul', nestingLevel: 0 }),
            para([run('one.a\n')], 'NORMAL_TEXT', { listId: 'bul', nestingLevel: 1 }),
            para([run('two\n')], 'NORMAL_TEXT', { listId: 'bul', nestingLevel: 0 }),
            para([run('first\n')], 'NORMAL_TEXT', { listId: 'num', nestingLevel: 0 }),
            para([run('\n')]),
            { table: { tableRows: [{ tableCells: [{ content: [para([run('A\n')])] }, { content: [para([run('B\n')])] }] }] } },
        ],
    },
};

function stubProductivity(behaviour) {
    const calls = [];
    return {
        calls,
        async runOp(request) {
            calls.push(request);
            if (behaviour instanceof Error) throw behaviour;
            return behaviour;
        },
    };
}

(async () => {
    await check('document ids and Docs URLs are accepted, anything else rejected', () => {
        assert.equal(parseDocumentId(DOC_ID), DOC_ID);
        assert.equal(parseDocumentId(`https://docs.google.com/document/d/${DOC_ID}/edit#heading=h.1`), DOC_ID);
        assert.equal(parseDocumentId(`https://docs.google.com/document/u/1/d/${DOC_ID}/view`), DOC_ID);
        assert.equal(parseDocumentId(''), null);
        assert.equal(parseDocumentId('../../etc/passwd'), null);
        assert.equal(parseDocumentId('short'), null);
        assert.equal(parseDocumentId(null), null);
    });

    await check('Docs JSON converts to escaped editor HTML with structure', () => {
        const out = convertGoogleDocument(sampleDoc);
        assert.equal(out.title, 'Plan <draft>');
        assert.equal(out.revisionId, 'rev-42');
        assert.equal(out.html,
            '<h1>Overview</h1>'
            + '<p>Plain <strong>bold</strong> and <a href="https://example.test/x">link</a> &amp; &lt;tags&gt;</p>'
            + '<p>bad link</p>'
            + '<ul><li>one<ul><li>one.a</li></ul></li><li>two</li></ul>'
            + '<ol><li>first</li></ol>'
            + '<table><tbody><tr><td><p>A</p></td><td><p>B</p></td></tr></tbody></table>');
        assert.equal(out.bodyText, 'Overview\nPlain bold and link & <tags>\nbad link\none\none.a\ntwo\nfirst\nA\tB');
    });

    await check('tabbed documents read the first tab body', () => {
        const out = convertGoogleDocument({ documentId: DOC_ID, title: 'T', tabs: [{ documentTab: { body: { content: [para([run('Tab text\n')])] } } }] });
        assert.equal(out.html, '<p>Tab text</p>');
    });

    await check('a successful read uses only the curated read operation', async () => {
        const productivity = stubProductivity({ kind: 'read', result: { ok: true, status: 'COMPLETED', httpStatus: 200, accountEmail: 'reader@example.test', data: sampleDoc } });
        const { status, body } = await readGoogleDoc({ productivity, documentId: `https://docs.google.com/document/d/${DOC_ID}/edit`, accountId: 'acct-1' });
        assert.equal(status, 200);
        assert.equal(body.ok, true);
        assert.equal(body.document.id, DOC_ID);
        assert.equal(body.document.metadata.readOnly, true);
        assert.equal(body.document.metadata.provider, 'google');
        assert.deepEqual(productivity.calls, [{ serviceId: 'docs', operationId: 'docs.documents.get', params: { documentId: DOC_ID }, accountId: 'acct-1', source: 'slate-notes' }]);
    });

    await check('invalid ids fail before any Google call', async () => {
        const productivity = stubProductivity({ kind: 'read', result: { ok: true } });
        const { status, body } = await readGoogleDoc({ productivity, documentId: 'nope' });
        assert.equal(status, 400);
        assert.equal(body.code, 'INVALID_DOCUMENT_ID');
        assert.equal(productivity.calls.length, 0);
    });

    const failed = (httpStatus) => ({ kind: 'read', result: { ok: false, status: 'FAILED', httpStatus, errorStatus: httpStatus, error: 'google says no' } });
    const thrown = (code) => Object.assign(new Error(`${code} message`), { code });
    for (const [label, behaviour, status, code] of [
        ['Google 404', failed(404), 404, 'NOT_FOUND'],
        ['Google 403', failed(403), 403, 'PERMISSION_DENIED'],
        ['Google 401', failed(401), 401, 'AUTH_REQUIRED'],
        ['Google 429', failed(429), 429, 'RATE_LIMITED'],
        ['Google 500', failed(500), 502, 'GOOGLE_ERROR'],
        ['no account', thrown('AUTH_REQUIRED'), 401, 'AUTH_REQUIRED'],
        ['missing scope', thrown('SCOPE_NOT_GRANTED'), 403, 'SCOPE_NOT_GRANTED'],
        ['rate limited', thrown('GOOGLE_RATE_LIMITED'), 429, 'RATE_LIMITED'],
        ['app grant missing', thrown('APPLICATION_NOT_AUTHORIZED'), 403, 'APPLICATION_NOT_AUTHORIZED'],
        ['unexpected throw', new Error('socket hang up'), 502, 'GOOGLE_ERROR'],
        ['write-shaped answer', { kind: 'write', route: {} }, 502, 'GOOGLE_ERROR'],
    ]) {
        await check(`error state: ${label} → ${status} ${code}`, async () => {
            const { status: s, body } = await readGoogleDoc({ productivity: stubProductivity(behaviour), documentId: DOC_ID });
            assert.equal(s, status);
            assert.equal(body.ok, false);
            assert.equal(body.code, code);
            assert.ok(body.error);
        });
    }

    await check('express handler passes account header and returns JSON status', async () => {
        const productivity = stubProductivity(failed(404));
        const handler = createGoogleDocsReadHandler({ getProductivity: () => productivity });
        let sent = null;
        const res = { status(code) { sent = { code }; return this; }, json(payload) { sent.payload = payload; } };
        await handler({ body: { documentId: DOC_ID }, get: (h) => (h === 'x-slate-account-id' ? 'acct-9' : undefined) }, res);
        assert.equal(sent.code, 404);
        assert.equal(sent.payload.code, 'NOT_FOUND');
        assert.equal(productivity.calls[0].accountId, 'acct-9');
    });

    await check('route is mounted on the host and the bridge keeps the precise state', () => {
        const fs = require('fs');
        const server = fs.readFileSync(path.join(__dirname, '..', '..', 'server.js'), 'utf8');
        assert.match(server, /app\.post\('\/api\/google\/docs\/read', require\('\.\/server\/slate-google-docs-read'\)\.createGoogleDocsReadHandler\(\{ getProductivity: \(\) => slateGoogleProductivity \}\)\);/);
        const bridge = fs.readFileSync(path.join(__dirname, '..', 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
        assert.match(bridge, /err\.code = data\.code \|\| null;/);
        assert.match(bridge, /const bodyHtml = data\.document\?\.html/);
    });

    const failures = results.filter((ok) => !ok).length;
    if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
    console.log('slate-notes-w1-google-docs-read.test: PASS');
})();
