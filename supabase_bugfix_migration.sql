-- ==============================================================================
-- UNLTD 199 Samgyupsal Korean Grill House
-- Database Migration: Inventory Soft-Delete, Transaction Reasons & Tableside Columns
-- Safe to run multiple times (uses IF NOT EXISTS).
-- ==============================================================================

-- 1. Enable soft-delete on tbl_Inventory so deleting an item preserves Stock History
ALTER TABLE "tbl_Inventory"
ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ DEFAULT NULL;

CREATE INDEX IF NOT EXISTS "idx_tbl_inventory_deleted_at"
  ON "tbl_Inventory" ("deleted_at");

-- 2. Store detailed stock adjustment reasons/notes alongside canonical adjustment_type
ALTER TABLE "tbl_InventoryTransaction"
ADD COLUMN IF NOT EXISTS "reason" TEXT DEFAULT NULL;

-- 3. Ensure tbl_Table and tbl_Order have DB-backed token/session columns (removes reliance on local file)
ALTER TABLE "tbl_Table"
ADD COLUMN IF NOT EXISTS "token" VARCHAR(64) UNIQUE;

ALTER TABLE "tbl_Table"
ADD COLUMN IF NOT EXISTS "current_session_id" VARCHAR(64);

ALTER TABLE "tbl_Order"
ADD COLUMN IF NOT EXISTS "session_id" VARCHAR(64);

UPDATE "tbl_Table"
SET "token" = substring(md5('tbl_salt_unltd199_' || "table_id"::text) from 1 for 10)
WHERE "token" IS NULL;

CREATE INDEX IF NOT EXISTS "idx_tbl_table_token" ON "tbl_Table" ("token");
CREATE INDEX IF NOT EXISTS "idx_tbl_order_session_id" ON "tbl_Order" ("table_id", "session_id");

-- 4. Enable soft-delete on tbl_Table so removing a table preserves past transactions, orders, and queues
ALTER TABLE "tbl_Table"
ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ DEFAULT NULL;

CREATE INDEX IF NOT EXISTS "idx_tbl_table_deleted_at"
  ON "tbl_Table" ("deleted_at");

-- 5. Store customer assistance reason on tbl_AssistanceRequest (without violating request_type CHECK constraint)
ALTER TABLE "tbl_AssistanceRequest"
ADD COLUMN IF NOT EXISTS "reason" TEXT DEFAULT NULL;
