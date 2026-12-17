# Architecture

Slate Notes is a Vite/React client served by an Express API. The client owns the active reading session, local-browser UI state, imported-document rendering, and Notion token session state. The server owns optional AI and Notion proxy routes plus the local JSON database used for saved documents and highlights.

The canonical public data model is `stylo_local.json`, created only on first local run from synthetic starter content. It is ignored by Git.

| Capability | Standalone status |
| --- | --- |
| Stylo reader, editor, local save/reopen | available |
| Document navigation, Story Vault, Context Manager, Knowledge Graph, and split-pane sessions | available through the extracted standalone bridge |
| AI Companion | local heuristic fallback; Gemini is optional |
| Notion | optional token, truthful unavailable state without one |
| Obsidian and Google Drive | adapters report unavailable until a standalone connector is configured |

The extracted source retains the production reader plus the production editor bridge. A small standalone shell provides the bridge's same-origin iframe boundary without importing Slate's window manager or personal state.
