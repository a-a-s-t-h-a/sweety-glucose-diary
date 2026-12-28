# Verification

Run `npm run build` then `npm test` from the project root. The API suite uses PGlite with the same SQL schema and Express routes. `browser-server.js` serves the reference on port 31337 for `browser_smoke.py`. See the root `VERIFICATION.md` for the native PostgreSQL 17.12 and real-browser results.
