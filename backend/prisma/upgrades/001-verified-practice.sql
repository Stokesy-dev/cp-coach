BEGIN;

SET LOCAL lock_timeout = '5s';

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "progressSyncedAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "PracticeFeedback" (
    "progressId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "problemId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "assistance" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PracticeFeedback_pkey" PRIMARY KEY ("progressId", "handle", "problemId"),
    CONSTRAINT "PracticeFeedback_progressId_fkey"
        FOREIGN KEY ("progressId") REFERENCES "RoadmapProgress"("id")
        ON DELETE CASCADE ON UPDATE CASCADE
);

COMMIT;
