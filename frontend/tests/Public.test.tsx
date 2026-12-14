import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App';
import axios from 'axios';
it('opens a handle and requests an unseen problem from selected topics', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {getItem:()=>null, setItem:vi.fn()});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, v: string) => store.set(key, v),
    removeItem: (key: string) => store.delete(key),
  });
  vi.spyOn(axios, 'get').mockResolvedValue({
    data: {
      progress: [
        {
          topic: 'Graphs',
          targetRating: 1200,
          attemptedCount: 3,
          solvedCount: 1,
        },
      ],
      solved: [],
      recentContest: null,
    },
  });
  const post = vi
    .spyOn(axios, 'post')
    .mockResolvedValue({
      data: {
        topic: 'Graphs',
        problemId: '20C',
        title: 'Dijkstra?',
        tags: ['graphs'],
        rating: 1200,
        url: 'https://codeforces.com/contest/20/problem/C',
      },
    });
  render(<App />);
  fireEvent.change(screen.getByLabelText('Codeforces handle'), {
    target: { value: 'tester' },
  });
  fireEvent.click(screen.getByText('Start practising'));
  fireEvent.click(await screen.findByText('Choose a topic'));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Graphs' }));
  fireEvent.click(screen.getByText('Get Recommendation'));
  await screen.findByText('Dijkstra?');
  fireEvent.click(screen.getByText('Give me another'));
  expect(post.mock.calls[1][1]).toMatchObject({
    topics: ['Graphs'],
    seen: ['20C'],
  });
});

import { parseProfile, summarize, defaults } from '../src/profile';
it('keeps half steps, ignores editorial difficulty and clears verified revisions', () => {
  const history = {
    progress: [
      {
        topic: 'Graphs',
        targetRating: 1200,
        attemptedCount: 3,
        solvedCount: 1,
      },
    ],
    solved: ['4A'],
    recentContest: null,
  };
  const reports = (['hint', 'editorial', 'independent', 'fail'] as const).map(
    (outcome, i) => ({
      outcome,
      topic: 'Graphs',
      problemId: i + 1 + 'A',
      title: 'Example',
    }),
  );
  const saved = JSON.stringify({
    handle: 'tester',
    filters: defaults,
    reports,
  });
  const data = parseProfile(saved, 'tester', ['Graphs']);
  expect(summarize(history, data.reports).targets.Graphs).toBe(1250);
  expect(summarize(history, reports).review.revision).toEqual([]);
  expect(
    summarize({ ...history, solved: [] }, reports).review.revision[0].url,
  ).toBe('https://codeforces.com/contest/4/problem/A');
  expect(() => parseProfile(saved, 'other', ['Graphs'])).toThrow();
});
