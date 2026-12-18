'use strict';
// R7.1 / R7.3 regression guard.
// R7.1 root cause: a "*/" inside a tokens.css comment ended the comment early;
// the minifier's error recovery then dropped Tailwind's @layer theme and every
// --sn-* token, so utilities like p-6 / w-72 / rounded-2xl computed to nothing.
// R7.3: Settings and the Navigator must read one Notion authority.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..');
const app = path.join(root, 'apps', 'slate-notes', 'src');
const served = path.join(root, 'ui', 'shell', 'slate-notes');
let failures = 0;
function check(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (e) { failures++; console.log('FAIL', name, '-', e.message); }
}

function commentsAreBalanced(css) {
  // Every "/*" must close at the first "*/"; a comment body must not hold "/*"
  // patterns that betray an early close (text such as "--bg-*/--ink-*").
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return !/\*\//.test(stripped);
}

for (const rel of ['index.css', 'styles/tokens.css', 'styles/themes/graphite-glass.css', 'styles/base.css', 'styles/layout.css', 'styles/utilities.css']) {
  const file = path.join(app, rel);
  if (!fs.existsSync(file)) continue;
  check(`source ${rel} has no early-closed comment`, () => {
    assert.ok(commentsAreBalanced(fs.readFileSync(file, 'utf8')), 'stray "*/" outside a comment');
  });
}

