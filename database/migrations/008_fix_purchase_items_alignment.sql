-- BAR ERP SAAS - Migration 008
-- Rend la compatibilite legacy plus robuste: la table purchase_items peut conserver product_id
-- meme si article_id n'existe pas encore pour un produit cree via l'UI BAR.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'purchase_items'
      AND column_name = 'article_id'
      AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE purchase_items
      ALTER COLUMN article_id DROP NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'purchase_items'
        AND column_name = 'product_id'
  ) THEN
    CREATE INDEX IF NOT EXISTS idx_purchase_items_tenant_product ON purchase_items (tenant_id, product_id);
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'purchase_items'
        AND column_name = 'article_id'
  ) AND EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'articles'
        AND column_name = 'article_id'
  ) AND EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'articles'
        AND column_name = 'tenant_id'
  ) THEN
    UPDATE purchase_items pi
    SET article_id = a.article_id
    FROM articles a
    WHERE pi.article_id IS NULL
      AND pi.product_id IS NOT NULL
      AND a.tenant_id = pi.tenant_id
      AND a.article_id = pi.product_id;
  END IF;
END $$;
