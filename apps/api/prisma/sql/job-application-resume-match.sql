-- Resume parse / JD match / AI analysis columns for JobApplication.
-- Safe to re-run: IF NOT EXISTS guards.
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "skillsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "matchScore" INTEGER;
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "matchJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "parseStatus" TEXT NOT NULL DEFAULT 'empty';
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "parseError" TEXT NOT NULL DEFAULT '';
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "aiAnalysisJson" TEXT NOT NULL DEFAULT '{}';
ALTER TABLE "JobApplication" ADD COLUMN IF NOT EXISTS "aiStatus" TEXT NOT NULL DEFAULT 'idle';
CREATE INDEX IF NOT EXISTS "JobApplication_companyId_matchScore_idx" ON "JobApplication"("companyId", "matchScore");
