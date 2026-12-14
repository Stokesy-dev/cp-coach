import prisma from '../lib/prisma';
import { fetchUserSubmissions, type CFSubmission } from './codeforces';
import { summarizePracticeHistory } from './practiceHistory';

type CodeforcesStatus = 'available' | 'unavailable' | 'unlinked';
type AssistanceCounts = { independent: number; assisted: number; unspecified: number };
type Revision = { problemId: string; topic: string; title: string; url: string };

function summarizeLatestContest(submissions: CFSubmission[]) {
  const eligible = submissions.filter(({ author, contestId, problem, verdict }) =>
    author?.participantType === 'CONTESTANT' && typeof contestId === 'number' && Number.isSafeInteger(contestId) && contestId > 0 &&
    Boolean(problem?.index) && verdict && !['SKIPPED', 'TESTING', 'SUBMITTED'].includes(verdict));
  const latest = eligible.reduce<CFSubmission | undefined>((current, submission) =>
    !current || submission.creationTimeSeconds > current.creationTimeSeconds ? submission : current, undefined);
  if (!latest?.contestId) return null;

  const attempted = new Set<string>();
  const solved = new Set<string>();
  for (const { contestId, problem, verdict } of eligible) {
    if (contestId !== latest.contestId) continue;
    attempted.add(problem.index);
    if (verdict === 'OK') solved.add(problem.index);
  }
  return {
    contestId: latest.contestId,
    url: `https://codeforces.com/contest/${latest.contestId}`,
    solvedCount: solved.size,
    attemptedCount: attempted.size,
  };
}

export async function getPracticeReview(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { codeforcesHandle: true },
  });
  if (!user) return null;

  const assistanceByTopic: Record<string, AssistanceCounts> = {};
  const revision: Revision[] = [];
  const handle = user.codeforcesHandle;
  if (!handle) return { assistanceByTopic, revision, recentContest: null, codeforcesHandle: null, codeforcesStatus: 'unlinked' as const };

  const [feedback, history] = await Promise.all([
    prisma.practiceFeedback.findMany({
      where: { handle: handle.toLowerCase(), progress: { userId } },
      orderBy: [{ createdAt: 'desc' }, { problemId: 'asc' }, { progressId: 'asc' }],
      select: { result: true, assistance: true, problemId: true, progress: { select: { topic: true } } },
    }),
    fetchUserSubmissions(handle).catch(() => null),
  ]);

  const current = await prisma.user.findUnique({
    where: { id: userId },
    select: { codeforcesHandle: true },
  });
  if (current?.codeforcesHandle?.toLowerCase() !== handle.toLowerCase()) return 'handle_changed' as const;

  const codeforcesStatus: CodeforcesStatus = history ? 'available' : 'unavailable';
  const submissions = history ?? [];
  const { solvedProblemIds } = summarizePracticeHistory(submissions);
  const problemNames = new Map<string, string>(submissions.map(({ problem }) => [
    `${problem.contestId}${problem.index}`, problem.name,
  ]));
  const queued = new Set<string>();
  for (const { result, problemId, assistance, progress: { topic } } of feedback) {
    if (result === 'pass') {
      const counts = assistanceByTopic[topic] ??= { independent: 0, assisted: 0, unspecified: 0 };
      const bucket = assistance === 'assisted' || assistance === 'independent' ? assistance : 'unspecified';
      counts[bucket]++;
      continue;
    }
    if (result !== 'fail' || solvedProblemIds.has(problemId) || queued.has(problemId) || revision.length >= 5) continue;
    const match = /^(\d{1,9})([A-Z][A-Za-z0-9]{0,9})$/.exec(problemId);
    if (!match) continue;
    queued.add(problemId);
    revision.push({
      problemId,
      topic,
      title: problemNames.get(problemId) ?? `Problem ${problemId}`,
      url: `https://codeforces.com/contest/${match[1]}/problem/${match[2]}`,
    });
  }

  return { assistanceByTopic, revision, recentContest: summarizeLatestContest(submissions), codeforcesHandle: handle, codeforcesStatus };
}
