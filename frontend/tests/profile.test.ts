import { expect, it, vi } from 'vitest';
import {
  defaults,
  practiceProfile,
  summarize,
  type Report,
} from '../src/profile';

const hint: Report = {
  problemId: '20C',
  title: 'Dijkstra?',
  topic: 'Graphs',
  outcome: 'hint',
};
const original = { handle: 'tester', reports: [hint], filters: defaults };
const key = 'cpcoach-profile:tester';

function setup(initial = original) {
  const data = new Map([[key, JSON.stringify(initial)]]);
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
  return {
    data,
    storage,
    store: practiceProfile('tester', ['Graphs'], storage),
  };
}

it('autosaves valid filters and leaves incomplete topic choices out of exports', () => {
  const { store } = setup();
  const filters = {
    ...defaults,
    topics: ['Graphs'],
    match: 'all',
    attempt: 'retry',
  };
  const saved = store.edit(store.load().profile, filters, true);
  expect(store.load().profile.filters).toEqual(filters);
  const edit = store.edit(saved.profile, { ...filters, topics: [] }, true);
  expect(edit.draft?.topics).toEqual([]);
  expect(JSON.parse(store.exportJSON(edit.profile)).filters).toEqual(filters);
  expect(store.load().profile.filters).toEqual(filters);
});

it.each([{ min: 0 }, { min: 1500 }, { min: 800.5 }, { max: 4001 }])(
  'discards incomplete custom bounds %o when switching difficulty',
  (bounds) => {
    const { store } = setup();
    const filters = { ...defaults, difficulty: 'custom', min: 1000 };
    const saved = store.edit(store.load().profile, filters, false);
    const edit = store.edit(saved.profile, { ...filters, ...bounds }, false);
    expect(edit.draft).toBeDefined();
    expect(store.load().profile.filters).toEqual(filters);
    store.edit(edit.profile, { ...edit.draft!, difficulty: 'easy' }, false);
    expect(store.load().profile.filters).toEqual({
      ...filters,
      difficulty: 'easy',
    });
  },
);

it('recovers invalid stored filters, preserves reports and persists the repair on the next save', () => {
  const { store } = setup({ ...original, filters: { ...defaults, min: 0 } });
  const { profile, notice } = store.load();
  expect(notice).toMatch(/reset/);
  expect(profile).toEqual(original);
  store.record(profile, { ...hint, problemId: '1A', outcome: 'fail' });
  expect(store.load().notice).toBe('');
  expect(store.load().profile.reports.map((r) => r.problemId)).toEqual([
    '20C',
    '1A',
  ]);
});

it('rejects invalid imports before confirmation and respects cancellation', () => {
  const { store, data } = setup();
  const confirm = vi.fn(() => false);
  for (const invalid of [
    '{',
    JSON.stringify({ ...original, filters: { ...defaults, max: 0 } }),
    JSON.stringify({ ...original, handle: 'other' }),
    JSON.stringify({ ...original, reports: [hint, hint] }),
    JSON.stringify({ ...original, reports: [{ ...hint, outcome: 'unknown' }] }),
  ]) {
    expect(() => store.importJSON(invalid, confirm)).toThrow();
  }
  expect(confirm).not.toHaveBeenCalled();
  const replacement = JSON.stringify({ ...original, reports: [] });
  expect(store.importJSON(replacement, confirm)).toBeUndefined();
  expect(data.get(key)).toBe(JSON.stringify(original));
  store.importJSON(replacement, () => true);
  expect(store.load().profile.reports).toEqual([]);
});

it('counts one hint once across record, export and reload', () => {
  const { store } = setup({ ...original, reports: [] });
  const first = store.record(store.load().profile, hint);
  const second = store.record(first.profile, {
    ...hint,
    outcome: 'independent',
  });
  expect(second.notice).toMatch(/once/);
  expect(store.exportJSON(second.profile)).toBe(
    JSON.stringify(store.load().profile),
  );
  const history = {
    progress: [
      {
        topic: 'Graphs',
        targetRating: 1200,
        attemptedCount: 0,
        solvedCount: 0,
      },
    ],
    solved: [],
    recentContest: null,
  };
  expect(summarize(history, store.load().profile.reports).targets.Graphs).toBe(
    1250,
  );
});

it('isolates handles even when a saved entry has the wrong owner', () => {
  const { storage, data, store } = setup();
  const other = practiceProfile('other', ['Graphs'], storage);
  data.set('cpcoach-profile:other', JSON.stringify(original));
  expect(other.load().profile.reports).toEqual([]);
  other.record(other.load().profile, { ...hint, outcome: 'fail' });
  expect(other.load().profile.reports[0].outcome).toBe('fail');
  expect(store.load().profile).toEqual(original);
});

it('keeps unsaved reports exportable when storage is full', () => {
  const { store, storage } = setup();
  storage.setItem = () => {
    throw Error('quota');
  };
  const result = store.record(store.load().profile, {
    ...hint,
    problemId: '1A',
  });
  expect(result.notice).toMatch(/Export/);
  expect(JSON.parse(store.exportJSON(result.profile)).reports).toHaveLength(2);
  expect(store.load().profile).toEqual(original);
  storage.getItem = () => {
    throw Error('denied');
  };
  expect(store.load().notice).toMatch(/unavailable/);
});

it('keeps personal feedback for a broad fallback separate from verified progress', () => {
  const { store } = setup({ ...original, reports: [] });
  const { profile } = store.record(store.load().profile, {
    ...hint,
    outcome: 'independent',
  });
  const result = summarize(
    {
      progress: [
        {
          topic: 'Graphs',
          targetRating: 1200,
          attemptedCount: 0,
          solvedCount: 0,
        },
      ],
      solved: [hint.problemId],
      recentContest: null,
    },
    profile.reports,
  );
  expect(result.roadmap[0]).toMatchObject({
    targetRating: 1300,
    attemptedCount: 0,
    solvedCount: 0,
  });
});
