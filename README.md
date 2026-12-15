# CPCoach

CPCoach recommends an unsolved Codeforces problem based on a public handle’s submission history. Use **Coach picks** to let CPCoach choose a topic, or **Choose a topic** to practise specific techniques. The web app needs no account, database or AI key.

## Run locally

Use Node.js 24 and npm. Start each terminal at the repository root.

**Terminal 1 · Express backend**

```sh
cd backend
npm ci
npm run build
npm start
```

**Terminal 2 · React frontend**

```sh
cd frontend
npm ci
npm run dev -- --host localhost --port 5173 --strictPort
```

Open [localhost:5173](http://localhost:5173), enter a Codeforces handle and select **Start practising**. The backend listens on `http://localhost:5001` and needs internet access to fetch Codeforces data. The frontend remembers the most recent handle and offers up to five recent handles.

## Practise and review

1. **Choose a problem.** Pick from 16 [roadmap topics](backend/src/config/roadmap.ts). **Match any** accepts at least one selected topic. **Match all** requires separate evidence for each of up to three topics.
2. **Set difficulty and attempts.** Easy and Challenge shift the target by −200 and +200. A custom range stays within your chosen limits until you widen it. Filter for unattempted problems, previous attempts or all unsolved problems.
3. **Work through the problem.** Reveal hints one stage at a time, from Nudge to Technique to Approach. **Give me another** skips the current problem for this tab’s session.
4. **Report the outcome.** A report adjusts the primary topic’s personal target once per problem. The dashboard keeps half steps even though recommendations use rounded targets.
5. **Refresh Codeforces** after submitting. An accepted submission verifies a solve and clears that problem from revision. The dashboard also shows the latest contest with eligible attempts.

| Report | Target adjustment |
| --- | ---: |
| Solved independently | +100 |
| Used a hint | +50 |
| Read an editorial | 0 |
| Save for revision | −100 |

### What counts toward topic progress?

Both practice modes, explanations, verified history and replay use the same [topic evidence](backend/src/services/topicEvidence.ts). Direct tags and curated matches earn topic credit. A problem tagged `graphs` and `dp` can count toward both topics. The curated Linked List problem `1154E` gets no Heap credit from the generic `data structures` tag.

Broad matches are labelled fallbacks. They count in overall submission history and personal feedback still applies, but they add no topic attempts or solves. Backtracking currently has only broad matches. A topic without rated solves starts from the rounded overall solved rating average plus 100, or 900 without rated history.

### Practice profiles and privacy

- Each browser profile stores filters and reports by handle. People sharing that browser profile can see the same notes. The backend receives the handle, filters, targets and problem IDs for ranking.
- Valid edits save automatically. Unfinished edits stay out of saved and exported profiles. Leaving an unfinished custom range restores the last valid bounds.
- **Practice profile → Export JSON** saves a backup. Importing a valid file for the same handle replaces the profile after confirmation. Invalid imports leave it unchanged.
- If stored filters are invalid but the reports are valid, CPCoach keeps the reports, restores default filters and shows a notice. If saving fails, export before leaving.

## How ranking works

CPCoach excludes solved and session-skipped problems, then applies the attempt and rating filters. Direct and curated matches outrank broad matches, even when a broad match is closer in rating. Match all favours fewer broad matches and rounds 70% of the lowest target plus 30% of the mean to the nearest hundred.

At equal evidence strength, rated problems come first. Within each group, problems without prior feedback take precedence. The [ranking engine](backend/src/services/recommendationEngine.ts) then maximises this score, where misses are attempted problems minus solves.

```text
2 × (misses + 1) / (attempts + 2) − |rating − target| / 200
```

Ties favour a smaller gap, lower rating and newer contest ID. See the [glossary](GLOSSARY.md) and [chronological replay guide](backend/scripts/ranking-replay.md). To compare multi-topic targets, run `npx ts-node --transpile-only scripts/topic-replay.ts history.json` from `backend/` with a saved Codeforces `user.status` response containing multi-topic solves in the second half.

## Public routes and deployment

| Request | Result |
| --- | --- |
| `GET /practice/:handle` | Topic progress, solved IDs and latest contest summary |
| `GET /practice/:handle?refresh=1` | Refresh submission history before returning progress |
| `POST /practice/:handle` | One recommendation with its rationale, or 404 when no problem matches |

The [public server](backend/src/publicApp.ts) caches submissions for one minute and the problem catalog for 12 hours. Upstream requests start at least two seconds apart per backend process.

- **Backend** — Use `backend/` as the root, build with `npm ci && npm run build` and run `npm start`. Set `FRONTEND_URL` to the frontend origin (default `http://localhost:5173`). `PORT` defaults to `5001`.
- **Frontend** — Use `frontend/` as the root. Set `VITE_API_URL` to the backend origin without a trailing slash before running `npm ci && npm run build`. Publish `dist/`. Rewrite `/dashboard` to `/index.html` for direct visits, as in [vercel.json](frontend/vercel.json).

## Tests and retained code

After setup, run both suites from the repository root.

```sh
(cd frontend && npm test && npm run build)
(cd backend && npm run build && npm test -- --runInBand)
```

The old account and demo routes are separate from the public server. The PostgreSQL integration suite skips unless `TEST_PROGRESS_DATABASE_URL` is set. Use a disposable PostgreSQL 15 database and follow the [backend CI steps](.github/workflows/backend-tests.yml) to initialise and check its schema. The [upgrade script](backend/prisma/upgrades/001-verified-practice.sql) is for existing practice databases.

The original Python prototype lives in `src/` and has [separate CI](.github/workflows/tests.yml). To test it, install `requirements.txt` in a Python 3.11 virtual environment and run `python -m pytest tests/` from the repository root. The root `.env.example` applies only to this prototype.
