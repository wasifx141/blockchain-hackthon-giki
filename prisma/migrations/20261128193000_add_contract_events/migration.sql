-- On-chain activity feed: indexed contract events per deployment.

ALTER TABLE "deployments" ADD COLUMN "last_indexed_block" TEXT;

CREATE TABLE "contract_events" (
    "id" UUID NOT NULL,
    "deployment_id" UUID NOT NULL,
    "event_name" TEXT NOT NULL,
    "args" JSONB NOT NULL,
    "tx_hash" TEXT NOT NULL,
    "block_number" TEXT NOT NULL,
    "log_index" INTEGER NOT NULL,
    "timestamp" TIMESTAMPTZ(6) NOT NULL,
    "user_address" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contract_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contract_events_deployment_tx_log_uid" ON "contract_events"("deployment_id", "tx_hash", "log_index");

CREATE INDEX "contract_events_deployment_timestamp_idx" ON "contract_events"("deployment_id", "timestamp" DESC);

CREATE INDEX "contract_events_event_name_idx" ON "contract_events"("event_name");

ALTER TABLE "contract_events" ADD CONSTRAINT "contract_events_deployment_id_fkey" FOREIGN KEY ("deployment_id") REFERENCES "deployments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
