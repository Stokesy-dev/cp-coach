import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { roadmapTopics, topicToTags } from '../config/roadmap';
import type { CFSubmission } from './codeforces';
import { adjustTargetRating, calculateInitialTargetRating } from './rating';

type Problem = CFSubmission['problem'];
export type Assistance = 'assisted' | 'independent';

function summarize(submissions: CFSubmission[]) {
  const byProblem = new Map<string, { problem: Problem; solved: boolean }>();
  const submissionIds = new Set<number>();
  for (const { id, problem, verdict } of submissions) {
    if (!verdict || verdict === 'TESTING' || verdict === 'SKIPPED' ||
        !problem.contestId || !problem.index || submissionIds.has(id)) continue;
    submissionIds.add(id);
    const key = `${problem.contestId}${problem.index}`;
    const previous = byProblem.get(key);
    if (!previous || (verdict === 'OK' && !previous.solved)) {
      byProblem.set(key, { problem, solved: verdict === 'OK' });
    }
  }
  const problems = [...byProblem.values()];
  const solvedRatings = problems.flatMap(({ problem, solved }) =>
    solved && problem.rating != null ? [problem.rating] : []);
  return roadmapTopics.map(topic => {
    const attempted = problems.filter(({ problem }) =>
      problem.tags?.some(tag => topicToTags[topic].includes(tag)));
    const solved = attempted.filter(problem => problem.solved);
    const ratings = solved.flatMap(({ problem }) => problem.rating == null ? [] : [problem.rating]);
    return {
      topic,
      attemptedCount: attempted.length,
      solvedCount: solved.length,
      targetRating: calculateInitialTargetRating(ratings, solvedRatings),
    };
  });
}

// Sync and feedback take the same account lock before touching progress rows.
async function lockAccount(tx: Prisma.TransactionClient, userId: string) {
  const [account] = await tx.$queryRaw<{ codeforcesHandle: string | null; progressSyncedAt: Date | null }[]>
    `SELECT "codeforcesHandle", "progressSyncedAt" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  return account;
}

export function syncProgress(userId: string, handle: string, submissions: CFSubmission[],
                             startedAt: Date, refreshOnly = false) {
  const summary = summarize(submissions);
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, userId);
    if (!account) return null;
    const handleChanged = account.codeforcesHandle?.toLowerCase() !== handle.toLowerCase();
    if (handleChanged && (refreshOnly ||
        (account.progressSyncedAt && account.progressSyncedAt >= startedAt))) return 'handle_changed' as const;
    if (account.progressSyncedAt && account.progressSyncedAt >= startedAt) {
      return { applied: false, syncedAt: account.progressSyncedAt };
    }
    for (const { topic, targetRating, ...counts } of summary) {
      await tx.roadmapProgress.upsert({
        where: { userId_topic: { userId, topic } },
        create: { userId, topic, targetRating, ...counts },
        update: handleChanged ? { targetRating, ...counts } : counts,
      });
    }
    await tx.user.update({ where: { id: userId }, data: { codeforcesHandle: handle, progressSyncedAt: startedAt } });
    return { applied: true, syncedAt: startedAt };
  });
}

export function recordFeedback(userId: string, topic: string, problemId: string,
                               result: 'pass' | 'fail', expectedHandle: string, assistance?: Assistance) {
  return prisma.$transaction(async tx => {
    const account = await lockAccount(tx, userId);
    const handle = account?.codeforcesHandle?.toLowerCase();
    if (!handle) return null;
    if (handle !== expectedHandle.toLowerCase()) return 'handle_changed' as const;
    const progress = await tx.roadmapProgress.findUnique({ where: { userId_topic: { userId, topic } } });
    if (!progress) return null;
    const { count } = await tx.practiceFeedback.createMany({
      data: { progressId: progress.id, handle, problemId, result, assistance },
      skipDuplicates: true,
    });
    if (count === 0) return { recorded: false, newTargetRating: progress.targetRating };
    const newTargetRating = adjustTargetRating(progress.targetRating, result);
    await tx.roadmapProgress.update({ where: { id: progress.id }, data: { targetRating: newTargetRating } });
    return { recorded: true, newTargetRating };
  });
}
