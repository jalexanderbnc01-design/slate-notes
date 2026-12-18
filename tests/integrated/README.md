# Integrated regression suites (Slate OS checkout required)

The `*.test.cjs` files here are the Slate Notes regression suites that run
inside a Slate OS workspace checkout. They resolve Slate server modules
through `_require-server.cjs`, which locates `core/path-authority.js` in the
Slate tree; without that checkout they throw
`Unable to locate Slate path authority from canonical tests.`

They are intentionally NOT wired into this repository's npm scripts. To run
them, execute each file with Node from a Slate OS checkout:

```sh
node tests/slate-notes-<name>.test.cjs
```

They cover: Navigator hierarchy and custom groups, page-view geometry,
history/restore/recovery, mount retry, search, knowledge graph, settings
phase-5 panels, styled dialogs, storage-reset coverage, CSS integrity, and
the R7/W1 contract tests. They read only committed source files and throwaway
VM contexts; they do not require network access or credentials (the AI usage
gate and Notion relay tests inject fake fetch implementations).
