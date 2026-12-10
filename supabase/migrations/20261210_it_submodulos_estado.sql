-- ============================================================================
-- CONTROL DE ESTADO DE SUBMÓDULOS DE GESTIÓN IT (ACTIVO / BETA / NO DISPONIBLE)
-- Total Clean, C.A. — Permite a los administradores marcar submódulos IT en
-- fase Beta o No disponible (en desarrollo) desde Gestión de Usuarios.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.it_submodulos_estado (
  id TEXT PRIMARY KEY,
  estado TEXT NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'beta', 'no_disponible')),
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.it_submodulos_estado ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'it_submodulos_estado' AND policyname = 'it_submodulos_estado_select_auth'
  ) THEN
    CREATE POLICY it_submodulos_estado_select_auth
      ON public.it_submodulos_estado FOR SELECT TO authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'it_submodulos_estado' AND policyname = 'it_submodulos_estado_write_auth'
  ) THEN
    CREATE POLICY it_submodulos_estado_write_auth
      ON public.it_submodulos_estado FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;
END $$;

INSERT INTO public.it_submodulos_estado (id, estado) VALUES
  ('it_dashboard', 'activo'),
  ('it_inventario', 'activo'),
  ('it_mantenimiento', 'activo'),
  ('it_documentos', 'activo'),
  ('it_clasificaciones', 'activo'),
  ('it_bitacora', 'activo')
ON CONFLICT (id) DO NOTHING;
