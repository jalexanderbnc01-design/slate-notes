# Slate Notes

Standalone, local-first reading and note workspace extracted from Slate Notes.

## Run

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:3001`. Production verification uses `npm run build` and `npm start`.

Local notes, highlights, and reading statistics are saved to `stylo_local.json`, which is ignored by Git. The project seeds only synthetic sample documents. Delete that file to reset the local library.

## Integrations

Notion is optional. Provide a token only through your local environment or the active browser session; no credentials are included in this repository. Google Drive and Obsidian were Slate-host adapters and are deliberately reported as unavailable in this standalone release rather than simulated.

See [ARCHITECTURE.md](ARCHITECTURE.md) for boundaries and [docs/SECURITY.md](docs/SECURITY.md) for public-repository controls.
