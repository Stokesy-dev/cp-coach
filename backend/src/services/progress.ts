import type { Prisma } from '@prisma/client';
import prisma from '../lib/prisma';
import { summarizePracticeHistory } from './practiceHistory';
import type { CFSubmission } from './codeforces';
import { adjustTargetRating } from './rating';

export type Assistance = 'assisted' | 'independent';

// Sync and feedback take the same account lock before touching progress rows.
async function lockAccount(tx: Prisma.TransactionClient, userId: string) {
  const [account] = await tx.$queryRaw<{ codeforcesHandle: string | null; progressSyncedAt: Date | null }[]>
    `SELECT "codeforcesHandle", "progressSyncedAt" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
  return account;
}

export function syncProgress(userId: string, handle: string, submissions: CFSubmission[],
                             startedAt: Date, refreshOnly = false) {
  const { progress: summary } = summarizePracticeHistory(submissions);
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
