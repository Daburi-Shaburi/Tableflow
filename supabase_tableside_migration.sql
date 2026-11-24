-- ==============================================================================
-- UNLTD 199 Samgyupsal Korean Grill House
-- Database Migration: Tableside Token & Session Tracking
-- Reuses existing tbl_Table.table_status ('Available' | 'Occupied'). No new statuses added.
-- ==============================================================================

-- 1. Add stable QR 'token' and active 'current_session_id' columns to tbl_Table
ALTER TABLE "tbl_Table"
ADD COLUMN IF NOT EXISTS "token" VARCHAR(64) UNIQUE;

ALTER TABLE "tbl_Table"
ADD COLUMN IF NOT EXISTS "current_session_id" VARCHAR(64);

-- 2. Add 'session_id' column to tbl_Order so orders belong to a specific table sitting
ALTER TABLE "tbl_Order"
ADD COLUMN IF NOT EXISTS "session_id" VARCHAR(64);

-- 3. Populate tokens for existing tables that do not have one yet
UPDATE "tbl_Table"
SET "token" = substring(md5('tbl_salt_unltd199_' || "table_id"::text) from 1 for 10)
WHERE "token" IS NULL;

-- 4. Indexes for fast lookup
CREATE INDEX IF NOT EXISTS "idx_tbl_table_token" ON "tbl_Table" ("token");
CREATE INDEX IF NOT EXISTS "idx_tbl_order_session_id" ON "tbl_Order" ("table_id", "session_id");

COMMENT ON COLUMN "tbl_Table"."token" IS 'Stable unique token for the printed table QR code (/t/<token>).';
COMMENT ON COLUMN "tbl_Table"."current_session_id" IS 'Session ID created when Front Desk opens the table (OCCUPIED) and cleared when closed (AVAILABLE).';
COMMENT ON COLUMN "tbl_Order"."session_id" IS 'Active table session ID that this order belongs to.';
