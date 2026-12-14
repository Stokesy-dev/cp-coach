import request from 'supertest';
import app from '../src/publicApp';
import {
  fetchUserSubmissions,
  fetchAllProblems,
} from '../src/services/codeforces';
jest.mock('../src/services/codeforces');
const problem = {
  contestId: 123,
  index: 'B',
  tags: ['graphs', 'dp'],
  name: 'Paths',
  rating: 1300,
};
beforeEach(() => {
  jest
    .mocked(fetchUserSubmissions)
    .mockResolvedValue([{ id: 1, problem, verdict: 'WRONG_ANSWER' }] as any);
  jest
    .mocked(fetchAllProblems)
    .mockResolvedValue([
      problem,
      { ...problem, index: 'C', tags: ['graphs'], rating: 1600 },
    ]);
});
test('public handle gets verified counts without credentials', async () => {
  const { body } = await request(app).get('/practice/tester').expect(200);
  expect(body.progress).toContainEqual(
    expect.objectContaining({
      topic: 'Graphs',
      attemptedCount: 1,
      solvedCount: 0,
    }),
  );
  await request(app).post('/auth/login').expect(404);
});
test('all uses the weighted target, previous attempts and strict exclusions', async () => {
  const filters = {
    topics: ['Graphs', 'Dynamic Programming'],
    match: 'all',
    attempt: 'retry',
    targets: { Graphs: 1600, 'Dynamic Programming': 1200 },
  };
  const pick = (options: object) =>
    request(app)
      .post('/practice/tester')
      .send({ ...filters, ...options });
  const { body } = await pick({}).expect(200);
  expect(body.problemId).toBe('123B');
  expect(body.rationale).toContain('1300');
  await pick({ seen: ['123B'] }).expect(404);
  await pick({ attempt: 'new' }).expect(404);
  await pick({ difficulty: 'custom', min: 1400, max: 1700 }).expect(404);
  await pick({ topics: ['Graphs', 'Hashing', 'Trie', 'Heap'] }).expect(400);
  expect(
    (await pick({ match: 'any', attempt: 'new' }).expect(200)).body.problemId,
  ).toBe('123C');
});
test('one generic tag cannot establish two different techniques', async () => {
  jest
    .mocked(fetchAllProblems)
    .mockResolvedValue([{ ...problem, tags: ['data structures'] }]);
  await request(app)
    .post('/practice/tester')
    .send({ topics: ['Heap', 'Linked List'], match: 'all' })
    .expect(404);
  const result = await request(app)
    .post('/practice/tester')
    .send({ topics: ['Heap'] })
    .expect(200);
  expect(result.body.rationale).toContain('Broad tag');
});
