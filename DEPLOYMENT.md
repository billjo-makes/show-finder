# Deploying Show Finder to the Open Web (Free Tier)

**Status: Render + Neon chosen, on hold. Nothing here has been implemented yet.** Research last updated 2026-11-01. Free-tier limits change, so recheck them before starting.

This app currently runs locally/on your LAN: SQLite on disk, a CORS rule that trusts any origin on port 5173, and an auth cookie (`sameSite: "lax"`) that assumes client and server share a host closely enough (same host, different port) for the cookie to ride along. A few real code changes are needed before it can run on the public web.

## Chosen setup

| Piece | Host | Why |
|---|---|---|
| Client + server | One **Render** free web service | Express serves both the API and the built client, so the browser only ever talks to one domain |
| Database | **Neon** free Postgres | Render's disk is ephemeral, so the SQLite file would be lost on every redeploy, restart or spin-down |

Serving everything from one domain keeps the auth cookie first-party. The `sameSite: "lax"` setting can stay as it is.

## Options ruled out

- **GitHub Pages (`github.io`)** — static files only. It can't keep the TMDB/OMDb keys private, handle logins or reach a database. It could host just the client, but that creates the cross-site problem below.
- **Client and API on separate domains, called directly** (e.g. Vercel → Render) — this was the original plan in this doc. Safari [blocks third-party cookies by default](https://webkit.org/tracking-prevention/), and `sameSite: "none"` doesn't get around that, so login would fail on iPhone.
- **Render's free Postgres** — [expires 30 days after creation](https://render.com/docs/free).
- **Fly.io** — reportedly [no free allowance for new customers since October 2024](https://temps.sh/blog/fly-io-pricing-2026). Not confirmed on Fly's own pricing page.

## Vercel, if needed later

Vercel was never rejected outright. It works if a [rewrite](https://vercel.com/docs/rewrites) forwards `/api/*` to Render, so the browser still sees one domain. That costs a second service to manage, but the page would load instantly while Render wakes up, so it's the fix if the wake-up delay becomes annoying. It can be added later without redoing anything.

Running the Express API on Vercel as well might avoid the long wake-up entirely, but that hasn't been checked against this app and Prisma.

## Required code changes (in order)

1. **Swap SQLite → Postgres**
   - `server/prisma/schema.prisma`: change `provider = "sqlite"` to `provider = "postgresql"`.
   - The existing migrations **won't** apply to Postgres. `migration_lock.toml` is locked to `sqlite`, and the SQL uses `PRAGMA` and `DATETIME`. Replace them with a fresh Postgres baseline migration.
   - Prisma supports one provider at a time, so local dev moves to Postgres too. A second free Neon database is the simplest way to do that.
   - **Open decision:** keep the existing data in `server/prisma/dev.db` (needs a one-time copy into Postgres), or start the hosted app empty.

2. **Serve the client from Express**
   - `server/src/app.ts` needs static file serving for `client/dist`, plus a fallback to `index.html` so `BrowserRouter` routes work on refresh. Neither exists today. The `/api` routes must take priority over the fallback.

3. **Use same-origin API calls**
   - Build the client with `VITE_API_URL=""`. The `??` in `client/src/api/client.ts` keeps an empty string, so API calls become relative. Leaving the variable unset would fall back to the LAN behavior (port 4000), which won't work in production.

4. **Tighten CORS**
   - `server/src/app.ts` — the origin check allows any origin whose port matches `CLIENT_URL`'s port. Once deployed, HTTPS origins all have the same empty port value, so that check would allow every HTTPS site.
   - Replace with an exact-origin allowlist (`CLIENT_URL`, plus `http://localhost:5173` for local dev). LAN testing by IP would need its own handling.

5. **Env vars to set on Render**
   - `TMDB_API_KEY`, `JWT_SECRET` (generate a fresh strong value — don't reuse the local dev one), `DATABASE_URL` (from Neon), `CLIENT_URL` (the Render URL), `NODE_ENV=production`, and optionally `OMDB_API_KEY`. `PORT` is injected by Render.
   - `VITE_API_URL=""` must be available at build time.

## Deploy steps

1. Create Render and Neon accounts (needs doing by the account owner). Neither should need a card for the free tier, but check at signup.
2. Provision Neon Postgres, apply the baseline migration with `prisma migrate deploy`, and note the connection string.
3. Create the Render web service from github.com/billjo-makes/show-finder:
   - Root/working directory: repo root (pnpm workspace needs the root `pnpm-workspace.yaml`)
   - Build command: `pnpm install && pnpm build` (builds shared → server → client). Untested: `NODE_ENV=production` may make `pnpm install` skip the dev dependencies the build needs. If so, use `pnpm install --prod=false`.
   - Start command: `pnpm --filter server start` (runs `node dist/index.js`)
   - Set the env vars from above.
4. Once the service has its final URL, set `CLIENT_URL` to it and redeploy.

## Known free-tier caveats

- **Render** ([docs](https://render.com/docs/free)) — spins down after 15 minutes idle, and the next visit takes about a minute to wake it. 750 free instance hours per month across the workspace; if they run out, free services are suspended until the next month. Sleeping services don't use hours.
- **Neon** ([FAQ](https://neon.com/faqs/managed-postgres-databases-free-tier)) — 0.5 GB storage and 100 compute hours per project per month. Compute scales to zero when idle and suspends if the monthly limit is reached.
- **TMDB** — has its own rate limits. Fine for personal use, but something to be aware of if this ever gets real traffic.

## Verification (once implemented)

1. Confirm `prisma migrate deploy` succeeded against Neon (check tables exist).
2. Register an account on the deployed URL; confirm the auth cookie is set and `/api/auth/me` succeeds.
3. Rate a few titles, confirm `/for-you` reflects them — same flow already verified locally, just against the hosted stack.
4. Refresh on a deep link such as `/for-you` to confirm the `index.html` fallback works.
5. On a phone on cellular data, log in with Safari. This proves the app is truly public and that the cookie works on iOS.

## Native iPhone app

Hosting comes first. The native app needs extra auth work on top of this setup — see `IOS_APP.md`.
