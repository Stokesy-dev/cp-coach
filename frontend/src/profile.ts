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

export type Filters = typeof defaults;

export function validRange({ min, max }: Filters) {
  return (
    [min, max].every((n) => Number.isInteger(n) && n >= 800 && n <= 4000) &&
    min <= max
  );
}

function validFilters(filters: Filters, topics: string[]) {
  return (
    Array.isArray(filters?.topics) &&
    filters.topics.every((topic) => topics.includes(topic)) &&
    new Set(filters.topics).size === filters.topics.length &&
    ['any', 'all'].includes(filters.match) &&
    (filters.match !== 'all' ||
      (filters.topics.length > 0 && filters.topics.length <= 3)) &&
    ['any', 'new', 'retry'].includes(filters.attempt) &&
    ['easy', 'recommended', 'challenge', 'custom'].includes(
      filters.difficulty,
    ) &&
    validRange(filters)
  );
}

function validateReports(profile: Profile, handle: string, topics: string[]) {
  if (profile?.handle !== handle || !Array.isArray(profile.reports))
    throw Error('Invalid profile');
  const ids = new Set<string>();
  for (const report of profile.reports) {
    if (
      !topics.includes(report?.topic) ||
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
}

export function parseProfile(
  text: string,
  handle: string,
  topics: string[],
): Profile {
  const data = JSON.parse(text);
  validateReports(data, handle, topics);
  if (!validFilters(data.filters, topics)) throw Error('Invalid filters');
  return { handle, reports: data.reports, filters: data.filters };
}

type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>;
const browserStorage: ProfileStorage = {
  getItem: (key) => localStorage.getItem(key),
  setItem: (key, value) => localStorage.setItem(key, value),
};

export function practiceProfile(
  handle: string,
  topics: string[],
  storage = browserStorage,
) {
  const key = 'cpcoach-profile:' + handle;
  const empty: Profile = { handle, filters: defaults, reports: [] };

  function load(): { profile: Profile; notice: string; unreadable?: boolean } {
    let text;
    try {
      text = storage.getItem(key);
    } catch {
      return {
        profile: empty,
        unreadable: true,
        notice:
          'Could not read your practice profile. Browser storage is unavailable.',
      };
    }
    if (text === null) return { profile: empty, notice: '' };
    try {
      const data = JSON.parse(text);
      validateReports(data, handle, topics);
      const valid = validFilters(data.filters, topics);
      const profile: Profile = {
        handle,
        reports: data.reports,
        filters: valid ? data.filters : defaults,
      };
      return {
        profile,
        notice: valid
          ? ''
          : 'Invalid filters reset to defaults. Your practice reports were kept.',
      };
    } catch {
      return {
        profile: empty,
        unreadable: true,
        notice: 'Could not read the saved practice profile.',
      };
    }
  }

  function save(profile: Profile, notice = '') {
    validateReports(profile, handle, topics);
    if (!validFilters(profile.filters, topics)) throw Error('Invalid filters');
    try {
      storage.setItem(key, JSON.stringify(profile));
    } catch {
      notice =
        'Changes are only in memory. Export your profile before leaving.';
    }
    return { profile, notice };
  }

  return {
    key,
    load,
    exportJSON: (profile: Profile) => JSON.stringify(profile),
    importJSON(text: string, confirm: () => boolean) {
      const next = parseProfile(text, handle, topics);
      return confirm() ? save(next, 'Profile imported.') : undefined;
    },
    edit(profile: Profile, draft: Filters, manual: boolean) {
      // Hidden bounds must never carry an incomplete custom edit forward.
      const filters =
        draft.difficulty === 'custom'
          ? draft
          : {
              ...draft,
              min: profile.filters.min,
              max: profile.filters.max,
            };
      if ((manual && !filters.topics.length) || !validFilters(filters, topics))
        return { profile, draft: filters, notice: '' };
      return { ...save({ ...profile, filters }), draft: undefined };
    },
    record(profile: Profile, report: Report) {
      if (profile.reports.some((r) => r.problemId === report.problemId))
        return {
          profile,
          notice: 'Already recorded. Difficulty was counted once.',
        };
      return save(
        { ...profile, reports: [...profile.reports, report] },
        report.outcome === 'fail'
          ? 'Saved for revision.'
          : 'Saved. Refresh Codeforces to verify your solve.',
      );
    },
  };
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
