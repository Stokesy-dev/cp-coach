# CPCoach

CPCoach turns Codeforces practice into a roadmap. It identifies the topic with the weakest solve rate, recommends a problem near the target rating, and adjusts difficulty after feedback.

## Try the guest demo locally

Open the landing page and select **Try Demo**, or go straight to [`/demo`](http://localhost:5173/demo). The demo loads labeled sample practice history and a recommendation at **1500** from the Express backend. **Simulate pass** raises the target to **1600**. **Simulate fail** lowers it to **1400**. **Reset sample** returns to the same starting point. If a request fails, **Retry** repeats that request.

The guest endpoints use the same weakness scoring, rating-band search and feedback rules as signed-in recommendations. They use an in-memory sample catalog and a rule-based explanation. Each simulation starts from the sample's original target. The guest flow requires no database, account, Codeforces requests or LLM credentials.

### Local setup

Use Node.js 24 as configured in CI. Run these commands in one terminal from the repository root.

```bash
cd backend
npm ci
npm run build
JWT_SECRET="$(openssl rand -hex 32)" FRONTEND_URL=http://localhost:5173 PORT=5001 npm start
```

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
VITE_API_URL=http://localhost:5001 npm run dev -- --host localhost --port 5173 --strictPort
```

To check direct routing against a production build locally, stop the dev server and run the following from `frontend/`.

```bash
VITE_API_URL=http://localhost:5001 npm run build
npm run preview -- --host localhost --port 5173 --strictPort
```

### Signed-in development

Use a newly created database on a PostgreSQL instance you control. Configure `DATABASE_URL` in `backend/.env` with that database's URL. With a fresh database selected, initialize its schema explicitly.

```bash
cd backend
npx prisma db push
```

Restart the API and use the landing page to create an account. The signed-in flow can link a Codeforces handle, build a personal roadmap, and persist feedback. The backend build generates Prisma's client and compiles TypeScript. Database setup is a separate command.

### Upgrade an existing database

The progress update adds a nullable sync timestamp and a feedback table. Verify that `DATABASE_URL` points to the intended existing database, then run the upgrade from `backend/` before starting the new backend. The upgrade can be rerun and preserves existing accounts and progress.

```bash
npx prisma db execute --schema prisma/schema.prisma --file prisma/upgrades/001-verified-practice.sql
```

Refresh Codeforces from the dashboard to rebuild historical counts for existing accounts. Deploy the frontend and backend together so feedback includes the linked Codeforces handle. Existing ratings stay in place on same-handle refreshes. Linking a different handle initializes the roadmap targets from that handle’s history.

### Backend deployment on Render

Set the service root to `backend` and use this build command with the service's existing `DATABASE_URL`.

```bash
npm install && npm run build && npm run db:check
```

The schema check reads the database and fails the build when Prisma detects a difference. Apply the reviewed upgrade for the release to the intended database, then retry the deploy. The check also reports additional columns and tables that differ from the Prisma schema.

### Live roadmap in the signed-in dashboard

Open the dashboard in two tabs for the same account and wait for **Live sync connected** in both. In one tab, request a recommendation and mark it solved or failed. Both tabs show the updated topic rating. Use **Refresh Codeforces** to update verified counts. Each accepted problem counts once, even if it has multiple accepted submissions. Feedback adjusts the target once per problem and topic for the linked handle. Assistance is optional and reported by the learner.

The practice workspace reveals a nudge, technique, and approach using the recommended problem’s tags. The prompts are available without a model service. Use them outside active contests. The review column displays Codeforces solve counts, optional help reports, the latest contest’s attempted problems, and a revision queue drawn from saved feedback.

The dashboard opens a WebSocket at `/api/roadmap/live` on the Express server and authenticates with the account JWT in its first message. Feedback and handle changes still go through the HTTP API. After saving a change, the server notifies that account's connected tabs, which reload the latest roadmap. Reconnecting also reloads the roadmap to recover missed events. For hosted use, set `FRONTEND_URL` to the dashboard's exact origin and route WebSocket upgrades to the same backend as the HTTP API. Connections are tracked in memory on a single backend instance.

## Architecture

```text
Browser / React
    ├── Guest /api/demo → Express → recommendation engine → sample catalog
    └── Account /api     → Express → JWT middleware → Prisma → PostgreSQL
                                  └── recommendations → same engine
                                                        ├── Codeforces data
                                                        └── deterministic rating and topic explanation
```

The public demo uses a dedicated router and an HTTP client without the authenticated client's token interceptor. The Vercel frontend config maps direct visits to `/demo` to the React entry point.

## How recommendations are ranked

CPCoach excludes solved problems using the available Codeforces submission snapshot. Candidate topics use verified solve and attempt counts from that same snapshot and retain the learner's saved difficulty target.

For each eligible problem and topic, the score is `2 × (misses + 1) / (attempts + 2) − |rating − target| / 200`. Adding one prior solve and one prior miss keeps small histories from producing extreme scores. A rated problem can win across topics, especially when a weaker topic has a large rating gap. Unrated problems are considered when no rated match is available. Within either group, problems without feedback take priority over problems that already received feedback for the linked handle. Ties favor a smaller gap, a lower rating, then a more recent contest ID. The explanation shows the learner's verified topic history and the problem's distance from the target.

The TypeScript API and guest demo use the same selector and generate explanations locally. Codeforces requests share a two-second start interval inside each backend process. Cached requests skip the queue. Concurrent cache misses for the same catalog or normal history fetch share a request.

For the chronological benchmark, see [the ranking replay](backend/scripts/ranking-replay.md).

## Test

From the repository root:

```bash
(cd backend && npm ci && npm run build && npm test -- --runInBand)
(cd frontend && npm ci && npm test && npm run build)
```

The tests cover the real guest recommendation engine, both rating changes, a fresh demo's baseline, invalid input, protected API routes, the landing page CTA, direct guest routing, and retry behavior. For a browser check, open [`/demo`](http://localhost:5173/demo) in a signed-out window, try both outcomes with a reset in between, and confirm that `/dashboard`, `/settings`, and `/link-handle` redirect to sign-in.
