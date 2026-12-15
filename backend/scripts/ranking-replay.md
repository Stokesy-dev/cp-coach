# CPCoach ranking replay

The benchmark rebuilds a profile from public submission history strictly before each chronological cutoff at 25%, 50%, and 75% of the observed submissions. It holds out the next 20 submissions and filters the shared problem catalog to contests that had ended before the cutoff. Both selectors use the same pre-cutoff profile and solved set. This replay initializes ratings from submissions because private practice feedback is unavailable. Old-selector topic ties use roadmap order in the replay. Deployed row order was unspecified. It models the old selector's probabilities across its first eligible rating band and compares them with the deterministic ranker.

Topic overlap now requires a direct or curated match in a held-out solve. The legacy selector still considers every mapped tag when building its candidate pool.

## Historical run before the topic credit change

Snapshots were downloaded December 13, 2026. Four public histories were drawn from the returned prefix of Round 2195 rating changes, near ratings 950, 1150, 1350, and 1550. They contained 160, 59, 160, and 160 submissions. The current catalog is a proxy for historical availability. Tag revisions and earlier submissions outside the snapshots are unknown.

| Metric | Previous selector | Explainable score |
| --- | ---: | ---: |
| Replays with a recommendation | 12/12 | 12/12 |
| Topic overlaps with a held-out solve | 5/12 | 4/12 |
| Average absolute gap from chosen topic target | 0 | 0 |
| CPU selection median | 0.93 ms | 1.88 ms |
| CPU selection P95 | 1.01 ms | 2.74 ms |

Eight snapshots had at least one eligible held-out solve. Topic overlap among those was 5/8 before and 4/8 after. Every replay had over 10,000 available catalog problems, so the rating gap behavior is covered separately in tests. The old selector's expected exact future solves summed to 0.017 across 12 replays. The new top pick did not match an exact held-out solve. Few future attempts are observed across a large catalog, so these counts are descriptive and cannot establish coaching effectiveness. Selection timings measure 30 repetitions per replay on one local Mac. They exclude Codeforces I/O, profile construction, serialization, and the old model call. The new request path generates its own explanations. A separate local HTTP smoke check against public Codeforces measured 2.64 seconds with a cold problem catalog and cached submission history, then 8 ms with both caches warm. That check did not measure the old endpoint.

## Reproduce

Save the JSON responses from Codeforces' [official API](https://codeforces.com/apiHelp/methods). Use `problemset.problems` for the catalog, `contest.list?gym=false` for contest dates, and `user.status?handle=HANDLE&from=1&count=160` for each public history. Wait at least two seconds between requests.

Original profile order was Creeper_qwq, john_gunji, sebbisa, and Rakshit_1. Their recent history changes as they submit. Save the response files if you need to repeat the same run.

From `backend/`:

```sh
npm run --silent benchmark:ranking -- catalog.json contests.json profile-1.json profile-2.json profile-3.json profile-4.json > ranking-replay.json
```
