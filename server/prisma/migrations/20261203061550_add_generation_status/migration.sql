-- CreateEnum
CREATE TYPE "GenerationStatus" AS ENUM ('IDLE', 'GENERATING', 'STOPPED', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "WebsiteProject" ADD COLUMN     "generationStatus" "GenerationStatus" NOT NULL DEFAULT 'IDLE';

-- Backfill existing projects (new column defaults everything to IDLE)
UPDATE "WebsiteProject" SET "generationStatus" = 'COMPLETED' WHERE "current_code" IS NOT NULL;
UPDATE "WebsiteProject" SET "generationStatus" = 'FAILED' WHERE "current_code" IS NULL;
