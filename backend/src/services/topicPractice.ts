import {
  roadmapTopics,
  topicToTags,
  type RoadmapTopic,
} from '../config/roadmap';
import type { CFProblem } from './codeforces';
import { generateTargetRecommendation } from './recommendationEngine';
import type { summarizePracticeHistory } from './practiceHistory';

const curated: Record<string, RoadmapTopic> = {
  '279B': 'Sliding Window',
  '339D': 'Segment Tree (basic)',
  '706D': 'Trie',
  '1154E': 'Linked List',
  '1353D': 'Heap',
  '343B': 'Stack & Queue',
};
const direct = new Set([
  'graphs',
  'shortest paths',
  'dp',
  'dsu',
  'binary search',
  'bitmasks',
  'hashing',
  'trees',
  'strings',
  'two pointers',
]);
export function confidence(problem: CFProblem, topic: RoadmapTopic) {
  const known = curated[`${problem.contestId}${problem.index}`];
  if (known === topic) return 2;
  const tags = topicToTags[topic].filter((tag) => problem.tags.includes(tag));
  if (!tags.length) return 0;
  if (
    [
      'Trie',
      'Segment Tree (basic)',
      'Sliding Window',
      'Heap',
      'Linked List',
      'Stack & Queue',
    ].includes(topic)
  ) {
    return known ? 0 : 1;
  }
  return tags.some((tag) => direct.has(tag)) ? 2 : 1;
}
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
    const id = `${p.contestId}${p.index}`;
    if (excluded.has(id) || !p.tags?.length) return false;
    if (
      attempt !== 'any' &&
      history.attemptedProblemIds.has(id) !== (attempt === 'retry')
    )
      return false;
    if (
      difficulty === 'custom' &&
      !(p.rating >= filters.min && p.rating <= filters.max)
    )
      return false;
    if (!all) return true;
    // A generic tag such as data structures cannot establish two techniques.
    const distinct = (remaining: RoadmapTopic[], tags: string[]): boolean => {
      const [topic, ...rest] = remaining;
      if (!topic) return true;
      if (!confidence(p, topic)) return false;
      return tags.some(
        (tag) =>
          topicToTags[topic].includes(tag) &&
          distinct(
            rest,
            tags.filter((t) => t !== tag),
          ),
      );
    };
    return distinct(topics, p.tags);
  });
  const feedback = new Set(reported);
  for (const threshold of topics.length ? [2, 1] : [1]) {
    const pool =
      all && threshold === 2
        ? candidates.filter((p) => topics.every((t) => confidence(p, t) === 2))
        : candidates;
    const pick = generateTargetRecommendation(
      progress,
      pool,
      excluded,
      feedback,
      (problem, topic) =>
        !topics.length || confidence(problem, topic) >= threshold,
    );
    if (!pick) continue;
    const problem = candidates.find(
      (p) => `${p.contestId}${p.index}` === pick.problemId,
    )!;
    const matched = topics.filter(
      (t) => confidence(problem, t) > 0 && (all || t === pick.topic),
    );
    const broad = matched.filter((t) => confidence(problem, t) === 1);
    if (all && matched.length > 1)
      pick.rationale += ' Selected topics: ' + matched.join(', ') + '.';
    if (broad.length)
      pick.rationale +=
        ' Broad tag match only for ' +
        broad.join(', ') +
        '. The exact technique may differ.';
    return pick;
  }
  return null;
}
