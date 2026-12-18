# Slate Notes

Standalone, local-first reading and note workspace extracted from Slate Notes, synchronized with the Slate OS integrated implementation (R0–R8 modernization: Graphite Glass design system, Notion-first Navigator, custom groups, Story Vault, split-pane sessions, Page View, Inspector, unified Settings, styled dialogs, AI approval gates, CSS/performance cleanup).

## Run

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3000` (the server's default port; `PORT` overrides it). `npm run dev` serves through Vite middleware; for the built static client run `npm run build` and then `NODE_ENV=production npm start`.

Local notes, highlights, and reading statistics are saved to `stylo_local.json`, which is ignored by Git. The project seeds only synthetic sample documents. Delete that file to reset the local library.

## What is in this repository

- `src/` — the React reader application (TypeScript, Vite, Tailwind 4). Design tokens live in `src/styles/tokens.css` (the single authoritative `--sn-*` source; Graphite Glass palette `#101012/#18181A/#1C1C1E/#262628` with `#FF9038` accent).
- `server.ts` — standalone Express server (articles, highlights, stats, Notion fetch/search helpers, AI endpoints). Provider keys come only from the environment (`.env`, never committed).
- `public/SlateNotesEditorBridge.js` — the editor bridge that injects the Navigator, Inspector (Details/Outline/AI tabs), document tabs, Page View chrome, and Story Vault workspace. In Slate OS the same bridge is hosted by the shell; standalone, `index.html`/`reader.html` load it directly.
- `public/notion-sync-guard.js`, `public/standalone-launcher.js` — standalone integration shims.
- `tests/smoke.cjs` — standalone smoke test (`npm run test:smoke`).
- `tests/integrated/` — the 24 Slate Notes regression suites (Navigator/groups hierarchy, page-view geometry, history/restore/recovery, search, knowledge graph, settings, CSS integrity, storage reset coverage, and others). These run inside a Slate OS checkout (they resolve Slate paths through `_require-server.cjs`) and are **not** executed by the standalone npm scripts. See `tests/integrated/README.md`.

## Integrations

Notion is optional. Provide a token only through your local environment or the active browser session; no credentials are included in this repository. When Slate Notes runs inside Slate OS, credentials and connection state are owned by the Slate OS host (the editor bridge relays the host's read-only health endpoint; browser tokens are never forwarded to it). Google Drive and Obsidian were Slate-host adapters; standalone they are deliberately reported as unavailable rather than simulated.

AI: the reader's companion endpoints use the server-side Gemini integration from the environment; the Inspector AI tab uses the host's local AI gateway (Ollama-style, `gpt-oss:20b` by default) when available and degrades to an OFFLINE badge otherwise. All AI changes that affect documents go through an approval (proposal) step with an automatic history snapshot before apply.

See [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries and [docs/SECURITY.md](docs/SECURITY.md) for public-repository controls.
