-- ============================================================================
-- LIMPIEZA DE MANTENIMIENTO INICIAL EN EQUIPOS DE CÓMPUTO (PC Y LAPTOPS)
-- Total Clean, C.A. — Ninguna PC ni Laptop tiene mantenimiento ejecutado aún,
-- por lo que ultimo_mtto y proximo_mtto deben permanecer en NULL hasta que se
-- registre un mantenimiento preventivo real.
-- ============================================================================

-- 1. Quitar el DEFAULT CURRENT_DATE en equipos_computo.ultimo_mtto
ALTER TABLE public.equipos_computo
  ALTER COLUMN ultimo_mtto DROP DEFAULT;

-- 2. Actualizar el trigger para respetar ultimo_mtto = NULL (sin auto-llenar fecha)
CREATE OR REPLACE FUNCTION public.fn_it_sync_mantenimiento()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN
    IF TG_TABLE_NAME = 'equipos_computo' THEN
      NEW.frecuencia_dias := CASE WHEN NEW.sucursal = 'CAMPO BOSCAN' THEN 120 ELSE 180 END;
    ELSIF TG_TABLE_NAME = 'monitores' THEN
      NEW.frecuencia_dias := 365;
    ELSIF TG_TABLE_NAME = 'impresoras' THEN
      NEW.frecuencia_dias := 90;
    ELSIF TG_TABLE_NAME = 'camaras_cctv' THEN
      NEW.frecuencia_dias := CASE WHEN NEW.sucursal = 'CAMPO BOSCAN' THEN 120 ELSE 180 END;
    ELSE
      NEW.frecuencia_dias := 180;
    END IF;
  END IF;

  IF NEW.ultimo_mtto IS NULL THEN
    NEW.proximo_mtto := NULL;
  ELSE
    NEW.proximo_mtto := NEW.ultimo_mtto + NEW.frecuencia_dias;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Limpiar ultimo_mtto y proximo_mtto de PCs/Laptops sin mantenimiento preventivo en bitácora
UPDATE public.equipos_computo e
SET ultimo_mtto = NULL,
    proximo_mtto = NULL
WHERE NOT EXISTS (
  SELECT 1
  FROM public.bitacora_movimientos b
  WHERE UPPER(TRIM(b.id_activo)) = UPPER(TRIM(e.id_activo))
    AND UPPER(COALESCE(b.tipo_movimiento::text, '')) LIKE '%MANTENIMIENTO%'
);
