import request from 'supertest';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';

jest.mock('../src/services/codeforces', () => ({
  fetchUserSubmissions: jest.fn(),
  fetchAllProblems: jest.fn(),
}));

import { fetchAllProblems, fetchUserSubmissions } from '../src/services/codeforces';
import type { CFSubmission } from '../src/services/codeforces';

const databaseUrl = process.env.TEST_PROGRESS_DATABASE_URL;
const suite = databaseUrl ? describe : describe.skip;
const topic = 'Dynamic Programming';
const sample = (id: number, contestId: number, verdict: string, rating = 1200): CFSubmission => ({
  id, contestId, verdict, creationTimeSeconds: id,
  problem: { contestId, index: 'A', name: 'Practice', tags: ['dp'], rating },
  author: { handle: 'learner' }, programmingLanguage: 'Python', testset: 'TESTS',
  passedTestCount: 1, timeConsumedMillis: 10, memoryConsumedBytes: 1024,
});
const submissions = jest.mocked(fetchUserSubmissions);

suite('verified roadmap with PostgreSQL', () => {
  let app: typeof import('../src/app').default;
  let db: typeof import('../src/lib/prisma').default;
  let userId: string;
  let token: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = 'progress-test-only';
    app = (await import('../src/app')).default;
    db = (await import('../src/lib/prisma')).default;
  });
  beforeEach(async () => {
    const email = `${randomUUID()}@example.test`;
    const user = await db.user.create({ data: { email, password: 'unused', username: 'test' } });
    userId = user.id;
    token = jwt.sign({ id: userId, email }, process.env.JWT_SECRET!, { expiresIn: '5m' });
  });
  afterEach(async () => { await db.user.delete({ where: { id: userId } }); });
  afterAll(async () => { await db?.$disconnect(); });

  function post(path: string, body: object = {}) {
    return request(app).post(path).set('Authorization', 'Bearer ' + token).send(body);
  }
  async function progress() {
    const response = await request(app).get('/api/roadmap').set('Authorization', 'Bearer ' + token).expect(200);
    return response.body.find((row: { topic: string }) => row.topic === topic);
  }

  test('simultaneous retries change target once without creating a verified solve', async () => {
    submissions.mockResolvedValue([sample(1, 100, 'WRONG_ANSWER')]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    const initial = await progress();
    const feedback = { topic, result: 'pass', problemId: '100A', handle: 'learner', assistance: 'assisted' };
    const replies = await Promise.all([post('/api/feedback', feedback).expect(200), post('/api/feedback', feedback).expect(200)]);
    expect(replies.map(reply => reply.body.recorded).sort()).toEqual([false, true]);
    expect(await progress()).toMatchObject({ attemptedCount: 1, solvedCount: 0, targetRating: initial.targetRating + 100 });
  });
  test('same-handle sync deduplicates submissions and preserves targets and assistance', async () => {
    const accepted = sample(2, 100, 'OK', 1000);
    submissions.mockResolvedValue([
      sample(1, 100, 'WRONG_ANSWER'), accepted, accepted, sample(3, 100, 'OK', 1000),
      sample(4, 200, 'OK', 2000), sample(5, 300, 'TESTING'),
    ]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    expect(await progress()).toMatchObject({ attemptedCount: 2, solvedCount: 2, targetRating: 1600 });
    await post('/api/feedback', { topic, result: 'pass', problemId: '100A', handle: 'learner', assistance: 'assisted' }).expect(200);
    await post('/api/feedback', { topic, result: 'pass', problemId: '200A', handle: 'learner' }).expect(200);
    await post('/api/sync').expect(200);
    expect(await progress()).toMatchObject({ attemptedCount: 2, solvedCount: 2, targetRating: 1800 });
    const feedback = await db.practiceFeedback.findMany({
      where: { progress: { userId, topic } }, orderBy: { problemId: 'asc' },
    });
    expect(feedback.map(row => row.assistance)).toEqual(['assisted', null]);
  });

  test('an older Codeforces response cannot overwrite fresher counts', async () => {
    submissions.mockResolvedValueOnce([sample(1, 100, 'WRONG_ANSWER')]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    let release!: (rows: CFSubmission[]) => void;
    let started!: () => void;
    const pending = new Promise<CFSubmission[]>(resolve => { release = resolve; });
    const requestStarted = new Promise<void>(resolve => { started = resolve; });
    submissions.mockImplementationOnce(() => { started(); return pending; });
    const old = post('/api/sync').expect(200).then(response => response.body);
    await requestStarted;
    submissions.mockResolvedValueOnce([sample(2, 100, 'OK')]);
    try {
      await post('/api/sync').expect(200);
    } finally {
      release([sample(1, 100, 'WRONG_ANSWER')]);
    }
    expect(await old).toMatchObject({ applied: false });
    expect(await progress()).toMatchObject({ attemptedCount: 1, solvedCount: 1 });
  });

  test('changing handles resets the target and rejects feedback from the old handle', async () => {
    submissions.mockResolvedValueOnce([sample(1, 100, 'OK')]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    const feedback = { topic, result: 'pass', problemId: '100A', handle: 'learner' };
    await post('/api/feedback', feedback).expect(200);
    submissions.mockResolvedValueOnce([]);
    await post('/api/handle', { codeforcesHandle: 'new-learner' }).expect(200);
    await post('/api/feedback', feedback).expect(409);
    await post('/api/feedback', { ...feedback, handle: undefined }).expect(400);
    expect(await progress()).toMatchObject({ attemptedCount: 0, solvedCount: 0, targetRating: 900 });
    expect(await db.practiceFeedback.count({ where: { progress: { userId }, handle: 'learner' } })).toBe(1);
  });

  test('a superseded handle change returns a conflict', async () => {
    submissions.mockResolvedValueOnce([]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    let release!: (rows: CFSubmission[]) => void;
    let started!: () => void;
    const pending = new Promise<CFSubmission[]>(resolve => { release = resolve; });
    const requestStarted = new Promise<void>(resolve => { started = resolve; });
    submissions.mockImplementationOnce(() => { started(); return pending; });
    const old = post('/api/handle', { codeforcesHandle: 'new-learner' }).expect(409).then(response => response.body);
    await requestStarted;
    submissions.mockResolvedValueOnce([sample(2, 100, 'OK')]);
    try {
      await post('/api/sync').expect(200);
    } finally {
      release([]);
    }
    await old;
    expect(await progress()).toMatchObject({ codeforcesHandle: 'learner', solvedCount: 1 });
  });

  test('recommendation uses current verified attempts and the saved rating', async () => {
    submissions.mockResolvedValueOnce([sample(1, 100, 'WRONG_ANSWER')]);
    await post('/api/handle', { codeforcesHandle: 'learner' }).expect(200);
    await post('/api/feedback', { topic, result: 'pass', problemId: '300A', handle: 'learner' }).expect(200);
    submissions.mockResolvedValueOnce([sample(1, 100, 'WRONG_ANSWER'), sample(2, 100, 'OK')]);
    jest.mocked(fetchAllProblems).mockResolvedValueOnce([sample(2, 100, 'OK', 1000).problem,
      sample(3, 200, 'OK', 1000).problem, sample(4, 300, 'OK', 1000).problem]);
    const response = await post('/api/recommend').expect(200);
    expect(response.body).toMatchObject({ topic, problemId: '200A', codeforcesHandle: 'learner' });
    expect(response.body.rationale).toContain('solved 1 of 1');
    expect(response.body.rationale).toContain('matches your 1000 target');
  });

});
