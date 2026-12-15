import type { RoadmapProgress } from '@prisma/client';
import type { CFProblem } from './codeforces';
import type { RoadmapTopic } from '../config/roadmap';
import { practiceMatches } from './topicEvidence';

type TopicProgress = Pick<RoadmapProgress, 'topic' | 'targetRating' | 'attemptedCount' | 'solvedCount'>;
type Candidate = {
  problem: CFProblem;
  contestId: number;
  topic: TopicProgress;
  gap: number;
  score: number;
  hasFeedback: boolean;
  broad: RoadmapTopic[];
};

export interface RecommendationResult {
  title: string;
  url: string;
  rating?: number;
  tags: string[];
  topic: string;
  rationale: string;
  problemId: string;
}

function preferred(candidate: Candidate, current: Candidate): boolean {
  if (candidate.broad.length !== current.broad.length) return candidate.broad.length < current.broad.length;
  if ((candidate.problem.rating === undefined) !== (current.problem.rating === undefined))
    return candidate.problem.rating !== undefined;
  if (candidate.hasFeedback !== current.hasFeedback) return !candidate.hasFeedback;
  if (candidate.score !== current.score) return candidate.score > current.score;
  if (candidate.gap !== current.gap) return candidate.gap < current.gap;
  const rating = candidate.problem.rating ?? Infinity;
  const currentRating = current.problem.rating ?? Infinity;
  if (rating !== currentRating) return rating < currentRating;
  if (candidate.contestId !== current.contestId) {
    return candidate.contestId > current.contestId;
  }
  if (candidate.problem.index !== current.problem.index) {
    return candidate.problem.index < current.problem.index;
  }
  return candidate.topic.topic < current.topic.topic;
}

function explain({ problem, topic, gap }: Candidate): string {
  const history = topic.attemptedCount === 0
    ? `You have no verified attempts in ${topic.topic} yet.`
    : `You’ve solved ${topic.solvedCount} of ${topic.attemptedCount} attempted problems in ${topic.topic}.`;
  if (problem.rating === undefined) {
    return `${history} This problem is unrated, so its difficulty cannot be compared with your target.`;
  }
  const fit = gap === 0
    ? `It matches your ${topic.targetRating} target.`
    : `It’s rated ${problem.rating}, ${gap} points ${problem.rating < topic.targetRating ? 'below' : 'above'} your ${topic.targetRating} target.`;
  return `${history} ${fit}`;
}

export function generateTargetRecommendation(
  progress: TopicProgress[],
  allProblems: CFProblem[],
  solvedProblemIds: ReadonlySet<string>,
  feedbackProblemIds: ReadonlySet<string> = new Set(),
  required: RoadmapTopic[] = [],
): RecommendationResult | null {
  const profiles = new Map<string, { topic: TopicProgress; need: number }>();
  for (const topic of progress) {
    // One prior solve and one prior miss keep small histories close to neutral.
    const need = (Math.max(0, topic.attemptedCount - topic.solvedCount) + 1) / (topic.attemptedCount + 2);
    profiles.set(topic.topic, { topic, need });
  }

  let selection: Candidate | undefined;
  for (const problem of allProblems) {
    const contestId = problem.contestId;
    if (contestId === undefined || !Number.isSafeInteger(contestId) || contestId < 1 || contestId > 999_999_999 ||
        !/^[A-Z][A-Za-z0-9]{0,9}$/.test(problem.index)) continue;
    const problemId = `${contestId}${problem.index}`;
    if (solvedProblemIds.has(problemId)) continue;
    if (problem.rating !== undefined && !Number.isFinite(problem.rating)) continue;
    for (const match of practiceMatches(problem, required)) {
      const profile = profiles.get(match.topic);
      if (!profile) continue;
      const { topic, need } = profile;
      const gap = problem.rating === undefined ? 0 : Math.abs(problem.rating - topic.targetRating);
      const candidate: Candidate = {
        problem, contestId, topic, gap,
        broad: match.broad,
        score: 2 * need - gap / 200,
        hasFeedback: feedbackProblemIds.has(problemId),
      };
      if (!selection || preferred(candidate, selection)) selection = candidate;
    }
  }

  if (!selection) return null;
  const { problem, topic, contestId, broad } = selection;
  let rationale = explain(selection);
  if (required.length > 1) rationale += ' Selected topics: ' + required.join(', ') + '.';
  if (broad.length) rationale += ' Broad tag match only for ' + broad.join(', ') + '. The exact technique may differ.';
  return {
    title: problem.name,
    url: `https://codeforces.com/contest/${contestId}/problem/${problem.index}`,
    rating: problem.rating,
    tags: problem.tags ?? [],
    topic: topic.topic,
    rationale,
    problemId: `${contestId}${problem.index}`,
  };
}
