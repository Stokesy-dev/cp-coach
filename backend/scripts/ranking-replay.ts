import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { topicTags } from '../src/config/roadmap';
import type { CFProblem, CFSubmission } from '../src/services/codeforces';
import { creditedTopics } from '../src/services/topicEvidence';
import { summarizePracticeHistory } from '../src/services/practiceHistory';
import { getRatingBands } from '../src/services/rating';
import { generateTargetRecommendation } from '../src/services/recommendationEngine';
import { calculateWeaknessScore } from '../src/services/weakness';

type Contest = { id: number; phase: string; startTimeSeconds?: number; durationSeconds: number };
type Profile = ReturnType<typeof summarizePracticeHistory>['progress'];
const id = (problem: CFProblem) => `${problem.contestId}${problem.index}`;

function readResult<T>(file: string): T {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data.status !== 'OK') throw new Error(`Invalid Codeforces snapshot: ${file}`);
  return data.result as T;
}

function legacyPool(progress: Profile, problems: CFProblem[], solved: ReadonlySet<string>) {
  const weakest = [...progress].sort((a, b) =>
    calculateWeaknessScore(b.attemptedCount, b.solvedCount) -
    calculateWeaknessScore(a.attemptedCount, a.solvedCount))[0]!;
  // The legacy baseline deliberately treats all mapped tags alike.
  const tags = Object.keys(topicTags[weakest.topic]);
  const candidates = problems.filter(p => !solved.has(id(p)) && p.tags.some(tag => tags.includes(tag)));
  for (const band of getRatingBands(weakest.targetRating)) {
    const bucket = candidates.filter(p => p.rating !== undefined && p.rating >= band.min && p.rating <= band.max);
    if (bucket.length) return { pool: bucket, topic: weakest.topic, target: weakest.targetRating };
  }
  return { pool: candidates, topic: weakest.topic, target: weakest.targetRating };
}

const [catalogFile, contestsFile, ...histories] = process.argv.slice(2);
if (!catalogFile || !contestsFile || histories.length === 0) {
  throw new Error('Usage: npm run benchmark:ranking -- catalog.json contests.json history.json [more history files]');
}
const { problems } = readResult<{ problems: CFProblem[] }>(catalogFile);
const contestEnds = new Map(readResult<Contest[]>(contestsFile)
  .filter(c => c.phase === 'FINISHED' && c.startTimeSeconds !== undefined)
  .map(c => [c.id, c.startTimeSeconds! + c.durationSeconds]));
const cases = [];
const timings = { legacy: [] as number[], current: [] as number[] };

for (const [profileIndex, file] of histories.entries()) {
  const history = readResult<CFSubmission[]>(file).sort((a, b) => a.creationTimeSeconds - b.creationTimeSeconds);
  for (const fraction of [0.25, 0.5, 0.75]) {
    const cutoff = history[Math.floor(history.length * fraction)]?.creationTimeSeconds;
    if (cutoff === undefined) continue;
    const train = history.filter(s => s.creationTimeSeconds < cutoff);
    const holdout = history.filter(s => s.creationTimeSeconds >= cutoff).slice(0, 20);
    if (!train.length || !holdout.length) continue;
    const catalog = problems.filter(p => p.contestId && (contestEnds.get(p.contestId) ?? Infinity) < cutoff);
    const { progress, solvedProblemIds } = summarizePracticeHistory(train);
    const available = new Set(catalog.map(id).filter(key => !solvedProblemIds.has(key)));
    const accepted = holdout.filter(s => s.verdict === 'OK' && available.has(id(s.problem)));
    const futureSolves = new Set(accepted.map(s => id(s.problem)));
    const futureTopics = new Set<string>(accepted.flatMap(s => [...creditedTopics(s.problem)]));
    const topicHit = (topic: string) => futureTopics.has(topic);
    const legacy = legacyPool(progress, catalog, solvedProblemIds);
    const result = generateTargetRecommendation(progress, catalog, solvedProblemIds);
    const target = progress.find(row => row.topic === result?.topic)?.targetRating;
    const legacyRated = legacy.pool.filter(p => p.rating !== undefined);
    for (let repetition = 0; repetition < 30; repetition++) {
      const start = performance.now();
      legacyPool(progress, catalog, solvedProblemIds);
      const middle = performance.now();
      generateTargetRecommendation(progress, catalog, solvedProblemIds);
      timings.legacy.push(middle - start);
      timings.current.push(performance.now() - middle);
    }
    cases.push({
      profile: profileIndex + 1, cutoff: new Date(cutoff * 1000).toISOString(),
      trainingSubmissions: train.length, heldOutSubmissions: holdout.length,
      catalogSize: catalog.length, futureSolves: futureSolves.size,
      legacy: {
        topic: legacy.topic, poolSize: legacy.pool.length,
        futureSolveProbability: legacy.pool.length ? legacy.pool.filter(p => futureSolves.has(id(p))).length / legacy.pool.length : 0,
        topicHit: legacy.pool.length > 0 && topicHit(legacy.topic),
        gap: legacyRated.length ? legacyRated.reduce((sum, p) => sum + Math.abs(p.rating! - legacy.target), 0) / legacyRated.length : null,
      },
      current: result && {
        topic: result.topic, problemId: result.problemId,
        futureSolveHit: futureSolves.has(result.problemId), topicHit: topicHit(result.topic),
        gap: result.rating !== undefined && target !== undefined ? Math.abs(result.rating - target) : null,
      },
    });
  }
}
function latency(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const percentile = (p: number) => sorted[Math.ceil(sorted.length * p) - 1];
  return { n: values.length, medianMs: percentile(0.5), p95Ms: percentile(0.95) };
}
console.log(JSON.stringify({ cases, selectionLatency: { legacy: latency(timings.legacy), current: latency(timings.current) } }, null, 2));
