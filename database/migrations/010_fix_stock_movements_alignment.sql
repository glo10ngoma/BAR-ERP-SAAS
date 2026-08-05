-- BAR ERP SAAS - Migration 010
-- Alignement non destructif de stock_movements entre legacy article_id et modele BAR product_id.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'stock_movements'
      AND column_name = 'product_id'
  ) THEN
    UPDATE stock_movements sm
    SET product_id = COALESCE(sm.product_id, sm.article_id, l.article_id)
    FROM lots l
    WHERE sm.product_id IS NULL
      AND sm.lot_id = l.lot_id;

    UPDATE stock_movements sm
    SET product_id = COALESCE(sm.product_id, a.article_id)
    FROM articles a
    WHERE sm.product_id IS NULL
      AND sm.article_id = a.article_id;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'stock_movements'
      AND column_name = 'article_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE stock_movements
      ALTER COLUMN article_id DROP NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_stock_movements_reference_present'
      AND conrelid = 'stock_movements'::regclass
  ) THEN
    BEGIN
      ALTER TABLE stock_movements
        ADD CONSTRAINT chk_stock_movements_reference_present
        CHECK (product_id IS NOT NULL OR article_id IS NOT NULL OR lot_id IS NOT NULL) NOT VALID;
    EXCEPTION
      WHEN duplicate_object THEN
        NULL;
    END;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_stock_movements_reference_present'
      AND conrelid = 'stock_movements'::regclass
  ) THEN
    BEGIN
      ALTER TABLE stock_movements VALIDATE CONSTRAINT chk_stock_movements_reference_present;
    EXCEPTION
      WHEN others THEN
        RAISE NOTICE 'chk_stock_movements_reference_present could not be validated because legacy rows still need manual review.';
    END;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(tenant_id, product_id);
