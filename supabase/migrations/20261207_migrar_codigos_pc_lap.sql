-- ============================================================================
-- MIGRACIÓN DE CÓDIGOS EXISTENTES: TC-MCBO / TC-CB  -->  TC-PC-### / TC-LAP-###
-- Total Clean, C.A.
-- Seguro y atómico:
--  1. Renumera los 36 equipos existentes a TC-PC-001..016 y TC-LAP-001..020.
--  2. Actualiza automáticamente bitacora_movimientos.id_activo al nuevo código.
--  3. Monitores, Impresoras y UPS mantienen su vínculo intacto (usan UUID).
-- ============================================================================

DO $$
DECLARE
  rec RECORD;
  v_pc_seq INT := 0;
  v_lap_seq INT := 0;
  v_nuevo_cod TEXT;
BEGIN
  -- Obtener el máximo ya existente por si ya hubiera algún TC-PC- o TC-LAP-
  SELECT COALESCE(MAX(
    CASE WHEN id_activo ~ '^TC-PC-[0-9]+$' THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
  ), 0) INTO v_pc_seq FROM public.equipos_computo;

  SELECT COALESCE(MAX(
    CASE WHEN id_activo ~ '^TC-LAP-[0-9]+$' THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
  ), 0) INTO v_lap_seq FROM public.equipos_computo;

  -- Renumerar en orden determinístico (primero MCBO, luego Campo Boscán)
  FOR rec IN
    SELECT id, id_activo AS viejo_cod, tipo
    FROM public.equipos_computo
    WHERE id_activo LIKE 'TC-MCBO-%' OR id_activo LIKE 'TC-CB-%'
    ORDER BY
      CASE WHEN sucursal = 'MCBO' THEN 1 ELSE 2 END,
      id_activo
  LOOP
    IF rec.tipo = 'LAPTOP' THEN
      v_lap_seq := v_lap_seq + 1;
      v_nuevo_cod := 'TC-LAP-' || LPAD(v_lap_seq::TEXT, 3, '0');
    ELSE
      v_pc_seq := v_pc_seq + 1;
      v_nuevo_cod := 'TC-PC-' || LPAD(v_pc_seq::TEXT, 3, '0');
    END IF;

    UPDATE public.equipos_computo
    SET id_activo = v_nuevo_cod
    WHERE id = rec.id;

    UPDATE public.bitacora_movimientos
    SET id_activo = v_nuevo_cod
    WHERE id_activo = rec.viejo_cod;
  END LOOP;
END $$;

-- Verificación final de códigos actualizados
SELECT id_activo, tipo, sucursal, departamento, responsable
FROM public.equipos_computo
ORDER BY tipo, id_activo;
