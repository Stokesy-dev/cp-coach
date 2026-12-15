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
