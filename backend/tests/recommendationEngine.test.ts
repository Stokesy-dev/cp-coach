import { generateTargetRecommendation } from '../src/services/recommendationEngine';
import { RoadmapProgress } from '@prisma/client';
import { CFProblem } from '../src/services/codeforces';
import { RoadmapTopic } from '../src/config/roadmap';

describe('RecommendationEngine', () => {
  const dummyProgress: RoadmapProgress[] = [
    {
      id: '1',
      userId: 'user1',
      topic: 'Hashing',
      attemptedCount: 10,
      solvedCount: 9,
      targetRating: 1200,
      updatedAt: new Date()
    },
    {
      id: '2',
      userId: 'user1',
      topic: 'Dynamic Programming',
      attemptedCount: 10, // 0% solve rate, highly weak
      solvedCount: 0,
      targetRating: 1500,
      updatedAt: new Date()
    }
  ];

  const dummyProblems: CFProblem[] = [
    { contestId: 1, index: 'A', name: 'Hash Prob', tags: ['hashing'], rating: 1200 },
    { contestId: 2, index: 'A', name: 'DP Prob 1', tags: ['dp'], rating: 1500 }, // Perfect match
    { contestId: 2, index: 'B', name: 'DP Prob 2', tags: ['dp'], rating: 1500 }, // Solved match
    { contestId: 3, index: 'A', name: 'Hard DP', tags: ['dp'], rating: 3000 },
  ];

  it('selects an unsolved problem from the weakest topic within the target rating band', async () => {
    const solvedIds = new Set(['2B']); // User already solved DP Prob 2
    
    const rec = await generateTargetRecommendation(
      dummyProgress,
      dummyProblems,
      solvedIds
    );

    // It should pick 'Dynamic Programming' because it has the highest weakness score.
    // It should NOT pick 2B because it's in solvedIds.
    // It should pick 2A because it exactly matches the target rating of 1500.
    
    expect(rec).not.toBeNull();
    expect(rec?.topic).toBe('Dynamic Programming');
    expect(rec?.problemId).toBe('2A');
    expect(rec?.title).toBe('DP Prob 1');
    expect(rec?.rationale).toContain('matches your 1500 target');
  });

  it('prefers nearby difficulty when no exact rating is available', async () => {
    // Modify target rating so no exact match exists.
    const progressModified = dummyProgress.map(row => row.topic === "Dynamic Programming" ? {...row, targetRating: 1700} : row); // DP target is 1700. Only 1500 and 3000 exist.
    
    const solvedIds = new Set<string>(); // none solved
    
    const rec = await generateTargetRecommendation(
      progressModified,
      dummyProblems,
      solvedIds
    );

    expect(rec).not.toBeNull();
    expect(rec?.rating).toBe(1500);
  });
});

describe('explainable ranking', () => {
  const dp = { topic: 'Dynamic Programming', attemptedCount: 8, solvedCount: 1, targetRating: 1300 };
  const graphs = { topic: 'Graphs', attemptedCount: 2, solvedCount: 2, targetRating: 1200 };
  const dpHard = { contestId: 10, index: 'A', name: 'Hard DP', tags: ['dp'], rating: 1800 };
  const graphFit = { contestId: 20, index: 'A', name: 'Graph fit', tags: ['graphs'], rating: 1200 };

  it('chooses an available topic with a suitable problem when the weakest topic has a large gap', async () => {
    const recommendation = await generateTargetRecommendation([dp, graphs], [dpHard, graphFit], new Set());
    expect(recommendation).toMatchObject({ problemId: '20A', topic: 'Graphs' });
  });

  it('describes zero-history practice without claiming a weakness', async () => {
    const recommendation = await generateTargetRecommendation([
      { ...graphs, attemptedCount: 0, solvedCount: 0 },
    ], [graphFit], new Set());
    expect(recommendation?.rationale).toMatch(/no verified attempts/i);
    expect(recommendation?.rationale).toContain('1200');
  });
  it('keeps ties stable, allows fallback topics, and prefers a rated problem', () => {
    const catalog = [
      { ...graphFit, contestId: 21, rating: undefined },
      { ...dpHard, rating: 1300 },
      { ...graphFit, contestId: 19, rating: 1100 },
      { ...graphFit, rating: 1300 },
    ];
    const completed = new Set(['10A']);
    const first = generateTargetRecommendation([dp, graphs], catalog, completed);
    const reversed = generateTargetRecommendation([graphs, dp], [...catalog].reverse(), completed);
    expect(first).toEqual(reversed);
    expect(first).toMatchObject({ problemId: '19A', rationale: expect.stringContaining('100 points below') });
    expect(generateTargetRecommendation([dp, graphs], catalog, new Set(['10A', '19A', '20A']))?.rationale)
      .toContain('unrated');
  });

  it('moves past an already-rated unsolved problem at the rating floor', () => {
    const topic = { ...dp, targetRating: 800 };
    const first = { ...dpHard, rating: 800 };
    const second = { ...first, index: 'B' };
    const reviewed = new Set(['10A']);
    expect(generateTargetRecommendation([topic], [first, second], new Set(), reviewed)?.problemId).toBe('10B');
    expect(generateTargetRecommendation([topic], [first], new Set(), reviewed)?.problemId).toBe('10A');
  });

});
