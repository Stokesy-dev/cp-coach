import type { RoadmapProgress } from '@prisma/client';
import type { CFProblem } from './codeforces';
import { roadmapTopics, topicToTags, type RoadmapTopic } from '../config/roadmap';

type TopicProgress = Pick<RoadmapProgress, 'topic' | 'targetRating' | 'attemptedCount' | 'solvedCount'>;
type Candidate = {
  problem: CFProblem;
  contestId: number;
  topic: TopicProgress;
  gap: number;
  score: number;
  hasFeedback: boolean;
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
    return `${history} The available problems are unrated, so this pick gives you practice in that topic.`;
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
  accepts?: (problem: CFProblem, topic: RoadmapTopic) => boolean,
): RecommendationResult | null {
  const profilesByTag = new Map<string, { topic: TopicProgress; need: number }[]>();
  for (const topic of progress) {
    if (!roadmapTopics.includes(topic.topic as RoadmapTopic)) continue;
    // One prior solve and one prior miss keep small histories close to neutral.
    const need = (Math.max(0, topic.attemptedCount - topic.solvedCount) + 1) / (topic.attemptedCount + 2);
    for (const tag of topicToTags[topic.topic as RoadmapTopic]) {
      const profiles = profilesByTag.get(tag) ?? [];
      profiles.push({ topic, need });
      profilesByTag.set(tag, profiles);
    }
  }

  let rated: Candidate | undefined;
  let unrated: Candidate | undefined;
  for (const problem of allProblems) {
    const contestId = problem.contestId;
    if (contestId === undefined || !Number.isSafeInteger(contestId) || contestId < 1 || contestId > 999_999_999 ||
        !/^[A-Z][A-Za-z0-9]{0,9}$/.test(problem.index)) continue;
    const problemId = `${contestId}${problem.index}`;
    if (solvedProblemIds.has(problemId)) continue;
    if (problem.rating !== undefined && !Number.isFinite(problem.rating)) continue;
    for (const tag of problem.tags ?? []) {
      for (const { topic, need } of profilesByTag.get(tag) ?? []) {
        if (accepts && !accepts(problem, topic.topic as RoadmapTopic)) continue;
        const gap = problem.rating === undefined ? 0 : Math.abs(problem.rating - topic.targetRating);
        const candidate: Candidate = {
          problem,
          contestId,
          topic,
          gap,
          score: 2 * need - gap / 200,
          hasFeedback: feedbackProblemIds.has(problemId),
        };
        if (problem.rating === undefined) {
          if (!unrated || preferred(candidate, unrated)) unrated = candidate;
        } else if (!rated || preferred(candidate, rated)) {
          rated = candidate;
        }
      }
    }
  }

  const selection = rated ?? unrated;
  if (!selection) return null;
  const { problem, topic, contestId } = selection;
  return {
    title: problem.name,
    url: `https://codeforces.com/contest/${contestId}/problem/${problem.index}`,
    rating: problem.rating,
    tags: problem.tags,
    topic: topic.topic,
    rationale: explain(selection),
    problemId: `${contestId}${problem.index}`,
  };
}
