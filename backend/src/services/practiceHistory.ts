import { roadmapTopics } from '../config/roadmap';
import { creditedTopics } from './topicEvidence';
import type { CFSubmission } from './codeforces';
import { calculateInitialTargetRating } from './rating';

type Problem = CFSubmission['problem'];

function isCompletedAttempt(verdict: string | undefined): boolean {
  return !!verdict && !['SKIPPED', 'TESTING', 'SUBMITTED'].includes(verdict);
}
export function summarizePracticeHistory(submissions: CFSubmission[]) {
  const byProblem = new Map<string, { problem: Problem; solved: boolean }>();
  const submissionIds = new Set<number>();
  for (const { id, problem, verdict } of submissions) {
    if (!isCompletedAttempt(verdict) ||
        !problem.contestId || !problem.index || submissionIds.has(id)) continue;
    submissionIds.add(id);
    const key = `${problem.contestId}${problem.index}`;
    const previous = byProblem.get(key);
    if (!previous || (verdict === 'OK' && !previous.solved)) {
      byProblem.set(key, { problem, solved: verdict === 'OK' });
    }
  }
  const problems = [...byProblem.values()].map(entry => ({
    ...entry, topics: creditedTopics(entry.problem),
  }));
  const solvedRatings = problems.flatMap(({ problem, solved }) =>
    solved && problem.rating != null ? [problem.rating] : []);
  const progress = roadmapTopics.map(topic => {
    const attempted = problems.filter(({ topics }) => topics.has(topic));
    const solved = attempted.filter(problem => problem.solved);
    const ratings = solved.flatMap(({ problem }) => problem.rating == null ? [] : [problem.rating]);
    return {
      topic,
      attemptedCount: attempted.length,
      solvedCount: solved.length,
      targetRating: calculateInitialTargetRating(ratings, solvedRatings),
    };
  });
  return {
    progress,
    attemptedProblemIds: new Set(byProblem.keys()),
    solvedProblemIds: new Set([...byProblem].flatMap(([id, entry]) => entry.solved ? [id] : [])),
  };
}

export function summarizeLatestContest(submissions: CFSubmission[]) {
  const eligible = submissions.filter(({ author, contestId, problem, verdict }) =>
    author?.participantType === 'CONTESTANT' && typeof contestId === 'number' && Number.isSafeInteger(contestId) && contestId > 0 &&
    Boolean(problem?.index) && isCompletedAttempt(verdict));
  const latest = eligible.reduce<CFSubmission | undefined>((current, submission) =>
    !current || submission.creationTimeSeconds > current.creationTimeSeconds ? submission : current, undefined);
  if (!latest?.contestId) return null;

  const attempted = new Set<string>();
  const solved = new Set<string>();
  for (const { contestId, problem, verdict } of eligible) {
    if (contestId !== latest.contestId) continue;
    attempted.add(problem.index);
    if (verdict === 'OK') solved.add(problem.index);
  }
  return {
    contestId: latest.contestId,
    url: `https://codeforces.com/contest/${latest.contestId}`,
    solvedCount: solved.size,
    attemptedCount: attempted.size,
  };
}
