-- Persist the customer's connected wallet for MCP / Cursor deploys.
-- Address only — never a private key.

ALTER TABLE "users" ADD COLUMN "linked_wallet_address" TEXT;

CREATE INDEX "users_linked_wallet_address_idx" ON "users"("linked_wallet_address");
