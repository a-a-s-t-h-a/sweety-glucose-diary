# Sweety — glucose diary

**AI-assisted working reference draft for review and practice.** This implementation was generated with ChatGPT assistance; it is not an assertion of Aastha's independent authorship or a final submission. Review it, understand every route and query, make your own contributions, and disclose AI assistance to Kenpath before submitting. No real patient records or employer code are included.

Sweety is a small React, Express and PostgreSQL application for recording personal glucose measurements. It is a diary, not a diagnostic or medical-advice tool.

## Run locally

Requirements: Node.js 22+ and PostgreSQL (verified with native PostgreSQL 17.12 and PostgreSQL-engine integration tests using PGlite; see verification below). The example credentials are for a local demo only.

1. In a local PostgreSQL instance, create a role and database using an administrative connection:
   ```sql
   CREATE ROLE sweety LOGIN PASSWORD 'sweety_local';
   CREATE DATABASE sweety OWNER sweety;
   ```
2. Run these commands from the project directory:

   ```sh
   npm ci
   cp .env.example .env
   npm run db:init
   npm run db:seed    # optional, fictional example data
   npm run dev
   ```

3. Open http://localhost:5173. Register a new account, or sign in to the optional local demo as `demo@example.test` / `DemoSweety2026!`. The API listens on port 3001. Vite proxies API requests to keep client and server same-origin.
   
   If using Windows PowerShell, replace `cp .env.example .env` with `Copy-Item .env.example .env`. If you have a different local role/password/database, edit DATABASE_URL.

4. For a production-style build, run `npm run build`, then `npm start` and open http://localhost:3001. This serves the built React client and API from one origin. Before any real deployment, use HTTPS and set APP_ORIGIN and SECURE_COOKIES=true, set private database credentials, and **do not seed demo credentials**.

## Features and API

- Name/email/password registration, bcrypt hashing (cost 12), login and logout; server-managed sessions expire in seven days. Cookies are HTTP-only and SameSite=Lax; the server stores only SHA-256 hashes of random session tokens.
- Readings are scoped to authenticated user ID on both reads and writes. Each entry has a date, one of four slots, and integer glucose 40–600 mg/dL inclusive. The unique PostgreSQL constraint enforces one reading per user, date and slot, including concurrent requests.
- Add, edit, delete and list readings; clear validation/error feedback.
- Daily report shows each slot on selected date. Month-to-date includes the first day of the selected month through selected date inclusive. Previous month covers the entire preceding calendar month. Each report includes count, high, low, average to one decimal, and an empty state.
- Dates are calendar dates (not timestamps). Business-day timezone is APP_TIME_ZONE (default UTC, example Asia/Kolkata), and backend rejects future readings. Dates earlier than 1900 are rejected as a practical diary boundary.

| Method | Route | Purpose |
|---|---|---|
| POST | /api/register | Create account, start session |
| POST | /api/login | Start session |
| POST | /api/logout | Invalidate session |
| GET | /api/me | Current user, application date/timezone |
| GET | /api/readings | List user's readings |
| POST | /api/readings | Add reading |
| PUT | /api/readings/:id | Replace user's reading |
| DELETE | /api/readings/:id | Delete user's reading |
| GET | /api/reports?date=YYYY-MM-DD | Daily, MTD, previous month |

Example reading body:

```json
{"date":"2024-03-15","slot":"fasting","glucose":98}
```

Slots: fasting = Morning fasting, breakfast = After breakfast, lunch = After lunch, dinner = After dinner.

## Design and walkthrough

- `server/schema.sql`: three tables, foreign keys, database uniqueness and value constraints.
- `server/db.js`: real PostgreSQL connection pool and schema setup.
- `server/app.js`: Express routes, validation, session checks, parameterized queries, report aggregation.
- `server/dates.js`: timezone and calendar boundaries; date-only arithmetic uses UTC deliberately so machine-local DST cannot shift boundaries.
- `src/main.jsx`: login/register views, report cards, four-slot daily summary, reading form, editable history.
- `tests/api.test.js`: HTTP integration requests against an in-memory PostgreSQL engine (PGlite) using the same schema and application routes.

The report uses one parameterized query across the prior month and selected month, then filters and aggregates in JavaScript. This is easy to explain/test for a small diary. A production system with many years of data should aggregate in SQL and paginate history. Password length is restricted to bcrypt's 72-byte limit. Email is normalized to lowercase. The API returns 404 for another user's reading ID; it never reveals whether that reading exists.

## Verification

```sh
npm run build
npm test
```

Tests cover real HTTP responses, schema constraints, password hashing, duplicate registration, login/logout and expiration, auth, isolation, updates/deletion, concurrent duplicate slots, date and glucose boundaries, reports with leap and year transitions, and empty data. PGlite runs PostgreSQL compiled to WebAssembly; the live native PostgreSQL 17.12 server and its TCP connection were also verified on December 28, 2026. With the client built first, tests also verify the HTML entry point and bundled CSS/JS through HTTP. The optional browser smoke script (Python Playwright) can be run with `python -m playwright install chromium`, `node tests/browser-server.js` in one terminal and `python tests/browser_smoke.py` in another. On December 28, 2026, a Chromium headless browser test passed; screenshots in `screenshots/` are actual captures of the running AI-assisted reference app with fictional readings, not mockups. See VERIFICATION.md.

## Notes / intended next improvements

- Add rate limiting, email verification, password reset, account deletion/export and audit/privacy review before real-world use.
- Add database migrations (rather than create-if-not-exists initialization), production monitoring, pagination and SQL-side aggregation.
- Make timezone a user preference instead of a deployment-wide setting; refresh current date on long-lived sessions.
- Exercise browser accessibility with assistive technology and add automated UI tests in CI.
- This is not suitable for handling real health records without thorough security and privacy review.

## Candidate review checklist

Before submission, personally run the app, create two accounts, confirm access isolation, inspect the database constraints and demonstrate an attempted duplicate slot and future date. Explain why session-token hashes and parameterized queries are used, how month boundaries work (including January and February), and what you would improve. Make and test at least one substantive change you understand. For example, implement history pagination using SQL LIMIT/OFFSET with a validated page size and test that page 2 does not duplicate page 1; or add a login rate limiter with a regression test that blocks repeated attempts but permits a legitimate login after the cooldown. Be transparent about the scope of AI assistance.
