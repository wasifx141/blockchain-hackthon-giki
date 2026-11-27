-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "DeploymentStatus" AS ENUM ('active', 'paused', 'archived');

-- CreateEnum
CREATE TYPE "ChatMessageRole" AS ENUM ('user', 'assistant', 'system');

-- CreateTable
CREATE TABLE "deployments" (
    "id" UUID NOT NULL,
    "wallet_address" TEXT NOT NULL,
    "contract_address" TEXT NOT NULL,
    "contract_name" TEXT NOT NULL,
    "chain_id" INTEGER NOT NULL,
    "tx_hash" TEXT NOT NULL,
    "abi" JSONB NOT NULL,
    "bytecode" TEXT,
    "source" TEXT,
    "summary" TEXT,
    "original_deployment_id" UUID,
    "status" "DeploymentStatus" NOT NULL DEFAULT 'active',
    "deployed_at" TIMESTAMPTZ(6) NOT NULL,
    "archived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "deployments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" UUID NOT NULL,
    "wallet_address" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New conversation',
    "preview" TEXT,
    "last_contract" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "role" "ChatMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "deployments_wallet_address_idx" ON "deployments"("wallet_address");

-- CreateIndex
CREATE INDEX "deployments_original_deployment_idx" ON "deployments"("original_deployment_id");

-- CreateIndex
CREATE UNIQUE INDEX "deployments_chain_contract_uid" ON "deployments"("chain_id", "contract_address");

-- CreateIndex
CREATE INDEX "chat_sessions_wallet_updated_idx" ON "chat_sessions"("wallet_address", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "chat_messages_session_created_idx" ON "chat_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
