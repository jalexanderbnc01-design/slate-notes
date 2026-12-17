# Architecture

Slate Notes is a Vite/React client served by an Express API. The client owns the active reading session, local-browser UI state, imported-document rendering, and Notion token session state. The server owns optional AI and Notion proxy routes plus the local JSON database used for saved documents and highlights.

The canonical public data model is `stylo_local.json`, created only on first local run from synthetic starter content. It is ignored by Git.

| Capability | Standalone status |
| --- | --- |
| Stylo reader, editor, local save/reopen | available |
| Document navigation and Notion workspace UI | available |
| AI Companion | local heuristic fallback; Gemini is optional |
| Notion | optional token, truthful unavailable state without one |
| Single/split sessions, Story Vault, Context Manager, Knowledge Graph | Slate-host editor bridge dependency; not included in this public baseline |
| Obsidian and Google Drive | Slate-host adapters; unavailable in this standalone release |

The extracted source precisely matches the production reader bundle. Slate-specific iframe/window lifecycle code was intentionally not copied because it depends on Slate window authority and could expose host-coupled storage paths.
