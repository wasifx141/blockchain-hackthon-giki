-- CreateEnum
CREATE TYPE "McpPrepStatus" AS ENUM ('drafting', 'needs_input', 'compiled', 'awaiting_approval', 'opened', 'deployed', 'expired', 'failed');

-- CreateTable
CREATE TABLE "mcp_api_keys" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'Cursor',
    "key_prefix" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "mcp_api_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_prep_sessions" (
    "id" UUID NOT NULL,
    "api_key_id" UUID NOT NULL,
    "status" "McpPrepStatus" NOT NULL DEFAULT 'drafting',
    "source" TEXT,
    "contract_name" TEXT,
    "chain_id" INTEGER,
    "summary" TEXT,
    "simulation" JSONB,
    "warnings" JSONB,
    "deploy_hints" JSONB,
    "compile_fix_used" BOOLEAN NOT NULL DEFAULT false,
    "last_error" JSONB,
    "approval_token_hash" TEXT,
    "approval_token" TEXT,
    "approval_expires_at" TIMESTAMPTZ(6),
    "opened_at" TIMESTAMPTZ(6),
    "deployment_id" UUID,
    "turn_lock" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "mcp_prep_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mcp_chat_messages" (
    "id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "role" "ChatMessageRole" NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mcp_chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mcp_api_keys_key_hash_key" ON "mcp_api_keys"("key_hash");

-- CreateIndex
CREATE INDEX "mcp_api_keys_prefix_idx" ON "mcp_api_keys"("key_prefix");

-- CreateIndex
CREATE UNIQUE INDEX "mcp_prep_sessions_approval_token_hash_key" ON "mcp_prep_sessions"("approval_token_hash");

-- CreateIndex
CREATE INDEX "mcp_prep_sessions_key_updated_idx" ON "mcp_prep_sessions"("api_key_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "mcp_chat_messages_session_created_idx" ON "mcp_chat_messages"("session_id", "created_at");

-- AddForeignKey
ALTER TABLE "mcp_prep_sessions" ADD CONSTRAINT "mcp_prep_sessions_api_key_id_fkey" FOREIGN KEY ("api_key_id") REFERENCES "mcp_api_keys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mcp_chat_messages" ADD CONSTRAINT "mcp_chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "mcp_prep_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
