# Thailand Trip Tracker

Itinerary stops, expenses (THB with USD conversion), a packing checklist and notes.

- Zero dependencies: Node 22 standard library server plus a vanilla JS front end.
- Data is saved in the browser's `localStorage` only. There is no backend database.
- Authentication is handled by the FUSE ALB (Keycloak); the app has no login of its own.

## Run

```bash
docker compose up --build   # http://127.0.0.1:3100
```

## Test

```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine node --test
```

## Security notes

- All dynamic text is rendered with `textContent`; no `innerHTML`.
- Strict CSP (`default-src 'none'`, scripts and styles from self only, no outbound connections).
- Server serves an allowlist of four files, so request paths never reach the filesystem.
- Every value from forms and from `localStorage` is validated and size-limited in `public/logic.js`.
- Container runs as non-root with a read-only filesystem.

## Limits

Data does not sync between devices or users, and clearing site data erases it.
The THB/USD rate is set by hand; the app makes no network calls.
