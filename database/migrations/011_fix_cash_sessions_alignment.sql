-- BAR ERP SAAS - Migration 011
-- Alignement non destructif de cash_sessions entre legacy user_id et modele BAR opened_by.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cash_sessions'
      AND column_name = 'opened_by'
  ) AND EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cash_sessions'
      AND column_name = 'user_id'
  ) THEN
    UPDATE cash_sessions
    SET opened_by = user_id
    WHERE opened_by IS NULL
      AND user_id IS NOT NULL;

    UPDATE cash_sessions
    SET user_id = opened_by
    WHERE user_id IS NULL
      AND opened_by IS NOT NULL;
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'cash_sessions'
      AND column_name = 'user_id'
      AND is_nullable = 'NO'
  ) THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'cash_sessions'
        AND column_name = 'opened_by'
    ) THEN
      ALTER TABLE cash_sessions
        ALTER COLUMN user_id DROP NOT NULL;
    END IF;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_cash_sessions_opened_user_alignment'
      AND conrelid = 'cash_sessions'::regclass
  ) THEN
    BEGIN
      ALTER TABLE cash_sessions
        ADD CONSTRAINT chk_cash_sessions_opened_user_alignment
        CHECK (
          opened_by IS NOT NULL
          OR user_id IS NOT NULL
        ) NOT VALID;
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
    WHERE conname = 'chk_cash_sessions_opened_user_alignment'
      AND conrelid = 'cash_sessions'::regclass
  ) THEN
    BEGIN
      ALTER TABLE cash_sessions VALIDATE CONSTRAINT chk_cash_sessions_opened_user_alignment;
    EXCEPTION
      WHEN others THEN
        RAISE NOTICE 'chk_cash_sessions_opened_user_alignment could not be validated because legacy rows still need manual review.';
    END;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_cash_sessions_tenant_site_user
ON cash_sessions(tenant_id, site_id, user_id);
