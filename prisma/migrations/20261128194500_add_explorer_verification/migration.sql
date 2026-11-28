-- CreateEnum
CREATE TYPE "ExplorerVerificationStatus" AS ENUM ('unverified', 'pending', 'verified', 'failed');

-- AlterTable
ALTER TABLE "deployments" ADD COLUMN "compiler" JSONB;
ALTER TABLE "deployments" ADD COLUMN "constructor_args" JSONB;
ALTER TABLE "deployments" ADD COLUMN "verified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "deployments" ADD COLUMN "verification_status" "ExplorerVerificationStatus" NOT NULL DEFAULT 'unverified';
ALTER TABLE "deployments" ADD COLUMN "verification_guid" TEXT;
ALTER TABLE "deployments" ADD COLUMN "verification_error" TEXT;
ALTER TABLE "deployments" ADD COLUMN "verified_at" TIMESTAMPTZ(6);
