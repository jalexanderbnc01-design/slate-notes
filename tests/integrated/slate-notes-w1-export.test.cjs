// W1.2: Markdown / Plain text export converters and filenames.
// The converters walk a DOM-like tree (nodeType, nodeName, childNodes,
// getAttribute, nodeValue, textContent). The live editor passes a real DOM;
// here a tiny well-formed-HTML parser builds the same shape.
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
const VAM = sandbox.window.VAM;

const VOID = new Set(['br', 'img', 'hr', 'input', 'meta', 'link']);
const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
function textOf(n) { return n.nodeType === 3 ? n.nodeValue : n.childNodes.map(textOf).join(''); }
function el(name, attrs) {
    const node = { nodeType: 1, nodeName: name.toUpperCase(), tagName: name.toUpperCase(), childNodes: [], getAttribute: (k) => (k in attrs ? attrs[k] : null) };
    Object.defineProperty(node, 'textContent', { get: () => textOf(node) });
    return node;
}
function parse(html) {
    const root = el('div', {});
    const stack = [root];
    const re = /<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g;
    let m;
    while ((m = re.exec(html))) {
        const top = stack[stack.length - 1];
        if (m[3] !== undefined) { top.childNodes.push({ nodeType: 3, nodeName: '#text', nodeValue: decode(m[3]), childNodes: [] }); continue; }
        const name = m[1].toLowerCase();
        if (m[0].startsWith('</')) { while (stack.length > 1 && stack.pop().nodeName !== name.toUpperCase()); continue; }
        const attrs = {};
        for (const a of m[2].matchAll(/([a-zA-Z-:]+)(?:="([^"]*)")?/g)) attrs[a[1].toLowerCase()] = decode(a[2] || '');
        const node = el(name, attrs);
        top.childNodes.push(node);
        if (!VOID.has(name) && !m[2].trim().endsWith('/')) stack.push(node);
    }
    return root;
}
const md = (html) => VAM.slateNotesHtmlToMarkdown(parse(html));
const txt = (html) => VAM.slateNotesHtmlToText(parse(html));

let failures = 0;
function check(name, fn) {
    try { fn(); console.log(`PASS ${name}`); } catch (e) { failures++; console.log(`FAIL ${name}\n${e.message}`); }
}

check('headings, paragraphs and inline marks', () => {
    assert.equal(md('<h1>Title</h1><p>One <strong>bold</strong> and <em>soft</em> word.</p><h2>Part</h2><p>Two</p>'),
        '# Title\n\nOne **bold** and *soft* word.\n\n## Part\n\nTwo\n');
});
check('links, images, code, strike, line breaks', () => {
    assert.equal(md('<p>See <a href="https://x.test/a">the docs</a> <code>npm i</code> <s>old</s><br>next</p><p><img src="a.png" alt="Fig [1]"></p>'),
        'See [the docs](https://x.test/a) `npm i` ~~old~~  \nnext\n\n![Fig 1](a.png)\n');
});
check('javascript: links lose their href', () => {
    assert.equal(md('<p><a href="javascript:alert(1)">click</a></p>'), 'click\n');
});
check('unordered, ordered (with start) and nested lists', () => {
    assert.equal(md('<ul><li>a</li><li>b<ul><li>b1</li></ul></li></ul><ol start="3"><li>x</li><li>y</li></ol>'),
        '- a\n- b\n   - b1\n\n3. x\n4. y\n');
});
check('list items with paragraph children', () => {
    assert.equal(md('<ul><li><p>first</p></li><li><p>second</p></li></ul>'), '- first\n- second\n');
});
check('blockquote, pre, hr and table', () => {
    assert.equal(md('<blockquote><p>q1</p><p>q2</p></blockquote><pre>line 1\nline 2\n</pre><hr><table><thead><tr><th>A</th><th>B|C</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>'),
        '> q1\n>\n> q2\n\n```\nline 1\nline 2\n```\n\n---\n\n| A | B\\|C |\n| --- | --- |\n| 1 | 2 |\n');
});
check('markdown-significant characters in text are escaped', () => {
    assert.equal(md('<p>use *stars* and _under_ and [brackets]</p><p># not a heading</p>'),
        'use \\*stars\\* and \\_under\\_ and \\[brackets\\]\n\n\\# not a heading\n');
});
check('scripts, styles and controls are dropped', () => {
    assert.equal(md('<p>keep</p><script>alert(1)</script><style>p{}</style><button>Click</button><p>also</p>'), 'keep\n\nalso\n');
});
check('div-based editor content keeps paragraph breaks', () => {
    assert.equal(md('<div>first line</div><div>second <b>line</b></div><div><br></div><div>third</div>'), 'first line\n\nsecond **line**\n\nthird\n');
});
check('plain text: blocks, lists, tables, entities', () => {
    assert.equal(txt('<h1>Title</h1><p>Hello&nbsp;world &amp; you</p><ul><li>a</li><li>b</li></ul><table><tr><td>1</td><td>2</td></tr></table><script>x</script>'),
        'Title\n\nHello world & you\n\n- a\n- b\n\n1\t2\n');
});
check('plain text tables keep rows on consecutive lines', () => {
    assert.equal(txt('<p>before</p><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><p>after</p>'), 'before\n\nA\tB\n1\t2\n\nafter\n');
});
check('plain text keeps <br> line breaks and ordered numbering', () => {
    assert.equal(txt('<p>line one<br>line two</p><ol><li>x</li><li>y</li></ol>'), 'line one\nline two\n\n1. x\n2. y\n');
});
check('export filenames are safe and stable', () => {
    assert.equal(VAM.slateNotesExportFilename('SLATE × Handshake — 46 Challenge', 'md'), 'slate-handshake-46-challenge.md');
    assert.equal(VAM.slateNotesExportFilename('Café notes', 'html'), 'cafe-notes.html');
    assert.equal(VAM.slateNotesExportFilename('', 'txt'), 'untitled.txt');
    assert.equal(VAM.slateNotesExportFilename('***', 'txt'), 'untitled.txt');
});
check('all four export buttons are wired', () => {
    for (const id of ['btn-export-markdown', 'btn-export-html', 'btn-export-txt', 'btn-export-print']) assert.ok(bridge.includes(`id="${id}"`), id);
    assert.match(bridge, /\['#btn-export-markdown', 'md'\], \['#btn-export-html', 'html'\], \['#btn-export-txt', 'txt'\]/);
    assert.match(bridge, /#btn-export-print'\)\?\.addEventListener\('click', \(\) => \{ void runExport\('print'\); \}\)/);
    assert.match(bridge, /function slateNotesPrintDocument\(doc, html\)[\s\S]{0,900}win\.print\(\)/);
    assert.ok(!/doc\.defaultView\?\.print\(\)/.test(bridge), 'print must not print the whole Notes view');
});

if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
console.log('slate-notes-w1-export.test: PASS');
