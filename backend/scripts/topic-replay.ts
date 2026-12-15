import { readFileSync } from 'node:fs';
import { creditedTopics } from '../src/services/topicEvidence';
import { summarizePracticeHistory } from '../src/services/practiceHistory';
import { combinedTarget } from '../src/services/topicPractice';
import type { CFSubmission } from '../src/services/codeforces';

const errors = { weakest: 0, average: 0, adaptive: 0 };
let cases = 0;
for (const file of process.argv.slice(2)) {
  const history: CFSubmission[] = JSON.parse(readFileSync(file, 'utf8')).result;
  history.sort((a, b) => a.creationTimeSeconds - b.creationTimeSeconds);
  const seen = new Set<string>();
  for (const [i, submission] of history.entries()) {
    const p = submission.problem;
    if (submission.verdict !== 'OK' || !p.rating || !p.contestId) continue;
    const id = p.contestId + p.index;
    if (seen.has(id)) continue;
    seen.add(id);
    if (i < history.length / 2) continue;
    const prior = history
      .slice(0, i)
      .filter((s) => s.creationTimeSeconds < submission.creationTimeSeconds);
    const credited = creditedTopics(p);
    if (credited.size < 2 || credited.size > 3) continue;
    const topics = summarizePracticeHistory(prior).progress.filter((row) =>
      credited.has(row.topic),
    );
    const values = topics.map((t) => t.targetRating);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    errors.weakest += Math.abs(p.rating - Math.min(...values));
    errors.average += Math.abs(p.rating - Math.round(mean / 100) * 100);
    errors.adaptive += Math.abs(p.rating - combinedTarget(values));
    cases++;
  }
}
if (!cases) throw Error('No held-out multi-topic solves');
console.log({
  cases,
  meanAbsoluteRatingError: Object.fromEntries(
    Object.entries(errors).map(([k, v]) => [k, v / cases]),
  ),
});
