-- ============================================================================
-- Fix RLS INSERT/SELECT/UPDATE para public.tickets_directos
-- Permite que cualquier usuario autenticado en SITC pueda emitir tickets
-- sin fallar con: "new row violates row-level security policy for table tickets_directos"
-- ============================================================================

ALTER TABLE public.tickets_directos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'tickets_directos'
      AND policyname = 'tickets_directos_insert_authenticated'
  ) THEN
    CREATE POLICY "tickets_directos_insert_authenticated"
      ON public.tickets_directos
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'tickets_directos'
      AND policyname = 'tickets_directos_select_authenticated'
  ) THEN
    CREATE POLICY "tickets_directos_select_authenticated"
      ON public.tickets_directos
      FOR SELECT
      TO authenticated
      USING (auth.uid() IS NOT NULL);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'tickets_directos'
      AND policyname = 'tickets_directos_update_authenticated'
  ) THEN
    CREATE POLICY "tickets_directos_update_authenticated"
      ON public.tickets_directos
      FOR UPDATE
      TO authenticated
      USING (auth.uid() IS NOT NULL)
      WITH CHECK (auth.uid() IS NOT NULL);
  END IF;
END $$;
