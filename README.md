# CPCoach

Enter a public Codeforces handle and choose **Coach picks** or **Choose a topic**. The dashboard loads submission history on entry. Use **Refresh Codeforces** after submitting. Anyone can explore a public handle.

Each browser stores its own profiles by handle. People sharing a browser profile can see each other's local notes. Export JSON before clearing site data or changing devices. Import replaces the selected handle's profile after confirmation. The API receives the handle, filters, targets and problem IDs for ranking. Existing account records stay separate from public handle lookups.

### Practice

Pick any of 16 topics, or require up to three together. Both Coach picks and Choose a topic prefer direct and curated matches, even over a closer rating. Match all needs separate evidence for each topic. Broad tag matches are labeled fallbacks. Select unattempted, previously attempted or all unsolved problems. Custom limits are strict until you widen them. Easy and Challenge shift the target by 200. Give me another skips a problem for the current session.

An independent solve adds 100, a hint adds 50, an editorial adds zero, and saving a failed attempt for revision subtracts 100 from the primary topic. The browser counts each report once per problem and keeps half steps. Only accepted Codeforces submissions count as verified solves.

Only direct and curated matches contribute to topic attempts and solves. For example, the curated Linked List problem 1154E does not give Heap credit just because it carries the data structures tag. A broad match still counts in overall history and personal difficulty feedback still applies. Topics without rated solves start from the overall solved rating average plus 100 after rounding, or 900 without rated history.

For Match All, round 70% of the lowest target plus 30% of the mean to the nearest hundred. Before the topic credit change, a chronological replay of four public histories found 18 first accepted multi-topic problems in the second halves. Mean absolute rating errors were 278 for the lowest target, 306 for the rounded mean and 283 for the weighted target. This small sample measures proximity to solved ratings. It cannot establish learning gains. Run `npx ts-node --transpile-only scripts/topic-replay.ts history1.json history2.json` from `backend` with saved Codeforces user.status responses.

### Local setup

Use Node.js 24 as configured in CI. Run these commands in one terminal from the repository root.

```bash
cd backend
npm ci
npm run build
FRONTEND_URL=http://localhost:5173 PORT=5001 npm start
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

### Deployment

Use `backend` as the service root with `npm install && npm run build` and `npm start`. Set FRONTEND_URL to the frontend origin and VITE_API_URL to the backend origin. The public server exposes GET and POST on `/practice/:handle`. It runs without a database or account secret. The former account API is retained offline for migration and regression tests. Its schema check is available with `npm run db:check` when using an existing database.

## How recommendations are ranked

CPCoach excludes solved problems using the available Codeforces submission snapshot. Candidate topics use verified solve and attempt counts from that same snapshot and retain the learner's saved difficulty target.

For each eligible problem and topic, the score is `2 × (misses + 1) / (attempts + 2) − |rating − target| / 200`. Adding one prior solve and one prior miss keeps small histories from producing extreme scores. A rated problem can win across topics, especially when a weaker topic has a large rating gap. For Match all, fewer broad matches win first. At equal evidence strength, rated problems take priority over unrated problems. Within either group, problems without feedback take priority over problems that already received feedback for the linked handle. Ties favor a smaller gap, a lower rating, then a more recent contest ID. The explanation shows the learner's verified topic history and the problem's distance from the target.

The TypeScript API generates explanations locally. Codeforces requests share a two-second start interval inside each backend process. Cached requests skip the queue. Concurrent cache misses for the same catalog or normal history fetch share a request.

For the chronological benchmark, see [the ranking replay](backend/scripts/ranking-replay.md).

## Test

From the repository root:

```bash
(cd backend && npm ci && npm run build && npm test -- --runInBand)
(cd frontend && npm ci && npm test && npm run build)
```
