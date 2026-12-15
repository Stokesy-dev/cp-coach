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

const linked = {
  ...problem,
  contestId: 1154,
  index: 'E',
  tags: ['data structures'],
};
const pick = (topics: string[] = [], match = 'any') =>
  request(app).post('/practice/tester').send({ topics, match });

function history(...problems: (typeof problem)[]) {
  jest
    .mocked(fetchUserSubmissions)
    .mockResolvedValue(
      problems.map((entry, id) => ({
        id,
        problem: entry,
        verdict: 'OK',
      })) as any,
    );
}

test('1154E has the same curated topic in both modes and verified history', async () => {
  history();
  jest.mocked(fetchAllProblems).mockResolvedValue([linked]);
  for (const topics of [[], ['Linked List']]) {
    const { body } = await pick(topics).expect(200);
    expect(body.topic).toBe('Linked List');
    expect(body.rationale).not.toContain('Broad tag');
  }
  await pick(['Heap']).expect(404);
  history(linked);
  const { body } = await request(app).get('/practice/tester').expect(200);
  expect(body.progress.filter((r) => r.attemptedCount)).toEqual([
    expect.objectContaining({
      topic: 'Linked List',
      attemptedCount: 1,
      solvedCount: 1,
    }),
  ]);
  await pick().expect(404);
});

test('direct matches outrank a closer broad fallback in both modes', async () => {
  history();
  const broad = { ...problem, tags: ['dfs and similar'], rating: 900 };
  const direct = { ...problem, index: 'D', tags: ['graphs'], rating: 2000 };
  for (const topics of [[], ['Graphs']]) {
    jest.mocked(fetchAllProblems).mockResolvedValue([broad, direct]);
    expect((await pick(topics).expect(200)).body.problemId).toBe('123D');
    jest.mocked(fetchAllProblems).mockResolvedValue([broad]);
    expect((await pick(topics).expect(200)).body.rationale).toContain(
      'Broad tag match only',
    );
  }
});

test('broad solves remain verified globally without changing topic counts or a known target', async () => {
  const broad = {
    ...problem,
    index: 'F',
    tags: ['dfs and similar'],
    rating: 2100,
  };
  history(problem, broad, problem);
  const { body } = await request(app).get('/practice/tester').expect(200);
  expect(body.solved.sort()).toEqual(['123B', '123F']);
  expect(body.progress.filter((r) => r.attemptedCount)).toEqual(
    ['Graphs', 'Dynamic Programming'].map((topic) => ({
      topic,
      attemptedCount: 1,
      solvedCount: 1,
      targetRating: 1400,
    })),
  );
});

test('Match all uses distinct evidence and labels only the broad part of the assignment', async () => {
  history();
  const mixed = { ...problem, tags: ['dfs and similar', 'graphs'] };
  jest.mocked(fetchAllProblems).mockResolvedValue([mixed]);
  const { body } = await pick(['Graphs', 'Backtracking'], 'all').expect(200);
  expect(body.rationale).toContain('Selected topics: Graphs, Backtracking.');
  expect(body.rationale).toContain('Broad tag match only for Backtracking.');
  jest
    .mocked(fetchAllProblems)
    .mockResolvedValue([
      { ...mixed, tags: ['dfs and similar', 'dfs and similar'] },
    ]);
  await pick(['Graphs', 'Backtracking'], 'all').expect(404);
});

test('curation can stand on its own alongside an independent direct tag', async () => {
  history();
  const both = { ...linked, tags: ['dp'] };
  jest.mocked(fetchAllProblems).mockResolvedValue([both]);
  const { body } = await pick(
    ['Linked List', 'Dynamic Programming'],
    'all',
  ).expect(200);
  expect(body.rationale).not.toContain('Broad tag');
  history(both);
  const result = await request(app).get('/practice/tester').expect(200);
  expect(
    result.body.progress.filter((r) => r.solvedCount).map((r) => r.topic),
  ).toEqual(['Linked List', 'Dynamic Programming']);
});

test('a shared tag can be direct for one topic and a fallback for another', async () => {
  history();
  const strings = { ...problem, tags: ['strings'] };
  jest.mocked(fetchAllProblems).mockResolvedValue([strings]);
  expect((await pick().expect(200)).body.topic).toBe('Arrays & Strings');
  expect((await pick(['Trie']).expect(200)).body.rationale).toContain(
    'Broad tag match only for Trie',
  );
  await pick(['Arrays & Strings', 'Trie'], 'all').expect(404);
  history(strings);
  const { body } = await request(app).get('/practice/tester').expect(200);
  expect(
    body.progress.filter((r) => r.attemptedCount).map((r) => r.topic),
  ).toEqual(['Arrays & Strings']);
});

test('a broad-only failed attempt stays eligible for retry without topic credit', async () => {
  const broad = { ...problem, tags: ['brute force'] };
  jest
    .mocked(fetchUserSubmissions)
    .mockResolvedValue([
      { id: 1, problem: broad, verdict: 'WRONG_ANSWER' },
    ] as any);
  jest.mocked(fetchAllProblems).mockResolvedValue([broad]);
  const { body } = await request(app).get('/practice/tester').expect(200);
  expect(body.progress.every((r) => r.attemptedCount === 0)).toBe(true);
  const retry = await request(app)
    .post('/practice/tester')
    .send({
      topics: ['Backtracking'],
      attempt: 'retry',
      targets: { Backtracking: 1300 },
    })
    .expect(200);
  expect(retry.body.rationale).toContain('matches your 1300 target');
  expect(retry.body.rationale).toContain(
    'Broad tag match only for Backtracking',
  );
});