check('index.css puts remote @import rules before any other rule', () => {
  const css = fs.readFileSync(path.join(app, 'index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const firstRule = css.search(/^[^@\s][^\n]*\{|^@theme|^:root/m);
  const lastUrlImport = css.lastIndexOf("@import url(");
  assert.ok(lastUrlImport >= 0 && (firstRule < 0 || lastUrlImport < firstRule), 'url() import after a rule');
});

const html = fs.readFileSync(path.join(served, 'index.html'), 'utf8');
const cssName = (html.match(/assets\/(reader-[\w-]+\.css)/) || [])[1];
const jsName = (html.match(/assets\/(reader-[\w-]+\.js)/) || [])[1];
check('served index.html references existing reader assets', () => {
  assert.ok(cssName && fs.existsSync(path.join(served, 'assets', cssName)), 'css missing');
  assert.ok(jsName && fs.existsSync(path.join(served, 'assets', jsName)), 'js missing');
});

const bundle = cssName ? fs.readFileSync(path.join(served, 'assets', cssName), 'utf8') : '';
check('served CSS keeps the Tailwind theme layer', () => {
  assert.ok(/@layer theme\s*\{/.test(bundle), '@layer theme missing');
  assert.ok(/--spacing:\s*\.25rem/.test(bundle), '--spacing undefined');
  assert.ok(/--radius-2xl:/.test(bundle), '--radius-2xl undefined');
  assert.ok(/--text-xs:/.test(bundle), '--text-xs undefined');
});
check('served CSS defines the canonical --sn-* tokens', () => {
  for (const t of ['--sn-canvas', '--sn-surface', '--sn-text', '--sn-accent', '--sn-border']) {
    assert.ok(new RegExp(t + ':').test(bundle), t + ' undefined');
  }
});
check('served CSS contains the Settings utilities', () => {
  for (const c of ['.w-60', '.h-9', '.h-8', '.rounded-2xl', '.p-6']) {
    assert.ok(bundle.includes(c + '{') || bundle.includes(c + ' {'), c + ' missing');
  }
});

// R7.5: the React header owns its presentation. Bridge CSS may style the
// bridge-built tabs placed inside the header (.slate-phase9-*), never React's
// own header elements.
check('bridge CSS does not restyle the React header', () => {
  const bridgeSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
  const offenders = [...bridgeSrc.matchAll(/[^{};\n]*#app-viewport\s*>\s*header[^{};\n]*\{/g)]
    .map((m) => m[0].trim())
    .filter((sel) => sel.split(',').some((part) => /#app-viewport\s*>\s*header/.test(part) && !/slate-phase9/.test(part)));
  assert.deepStrictEqual(offenders, []);
});
// R7.5: sidebar containers are styled by the reader; the bridge only sets the
// state hooks (.slate-sidebar-collapsed, body.slate-focus-mode,
// body.slate-page-view-focused). Bridge rules for content *inside* the
// sidebars (e.g. .slate-inspector-section) are bridge DOM and stay.
check('bridge CSS does not style the React sidebar containers', () => {
  const bridgeSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
  const container = /^(body\.[\w-]+\s+)?#(left|right)-sidebar((:not\([^)]*\))|(\.[\w-]+)|(\[[^\]]*\]))*$/;
  const offenders = [...bridgeSrc.matchAll(/(^|[}\n])\s*([^{}\n;]*#(?:left|right)-sidebar[^{}\n;]*)\{/g)]
    .map((m) => m[2].trim())
    .filter((sel) => sel.split(',').some((part) => container.test(part.trim())));
  assert.deepStrictEqual(offenders, []);
});
// R7.5: the main column and app container are React elements; the bridge only
// tags them with layout-state classes (.slate-phase9-main / -split / -shell).
check('bridge CSS does not style React main / #app-viewport', () => {
  const bridgeSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
  const subjectIsContainer = (part) => {
    const subject = part.replace(/\([^)]*\)/g, '()').split(/\s*[>+~]\s*|\s+/).pop();
    return /^(main|#app-viewport|\.slate-phase9-shell|\.slate-phase9-split)(\.[\w-]+|:not\(\)|\[[^\]]*\])*$/.test(subject)
      || /^main\.slate-phase9-main\s*>\s*div:not/.test(part.trim());
  };
  const offenders = [...bridgeSrc.matchAll(/(?:^|[}`'])\s*([^{}`'\n;]*(?:main|#app-viewport|slate-phase9-s(?:hell|plit))[^{}`'\n;]*)\{/g)]
    .map((m) => m[1].trim())
    .filter((sel) => !/^(if|for|while|function|const|let|else|return)\b|=>|\(\s*\)\s*$/.test(sel))
    .filter((sel) => sel.split(',').some((part) => subjectIsContainer(part.trim())));
  assert.deepStrictEqual(offenders, []);
  assert.ok(!/slate-phase9-shell-style/.test(bridgeSrc), 'phase9-shell sheet should be retired');
});
// R7.5 slice 4: the last bridge rules for React output. What stays in the bridge on
// purpose: #right-sidebar control min-height and [data-p4-relocated].
check('bridge CSS has no remaining rules for React-rendered elements', () => {
  const bridgeSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
  const banned = [
    /(^|[}`',])\s*#root\s*(>\s*div\s*)*[,{]/,
    /#(?:left|right)-sidebar\s*>\s*:not\(/,
    /#right-sidebar\s+#reader-controls-board/,
    /#right-sidebar::-webkit-scrollbar/,
    /prefers-reduced-motion/,
  ];
  const found = banned.filter((re) => re.test(bridgeSrc)).map(String);
  assert.deepStrictEqual(found, []);
});
check('served CSS carries the reduced-motion reset and sidebar panel rules', () => {
  assert.match(bundle, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\*\s*,/);
  assert.ok(bundle.includes('#right-sidebar #reader-controls-board{'));
  assert.ok(bundle.includes('#right-sidebar::-webkit-scrollbar{'));
});
check('served CSS carries the main / app-container rules', () => {
  for (const sel of ['main.slate-phase9-main.slate-phase9-split{', '#app-viewport .slate-phase9-shell{', 'body.slate-page-view-focused main.slate-phase9-main{']) {
    assert.ok(bundle.includes(sel), sel + ' missing');
  }
});
check('served CSS carries the sidebar state contract', () => {
  for (const sel of ['#left-sidebar.slate-sidebar-collapsed', '#right-sidebar.slate-sidebar-collapsed', 'body.slate-focus-mode #left-sidebar', 'body.slate-page-view-focused #right-sidebar']) {
    assert.ok(bundle.includes(sel), sel + ' missing');
  }
});
// R7.6: no native alert/confirm/prompt anywhere in Notes; everything goes
// through the styled AppDialogHost (React) / slateNotesDialogs (bridge).
check('Notes uses styled dialogs, never native alert/confirm/prompt', () => {
  const files = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(tsx?|jsx?)$/.test(e.name)) files.push(p);
  });
  walk(app);
  files.push(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'));
  const native = /(^|[^\w.$])(?:window\.|doc\.defaultView\.)?(alert|confirm|prompt)\s*\(|defaultView\.(alert|confirm|prompt)\s*\(/;
  const offenders = [];
  // The service itself (lib/appDialog.ts, AppDialogHost.tsx) has its own confirm()/cancel() handlers.
  for (const file of files.filter((f) => !/[\\/](appDialog\.ts|AppDialogHost\.tsx)$/.test(f))) {
    fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
      if (native.test(code) && !/\bwin\.(alert|confirm|prompt)\(/.test(code) && !/appDialog\.|slateNotesDialogs\(|function (alert|confirm|prompt)\b|\.(alert|confirm|prompt)\s*:/.test(code)) {
        offenders.push(`${path.relative(root, file)}:${i + 1}`);
      }
    });
  }
  assert.deepStrictEqual(offenders, []);
  const host = fs.readFileSync(path.join(app, 'components', 'AppDialogHost.tsx'), 'utf8');
  assert.match(host, /document\.__slateDialogs = appDialog/);
  assert.match(fs.readFileSync(path.join(app, 'App.tsx'), 'utf8'), /<AppDialogHost \/>/);
});
// R7.6: "Reset Notes data" clears only Notes-owned keys. The Notes frame shares
// Slate's origin, so localStorage.clear() would wipe every Slate app.
check('Notes reset clears only Notes-owned storage keys, and covers all of them', () => {
  const libSrc = fs.readFileSync(path.join(app, 'lib', 'notesStorage.ts'), 'utf8');
  const listOf = (name) => {
    const body = libSrc.match(new RegExp(`export const ${name}[^=]*=\\s*Object\\.freeze\\(\\[([\\s\\S]*?)\\]\\)`))[1];
    return [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  };
  const keys = listOf('NOTES_STORAGE_KEYS');
  const prefixes = listOf('NOTES_STORAGE_PREFIXES');
  const covered = (key) => keys.includes(key) || prefixes.some((p) => key.startsWith(p));

  const reactFiles = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p); else if (/\.(tsx?|jsx?)$/.test(e.name)) reactFiles.push(p);
  });
  walk(app);
  const used = new Set();
  for (const file of reactFiles) {
    const src = fs.readFileSync(file, 'utf8');
    for (const m of src.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*["'`]([^"'`$]+)/g)) used.add(m[1]);
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(code, /localStorage\.clear\(/, `${path.relative(root, file)} calls localStorage.clear()`);
  }
  const bridgeSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'slate-notes', 'SlateNotesEditorBridge.js'), 'utf8');
  for (const m of bridgeSrc.matchAll(/'((?:slate_notes_|slate_inspector_|stylo_)[a-z0-9_]+)'/g)) used.add(m[1]);
  const hostSrc = fs.readFileSync(path.join(root, 'ui', 'shell', 'src', 'ui', 'windows', 'SlateWindowHostState.js'), 'utf8');
  for (const m of hostSrc.matchAll(/'(slate_notes_[a-z0-9_]+)'/g)) used.add(m[1]);

  const uncovered = [...used].filter((k) => !covered(k)).sort();
  assert.deepStrictEqual(uncovered, [], 'storage keys Notes uses but Reset would leave behind');
  assert.ok(used.size >= 40, `expected to find Notes storage keys, found ${used.size}`);
  // Another Slate app's key that shares the slate_notes_ prefix must survive.
  assert.ok(!covered('slate_notes_resizable_panel_demo_v1'));
  assert.ok(!covered('slate_theme') && !covered('notion_api_key'));
  assert.match(bridgeSrc, /function persistAiSessions\(\) \{\s*if \(doc\.__slateNotesResetting\) return;/);
});
check('served CSS carries the React header compact rule', () => {
  assert.ok(/@media\s*\(max-width:\s*900px\)\s*\{[^@]*\.notes-header-compact\{/.test(bundle), 'compact header rule missing');
  assert.ok(bundle.includes('.h-11{') && bundle.includes('.min-h-11{'), 'header height utilities missing');
});

// R7.3: guard relays Slate OS health instead of a fixed "disconnected".
const guardSrc = fs.readFileSync(path.join(served, 'notion-sync-guard.js'), 'utf8');
function runGuard(healthImpl) {
  const calls = [];
  const win = {
    fetch(url, init) { calls.push({ url: String(url), init }); return healthImpl(String(url)); }
  };
  const ctx = { window: win, Response: globalThis.Response, JSON, Promise, String, Object };
  vm.runInNewContext(guardSrc, ctx);
  return { win, calls };
}
const okJson = (body, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));

(async () => {
  const cases = [
    ['LIVE', 'connected'], ['DEGRADED', 'cached'], ['RATE_LIMITED', 'cached'],
    ['NO_TOKEN', 'disconnected'], ['NO_ACCESS', 'unauthorized'], ['OFFLINE', 'service_unavailable']
  ];
  for (const [slate, expected] of cases) {
    const { win, calls } = runGuard(() => okJson({ status: slate, message: 'm' }));
    const res = await win.fetch('/api/notion-verify', { method: 'POST', body: JSON.stringify({ notionToken: 'secret_should_not_leave' }) });
    const data = await res.json();
    check(`guard maps ${slate} -> ${expected}`, () => {
      assert.strictEqual(data.status, expected);
      assert.strictEqual(data.authority, 'slate-os');
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].url, '/api/notion/health');
      assert.ok(!JSON.stringify(calls[0].init || {}).includes('secret_should_not_leave'), 'browser token forwarded');
    });
  }
  {
    const { win } = runGuard(() => Promise.reject(new Error('ECONNREFUSED')));
    const data = await (await win.fetch('/api/notion-verify', { method: 'POST' })).json();
    check('guard reports service_unavailable when Slate OS is unreachable', () => assert.strictEqual(data.status, 'service_unavailable'));
  }
  {
    const { win, calls } = runGuard(() => okJson({ ok: true }));
    await win.fetch('/api/other');
    check('guard passes unrelated requests through', () => assert.strictEqual(calls[0].url, '/api/other'));
  }
  if (failures) { console.log(`${failures} failure(s)`); process.exit(1); }
  console.log('ALL PASS');
})();
