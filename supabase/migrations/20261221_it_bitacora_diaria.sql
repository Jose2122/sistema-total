-- ============================================================================
-- Bitácora Diaria de Actividades de Soporte IT
-- Permite a los analistas de IT registrar sus actividades diarias con
-- corrección ortográfica automática y detección de departamento/sede.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.it_bitacora_diaria (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fecha DATE NOT NULL DEFAULT CURRENT_DATE,
  analista VARCHAR(150) NOT NULL DEFAULT 'SOPORTE IT',
  persona_atendida VARCHAR(160) NOT NULL DEFAULT 'GENERAL',
  departamento VARCHAR(120) NOT NULL DEFAULT 'SIN ASIGNAR',
  sucursal VARCHAR(40) NOT NULL DEFAULT 'MCBO',
  id_activo VARCHAR(40),
  categoria VARCHAR(60) NOT NULL DEFAULT 'Soporte Técnico',
  texto_original TEXT,
  actividad_formateada TEXT NOT NULL,
  correcciones_aplicadas INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_it_bitacora_diaria_fecha
  ON public.it_bitacora_diaria (fecha DESC, created_at DESC);

ALTER TABLE public.it_bitacora_diaria ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'it_bitacora_diaria'
      AND policyname = 'it_bitacora_diaria_auth_all'
  ) THEN
    CREATE POLICY "it_bitacora_diaria_auth_all"
      ON public.it_bitacora_diaria
      FOR ALL
      TO authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
