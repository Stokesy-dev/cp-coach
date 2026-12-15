import { roadmapTopics, topicTags, type RoadmapTopic } from '../config/roadmap';
import type { CFProblem } from './codeforces';

const curated: Record<string, RoadmapTopic> = {
  '279B': 'Sliding Window',
  '339D': 'Segment Tree (basic)',
  '706D': 'Trie',
  '1154E': 'Linked List',
  '1353D': 'Heap',
  '343B': 'Stack & Queue',
};

type Problem = Pick<CFProblem, 'contestId' | 'index' | 'tags'>;
type Evidence = {
  topic: RoadmapTopic;
  kind: 'curated' | 'direct' | 'broad';
  tag?: string;
};
const byTag = new Map<string, Evidence[]>();
for (const topic of roadmapTopics) {
  for (const [tag, kind] of Object.entries(topicTags[topic])) {
    const matches = byTag.get(tag) ?? [];
    matches.push({ topic, tag, kind });
    byTag.set(tag, matches);
  }
}

function evidence(problem: Problem) {
  const known = curated[`${problem.contestId}${problem.index}`];
  const matches: Evidence[] = known ? [{ topic: known, kind: 'curated' }] : [];
  for (const tag of problem.tags ?? []) {
    for (const match of byTag.get(tag) ?? []) {
      // Curation resolves ambiguity for the shared tag. Other tags still apply.
      if (
        known &&
        match.kind === 'broad' &&
        Object.hasOwn(topicTags[known], tag)
      )
        continue;
      matches.push(match);
    }
  }
  return matches;
}

export function creditedTopics(problem: Problem): Set<RoadmapTopic> {
  const topics = new Set<RoadmapTopic>();
  for (const match of evidence(problem)) {
    if (match.kind !== 'broad') topics.add(match.topic);
  }
  return topics;
}

// Match all has at most three topics. Try distinct assignments so the
// explanation labels the tags actually used, even when several overlap.
function distinct(
  matches: Evidence[],
  required: RoadmapTopic[],
  used: Evidence[] = [],
): Evidence[] | null {
  if (used.length === required.length) return used;
  let best: Evidence[] | null = null;
  for (const match of matches) {
    if (
      match.topic !== required[used.length] ||
      used.some((m) => m.tag === match.tag)
    )
      continue;
    const result = distinct(matches, required, [...used, match]);
    if (!result) continue;
    if (!best || broadCount(result) < broadCount(best)) best = result;
    if (broadCount(best) === 0) break;
  }
  return best;
}

function broadCount(matches: Evidence[]) {
  return matches.filter((m) => m.kind === 'broad').length;
}

type TopicMatch = { topic: RoadmapTopic; broad: RoadmapTopic[] };

export function practiceMatches(
  problem: Problem,
  required: RoadmapTopic[],
): TopicMatch[] {
  const matches = evidence(problem);
  if (required.length) {
    const assignment = distinct(matches, required);
    if (!assignment) return [];
    const broad = assignment
      .filter((m) => m.kind === 'broad')
      .map((m) => m.topic);
    return required.map((topic) => ({ topic, broad }));
  }
  const strongest = new Map<RoadmapTopic, TopicMatch>();
  for (const { topic, kind } of matches) {
    if (kind === 'broad' && strongest.has(topic)) continue;
    strongest.set(topic, { topic, broad: kind === 'broad' ? [topic] : [] });
  }
  return [...strongest.values()];
}
