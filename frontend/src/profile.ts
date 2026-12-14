import type {
  PracticeReviewData,
  PracticeReviewTopic,
} from './components/PracticeReview';
export interface History {
  progress: PracticeReviewTopic[];
  solved: string[];
  recentContest: PracticeReviewData['recentContest'];
}
export type Outcome = 'independent' | 'hint' | 'editorial' | 'fail';
export type Report = {
  problemId: string;
  title: string;
  topic: string;
  outcome: Outcome;
};
export const adjustments = {
  independent: 100,
  hint: 50,
  editorial: 0,
  fail: -100,
};
export const defaults = {
  topics: [] as string[],
  match: 'any',
  difficulty: 'recommended',
  attempt: 'any',
  min: 800,
  max: 1400,
};
export type Profile = {
  handle: string;
  reports: Report[];
  filters: typeof defaults;
};

export function parseProfile(
  text: string,
  handle: string,
  topics: string[],
): Profile {
  const { handle: owner, reports, filters } = JSON.parse(text);
  const ids = new Set();
  if (
    owner !== handle ||
    !Array.isArray(reports) ||
    !Array.isArray(filters?.topics) ||
    !filters.topics.every((topic: string) => topics.includes(topic)) ||
    new Set(filters.topics).size !== filters.topics.length ||
    !['any', 'all'].includes(filters.match) ||
    (filters.match === 'all' &&
      (!filters.topics.length || filters.topics.length > 3)) ||
    !['any', 'new', 'retry'].includes(filters.attempt) ||
    !['easy', 'recommended', 'challenge', 'custom'].includes(
      filters.difficulty,
    ) ||
    ![filters.min, filters.max].every(
      (n) => Number.isInteger(n) && n >= 800 && n <= 4000,
    ) ||
    filters.min > filters.max
  )
    throw Error('Invalid profile');
  for (const report of reports) {
    if (
      !topics.includes(report.topic) ||
      typeof report.title !== 'string' ||
      typeof report.problemId !== 'string' ||
      !/^[1-9]\d{0,8}[A-Z][a-zA-Z0-9]{0,9}$/.test(report.problemId) ||
      ids.has(report.problemId) ||
      typeof report.outcome !== 'string' ||
      !Object.hasOwn(adjustments, report.outcome)
    )
      throw Error('Invalid practice report');
    ids.add(report.problemId);
  }
  return { handle, reports, filters };
}

export function summarize(history: History, reports: Report[]) {
  const solved = new Set(history.solved);
  const targets = Object.fromEntries(
    history.progress.map((row) => [row.topic, row.targetRating]),
  );
  const review: PracticeReviewData = {
    assistanceByTopic: {},
    revision: [],
    recentContest: history.recentContest,
    codeforcesStatus: 'available',
  };
  for (const report of reports) {
    const { topic, outcome, problemId } = report;
    targets[topic] = Math.min(
      4000,
      Math.max(800, targets[topic] + adjustments[outcome]),
    );
    if (outcome === 'fail') {
      if (!solved.has(problemId))
        review.revision.unshift({
          ...report,
          url:
            'https://codeforces.com/contest/' +
            problemId.replace(/^(\d+)/, '$1/problem/'),
        });
    } else {
      const counts = (review.assistanceByTopic[topic] ??= {
        independent: 0,
        assisted: 0,
        unspecified: 0,
      });
      counts[outcome === 'independent' ? 'independent' : 'assisted']++;
    }
  }
  return {
    review,
    targets,
    roadmap: history.progress.map((row) => ({
      ...row,
      targetRating: targets[row.topic],
    })),
  };
}
