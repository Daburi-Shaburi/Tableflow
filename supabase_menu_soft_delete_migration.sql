-- ==============================================================================
-- UNLTD 199 Samgyupsal Korean Grill House
-- Database Migration: Soft Delete for Menu Items
-- Preserves tbl_MenuItem rows referenced by historical orders/sales reports.
-- ==============================================================================

ALTER TABLE "tbl_MenuItem"
ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMPTZ DEFAULT NULL;

CREATE INDEX IF NOT EXISTS "idx_tbl_menuitem_active"
ON "tbl_MenuItem" ("item_name")
WHERE "deleted_at" IS NULL;

COMMENT ON COLUMN "tbl_MenuItem"."deleted_at" IS 'Timestamp when the menu item was soft-deleted by the Owner; NULL means active on the menu list.';
