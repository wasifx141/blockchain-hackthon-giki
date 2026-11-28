-- AlterTable
ALTER TABLE "deployments" ADD COLUMN "gas_used" TEXT;
ALTER TABLE "deployments" ADD COLUMN "effective_gas_price" TEXT;
ALTER TABLE "deployments" ADD COLUMN "fee_wei" TEXT;
