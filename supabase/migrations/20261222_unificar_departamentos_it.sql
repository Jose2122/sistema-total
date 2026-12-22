-- ============================================================================
-- Unificación de Departamentos en Gestión IT
-- 1) SISTEMAS + SOPORTE E IT           -> SISTEMAS Y SOPORTE IT
-- 2) RRLL + RRHH                       -> RRHH / RRLL
-- 3) MANTENIMIENTO MECÁNICO + MTTO     -> MANTENIMIENTO
-- 4) Todos los SIAHO (Excelencia/Vac)  -> SIAHO
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
  col TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'equipos_computo',
    'monitores',
    'impresoras',
    'red_infraestructura',
    'energia_ups',
    'accesorios_movilidad',
    'bitacora_movimientos',
    'it_bitacora_diaria'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      -- 1. SISTEMAS + SOPORTE E IT -> SISTEMAS Y SOPORTE IT
      EXECUTE format(
        $q$
        UPDATE public.%I
        SET departamento = 'SISTEMAS Y SOPORTE IT'
        WHERE UPPER(TRIM(COALESCE(departamento, ''))) IN (
          'SISTEMAS',
          'SOPORTE E IT',
          'SOPORTE IT',
          'SISTEMAS / SOPORTE IT',
          'SERVIDOR DE SISTEMAS',
          'SERVIDOR DE ARCHIVOS'
        )
        $q$, tbl
      );

      -- 2. RRLL + RRHH -> RRHH / RRLL
      EXECUTE format(
        $q$
        UPDATE public.%I
        SET departamento = 'RRHH / RRLL'
        WHERE UPPER(TRIM(COALESCE(departamento, ''))) IN (
          'RRHH',
          'RRLL',
          'RRHH / RRLL',
          'RECURSOS HUMANOS',
          'RELACIONES LABORALES'
        )
        $q$, tbl
      );

      -- 3. MANTENIMIENTO MECÁNICO -> MANTENIMIENTO
      EXECUTE format(
        $q$
        UPDATE public.%I
        SET departamento = 'MANTENIMIENTO'
        WHERE UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%MECANIC%%'
           OR UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%MECÁNICO%%'
           OR UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%MTTO. MECA%%'
           OR UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%MTTO MECA%%'
           OR UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%MTRTO. MECA%%'
        $q$, tbl
      );

      -- 4. Todos los SIAHO -> SIAHO
      EXECUTE format(
        $q$
        UPDATE public.%I
        SET departamento = 'SIAHO'
        WHERE UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%SIAHO%%'
           OR UPPER(TRIM(COALESCE(departamento, ''))) LIKE '%%SIAOH%%'
        $q$, tbl
      );
    END IF;
  END LOOP;

  -- Tabla equipos_inactivos (columna departamento_origen)
  IF to_regclass('public.equipos_inactivos') IS NOT NULL THEN
    UPDATE public.equipos_inactivos
    SET departamento_origen = 'SISTEMAS Y SOPORTE IT'
    WHERE UPPER(TRIM(COALESCE(departamento_origen, ''))) IN ('SISTEMAS', 'SOPORTE E IT', 'SOPORTE IT', 'SERVIDOR DE SISTEMAS', 'SERVIDOR DE ARCHIVOS');

    UPDATE public.equipos_inactivos
    SET departamento_origen = 'RRHH / RRLL'
    WHERE UPPER(TRIM(COALESCE(departamento_origen, ''))) IN ('RRHH', 'RRLL', 'RECURSOS HUMANOS', 'RELACIONES LABORALES');

    UPDATE public.equipos_inactivos
    SET departamento_origen = 'MANTENIMIENTO'
    WHERE UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%MECANIC%'
       OR UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%MECÁNICO%'
       OR UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%MTTO. MECA%'
       OR UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%MTTO MECA%'
       OR UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%MTRTO. MECA%';

    UPDATE public.equipos_inactivos
    SET departamento_origen = 'SIAHO'
    WHERE UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%SIAHO%'
       OR UPPER(TRIM(COALESCE(departamento_origen, ''))) LIKE '%SIAOH%';
  END IF;
END $$;

-- Verificación rápida de departamentos resultantes en equipos_computo:
SELECT departamento, COUNT(*) AS total
FROM public.equipos_computo
GROUP BY departamento
ORDER BY departamento;
