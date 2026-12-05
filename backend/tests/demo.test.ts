import request from 'supertest';

jest.mock('../src/lib/prisma', () => ({
  __esModule: true,
  default: { user: { findUnique: jest.fn() }, roadmapProgress: { update: jest.fn() } },
}));
jest.mock('../src/services/codeforces', () => ({
  fetchAllProblems: jest.fn(),
  fetchUserSubmissions: jest.fn(),
}));
jest.mock('../src/services/llm', () => ({ generateRecommendationRationale: jest.fn() }));

import prisma from '../src/lib/prisma';
import * as codeforces from '../src/services/codeforces';
import { generateRecommendationRationale } from '../src/services/llm';

process.env.JWT_SECRET = 'guest-route-test-only';
const app = require('../src/app').default;

test('the real engine recommends at the sample target and adjusts it without integrations', async () => {
  const initial = await request(app).get('/api/demo').expect(200);
  expect(initial.body).toMatchObject({
    sample: true,
    targetRating: 1500,
    history: [{ topic: 'Dynamic Programming', attemptedCount: 8, solvedCount: 2 },
      { topic: 'Graphs' }, { topic: 'Binary Search' }],
    recommendation: { title: 'Workshop Schedule', rating: 1500 },
  });
  expect(initial.body.recommendation).not.toHaveProperty('url');

  for (const [result, rating, solvedCount] of [['pass', 1600, 3], ['fail', 1400, 2]] as const) {
    const response = await request(app).post('/api/demo/feedback').send({ result }).expect(200);
    expect(response.body).toMatchObject({ baseline: 1500, targetRating: rating, outcome: result,
      recommendation: { rating } });
    expect(response.body.history[0]).toMatchObject({ attemptedCount: 9, solvedCount });
  }

  const fresh = await request(app).get('/api/demo').expect(200);
  expect(fresh.body).toEqual(initial.body);
  expect(prisma.user.findUnique).not.toHaveBeenCalled();
  expect(prisma.roadmapProgress.update).not.toHaveBeenCalled();
  expect(codeforces.fetchAllProblems).not.toHaveBeenCalled();
  expect(codeforces.fetchUserSubmissions).not.toHaveBeenCalled();
  expect(generateRecommendationRationale).not.toHaveBeenCalled();
});

test('rejects invalid simulation input and leaves signed-in endpoints protected', async () => {
  await request(app).post('/api/demo/feedback').send({ result: 'win' }).expect(400);
  await request(app).get('/api/me').expect(401);
  await request(app).get('/api/roadmap').set('Authorization', 'Bearer invalid').expect(401);
  await request(app).post('/api/handle').send({ codeforcesHandle: 'guest' }).expect(401);
  await request(app).post('/api/recommend').expect(401);
  await request(app).post('/api/feedback').send({ topic: 'Graphs', result: 'pass' }).expect(401);
});
