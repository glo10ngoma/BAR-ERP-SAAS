-- BAR ERP SAAS - Migration 009
-- Alignment stock legacy sans suppression de donnees au moment de l'application.
-- Ajoute une fonction SQL pour obtenir ou creer un lot technique en compatibilite legacy.

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION ensure_stock_default_lot(p_product_id UUID, p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
AS $$
DECLARE
  v_lot_id UUID;
  v_article_id UUID;
  v_purchase_price NUMERIC(14,2);
  v_sale_price NUMERIC(14,2);
BEGIN
  SELECT lot_id INTO v_lot_id
  FROM lots l
  WHERE l.article_id = p_product_id
    AND l.lot_number = CONCAT(''DEFAULT-'', p_product_id::TEXT)
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_lot_id IS NOT NULL THEN
    RETURN v_lot_id;
  END IF;

  SELECT article_id INTO v_article_id
  FROM articles
  WHERE article_id = p_product_id
  LIMIT 1;

  IF v_article_id IS NULL THEN
    SELECT article_id INTO v_article_id
    FROM articles
    WHERE tenant_id = p_tenant_id
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  IF v_article_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT purchase_price, sale_price
  INTO v_purchase_price, v_sale_price
  FROM products
  WHERE product_id = p_product_id
  LIMIT 1;

  INSERT INTO lots (
    article_id,
    lot_number,
    tenant_id,
    expiry_date,
    is_blocked,
    purchase_price,
    selling_price,
    created_at
  )
  VALUES (
    v_article_id,
    CONCAT(''DEFAULT-'', p_product_id::TEXT),
    p_tenant_id,
    CURRENT_DATE + INTERVAL ''1 year'',
    false,
    COALESCE(v_purchase_price, 0),
    COALESCE(v_sale_price, COALESCE(v_purchase_price, 0)),
    NOW()
  )
  ON CONFLICT (article_id, lot_number) DO NOTHING;

  SELECT lot_id INTO v_lot_id
  FROM lots
  WHERE article_id = v_article_id
    AND lot_number = CONCAT(''DEFAULT-'', p_product_id::TEXT)
  ORDER BY created_at ASC
  LIMIT 1;

  RETURN v_lot_id;
END $$;

CREATE INDEX IF NOT EXISTS idx_lots_article_id ON lots (article_id);

CREATE INDEX IF NOT EXISTS idx_stocks_tenant_site_lot
ON stocks (tenant_id, site_id, lot_id);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = ''public''
      AND table_name = ''stocks''
      AND column_name = ''product_id''
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes WHERE schemaname = ''public'' AND indexname = ''uq_stocks_tenant_site_product''
    ) AND NOT EXISTS (
      SELECT 1
      FROM stocks
      GROUP BY tenant_id, site_id, product_id
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX uq_stocks_tenant_site_product
      ON stocks (tenant_id, site_id, product_id)
      WHERE product_id IS NOT NULL;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = ''public''
      AND table_name = ''stocks''
      AND column_name = ''lot_id''
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes WHERE schemaname = ''public'' AND indexname = ''uq_stocks_tenant_site_lot''
    ) AND NOT EXISTS (
      SELECT 1
      FROM stocks
      GROUP BY tenant_id, site_id, lot_id
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX uq_stocks_tenant_site_lot
      ON stocks (tenant_id, site_id, lot_id)
      WHERE lot_id IS NOT NULL;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'uq_stocks_site_lot'
    ) AND NOT EXISTS (
      SELECT 1
      FROM stocks
      GROUP BY site_id, lot_id
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX uq_stocks_site_lot
      ON stocks (site_id, lot_id)
      WHERE lot_id IS NOT NULL;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = ''public''
      AND table_name = ''stock_movements''
      AND column_name = ''lot_id''
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_indexes WHERE schemaname = ''public'' AND indexname = ''idx_stock_movements_tenant_site_lot''
    ) THEN
      CREATE INDEX idx_stock_movements_tenant_site_lot
      ON stock_movements (tenant_id, site_id, lot_id);
    END IF;
  END IF;
END $$;

