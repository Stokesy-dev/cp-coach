import { roadmapTopics, type RoadmapTopic } from '../config/roadmap';
import type { CFProblem } from './codeforces';
import { generateTargetRecommendation } from './recommendationEngine';
import type { summarizePracticeHistory } from './practiceHistory';

export function combinedTarget(values: number[]) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return Math.round((7 * Math.min(...values) + 3 * mean) / 1000) * 100;
}

type Options = {
  topics: RoadmapTopic[];
  match: string;
  attempt: string;
  difficulty: string;
  min?: number;
  max?: number;
  targets: Record<string, number>;
  seen: string[];
  reported: string[];
};
export function options(input: unknown): Options | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const data = {
    topics: [],
    match: 'any',
    attempt: 'any',
    difficulty: 'recommended',
    targets: {},
    seen: [],
    reported: [],
    ...input,
  } as Options;
  const {
    topics,
    match,
    attempt,
    difficulty,
    min,
    max,
    targets,
    seen,
    reported,
  } = data;
  const rating = (n: number) => Number.isInteger(n) && n >= 800 && n <= 4000;
  if (
    !Array.isArray(topics) ||
    topics.some((t) => !roadmapTopics.includes(t)) ||
    new Set(topics).size !== topics.length ||
    !['any', 'all'].includes(match) ||
    (match === 'all' && (!topics.length || topics.length > 3)) ||
    !['any', 'new', 'retry'].includes(attempt) ||
    !['easy', 'recommended', 'challenge', 'custom'].includes(difficulty) ||
    (difficulty === 'custom' && (!rating(min) || !rating(max) || min > max)) ||
    !targets ||
    typeof targets !== 'object' ||
    Array.isArray(targets) ||
    !Object.values(targets).every(rating) ||
    ![seen, reported].every(
      (list) =>
        Array.isArray(list) && list.every((id) => typeof id === 'string'),
    )
  )
    return null;
  return data;
}

export function recommend(
  history: ReturnType<typeof summarizePracticeHistory>,
  problems: CFProblem[],
  filters: Options,
) {
  const { topics, match, attempt, difficulty, targets, seen, reported } =
    filters;
  const all = match === 'all';
  const chosen = history.progress.filter(
    (row) => !topics.length || topics.includes(row.topic),
  );
  const ratings = chosen.map((row) => targets[row.topic] ?? row.targetRating);
  const shared = combinedTarget(ratings);
  const offset =
    difficulty === 'easy' ? -200 : difficulty === 'challenge' ? 200 : 0;
  const progress = chosen.map((row, i) => ({
    ...row,
    targetRating: Math.max(
      800,
      Math.round((all ? shared : ratings[i]) / 100) * 100 + offset,
    ),
  }));
  const excluded = new Set([...history.solvedProblemIds, ...seen]);
  const candidates = problems.filter((p) => {
    if (
      attempt !== 'any' &&
      history.attemptedProblemIds.has(`${p.contestId}${p.index}`) !==
        (attempt === 'retry')
    )
      return false;
    if (
      difficulty === 'custom' &&
      !(p.rating >= filters.min && p.rating <= filters.max)
    )
      return false;
    return true;
  });
  return generateTargetRecommendation(
    progress,
    candidates,
    excluded,
    new Set(reported),
    all ? topics : [],
  );
}
