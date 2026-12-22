import axios from 'axios';

jest.mock('axios', () => ({ get: jest.fn() }));
jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn(async () => {}) }));

test('concurrent and subsequent lookups reuse the catalog and case-insensitive handle cache', async () => {
  const get = jest.mocked(axios.get);
  get.mockResolvedValueOnce({ data: { status: 'OK', result: { problems: [] } } });
  get.mockResolvedValueOnce({ data: { status: 'OK', result: [] } });
  const { fetchAllProblems, fetchUserSubmissions } = await import('../src/services/codeforces');
  await Promise.all([fetchAllProblems(), fetchAllProblems(), fetchAllProblems()]);
  await Promise.all([fetchUserSubmissions('Learner'), fetchUserSubmissions('learner')]);
  // Both requests have settled. These calls must hit the cache, not just share a pending request.
  await fetchAllProblems();
  await fetchUserSubmissions('LEARNER');
  expect(get).toHaveBeenCalledTimes(2);
  expect(get.mock.calls.map(call => call[0])).toEqual([
    'https://codeforces.com/api/problemset.problems',
    'https://codeforces.com/api/user.status',
  ]);
});

test('refreshing a cached handle does not evict another handle at capacity', async () => {
  const get = jest.mocked(axios.get);
  get.mockResolvedValue({ data: { status: 'OK', result: [] } });
  const { fetchUserSubmissions } = await import('../src/services/codeforces');
  for (let i = 0; i < 32; i++) await fetchUserSubmissions('cache' + i);
  get.mockClear();
  await fetchUserSubmissions('cache31', { fresh: true });
  await fetchUserSubmissions('cache0');
  expect(get).toHaveBeenCalledTimes(1);
});

test('keeps a recently used handle when a new handle fills the cache', async () => {
  const get = jest.mocked(axios.get);
  get.mockResolvedValue({ data: { status: 'OK', result: [] } });
  const { fetchUserSubmissions } = await import('../src/services/codeforces');
  for (let i = 0; i < 32; i++) await fetchUserSubmissions('recent' + i);
  await fetchUserSubmissions('recent0');
  get.mockClear();
  await fetchUserSubmissions('new-handle');
  await fetchUserSubmissions('recent0');
  expect(get).toHaveBeenCalledTimes(1);
  await fetchUserSubmissions('recent1');
  expect(get).toHaveBeenCalledTimes(2);
});
