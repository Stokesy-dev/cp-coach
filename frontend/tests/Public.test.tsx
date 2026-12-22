import { it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../src/App';
import axios from 'axios';
it('opens a handle and requests an unseen problem from selected topics', async () => {
  const store = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() });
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
  const post = vi.spyOn(axios, 'post').mockResolvedValue({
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

it('keeps previous reports and the last valid range after leaving an unfinished custom edit', async () => {
  const key = 'cpcoach-profile:tester';
  const previous = {
    problemId: '1A',
    title: 'Old',
    topic: 'Graphs',
    outcome: 'editorial',
  };
  const store = new Map([
    ['cpcoach-current', 'tester'],
    [
      key,
      JSON.stringify({
        handle: 'tester',
        reports: [previous],
        filters: { ...defaults, difficulty: 'custom', min: 1100 },
      }),
    ],
  ]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
  });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() });
  vi.spyOn(axios, 'get').mockResolvedValue({
    data: {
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
    },
  });
  vi.spyOn(axios, 'post').mockResolvedValue({
    data: {
      problemId: '20C',
      topic: 'Graphs',
      title: 'Dijkstra?',
      tags: ['graphs'],
      rating: 1200,
      url: 'https://codeforces.com/contest/20/problem/C',
    },
  });
  const view = render(<App />);
  fireEvent.change(await screen.findByLabelText('Minimum rating'), {
    target: { value: '' },
  });
  const exported = () =>
    JSON.parse(
      decodeURIComponent(
        screen.getByText('Export JSON').getAttribute('href')!.split(',')[1],
      ),
    );
  expect(exported().filters.min).toBe(1100);
  fireEvent.change(screen.getByLabelText('Difficulty'), {
    target: { value: 'recommended' },
  });
  fireEvent.click(screen.getByText('Get Recommendation'));
  fireEvent.change(await screen.findByLabelText('Help used'), {
    target: { value: 'hint' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Solved' }));
  view.unmount();
  render(<App />);
  await screen.findByText('Export JSON');
  expect(exported().filters).toMatchObject({
    difficulty: 'recommended',
    min: 1100,
  });
  expect(exported().reports).toEqual([
    previous,
    expect.objectContaining({ problemId: '20C', outcome: 'hint' }),
  ]);
  expect(JSON.parse(store.get(key)!)).toEqual(exported());
});

it('can practise and export reports even when browser storage is denied', async () => {
  const denied = () => { throw new DOMException('Storage denied', 'SecurityError'); };
  vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
  vi.stubGlobal('sessionStorage', { getItem: denied, setItem: denied });
  vi.spyOn(axios, 'get').mockResolvedValue({
    data: {
      progress: [{ topic: 'Graphs', targetRating: 1200, attemptedCount: 0, solvedCount: 0 }],
      solved: [],
      recentContest: null,
    },
  });
  vi.spyOn(axios, 'post').mockResolvedValue({
    data: { problemId: '20C', topic: 'Graphs', title: 'Dijkstra?', tags: ['graphs'],
      rating: 1200, url: 'https://codeforces.com/contest/20/problem/C' },
  });
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Dark theme' }));
  expect(screen.getByRole('button', { name: 'Dark theme' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.change(screen.getByLabelText('Codeforces handle'), { target: { value: 'tester' } });
  fireEvent.click(screen.getByText('Start practising'));
  await screen.findByText('Export JSON');
  expect(screen.queryByText(/Could not load Codeforces history/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Get Recommendation'));
  await screen.findByText('Dijkstra?');
  fireEvent.click(screen.getByRole('button', { name: 'Solved' }));
  expect(screen.getByRole('status')).toHaveTextContent('Export your profile before leaving');
  const href = screen.getByText('Export JSON').getAttribute('href')!;
  expect(JSON.parse(decodeURIComponent(href.split(',')[1])).reports).toEqual([
    expect.objectContaining({ problemId: '20C', outcome: 'independent' }),
  ]);
  fireEvent.click(screen.getByText('Switch handle'));
  expect(screen.getByText('Start practising')).toBeInTheDocument();
});

it('does not report a failed Codeforces request when only saving the handle fails', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => { throw new DOMException('Storage full', 'QuotaExceededError'); },
    removeItem: vi.fn(),
  });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() });
  vi.spyOn(axios, 'get').mockResolvedValue({
    data: {
      progress: [{ topic: 'Graphs', targetRating: 1200, attemptedCount: 0, solvedCount: 0 }],
      solved: [],
      recentContest: null,
    },
  });
  render(<App />);
  fireEvent.change(screen.getByLabelText('Codeforces handle'), { target: { value: 'tester' } });
  fireEvent.click(screen.getByText('Start practising'));
  await screen.findByText('Export JSON');
  expect(screen.queryByText(/Could not load Codeforces history/)).not.toBeInTheDocument();
});
