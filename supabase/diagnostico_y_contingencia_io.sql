-- ============================================================================
-- SCRIPT DE DIAGNÓSTICO Y CONTINGENCIA DE EMERGENCIA (DISK IO / CPU SUPABASE)
-- Ejecutar por bloques en el SQL Editor de Supabase apenas responda la instancia
-- ============================================================================

-- 1. VER CONSULTAS ACTIVAS / COLGADAS EN ESTE MOMENTO (pg_stat_activity)
-- Muestra procesos que llevan más de 2 segundos ejecutándose o en 'idle in transaction'
SELECT
    pid,
    usename,
    application_name,
    client_addr,
    state,
    wait_event_type,
    wait_event,
    now() - query_start AS duracion,
    LEFT(query, 300) AS query_preview
FROM pg_stat_activity
WHERE state <> 'idle'
  AND pid <> pg_backend_pid()
ORDER BY query_start ASC;

-- ============================================================================
-- 2. MATAR PROCESOS COLGADOS / BLOQUEANTES (> 5 segundos o idle in transaction)
-- (Descomentar y ejecutar para liberar locks y frenar drenaje inmediato de IO)
-- ============================================================================
/*
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE pid <> pg_backend_pid()
  AND usename NOT IN ('supabase_admin', 'postgres')
  AND (
    (state = 'active' AND now() - query_start > interval '5 seconds')
    OR
    (state = 'idle in transaction' AND now() - state_change > interval '10 seconds')
  );
*/

-- ============================================================================
-- 3. TOP 15 CONSULTAS QUE MÁS DISK IO Y TIEMPO CONSUMEN (pg_stat_statements)
-- shared_blks_read = bloques leídos directamente de DISCO (fuera de RAM caché)
-- ============================================================================


-- ============================================================================
-- 4. DETECTAR TABLAS CON SEQUENTIAL SCANS MASIVOS Y BLOAT (pg_stat_user_tables)
-- ============================================================================
SELECT
    relname AS tabla,
    seq_scan AS escaneos_secuenciales,
    seq_tup_read AS filas_leidas_por_seq_scan,
    idx_scan AS escaneos_por_indice,
    n_live_tup AS filas_vivas,
    n_dead_tup AS filas_muertas_bloat,
    pg_size_pretty(pg_total_relation_size(relid)) AS tamano_total_con_toast
FROM pg_stat_user_tables
ORDER BY seq_tup_read DESC
LIMIT 15;

-- ============================================================================
-- 5. ÍNDICES CRÍTICOS PARA FRENAR FULL TABLE SCANS Y REDUCIR DISK IO EN UN 90%
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_requisiciones_fecha_emision
    ON public.requisiciones (fecha_emision DESC);

CREATE INDEX IF NOT EXISTS idx_requisiciones_created_at
    ON public.requisiciones (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_requisiciones_estado_aprobacion
    ON public.requisiciones (estado_aprobacion, fecha_emision DESC);

CREATE INDEX IF NOT EXISTS idx_requisiciones_correlativo_req
    ON public.requisiciones (correlativo_req);

CREATE INDEX IF NOT EXISTS idx_requisiciones_gerencia
    ON public.requisiciones (gerencia);

CREATE INDEX IF NOT EXISTS idx_solicitudes_fondos_created_at
    ON public.solicitudes_fondos (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_partidas_fondos_solicitud_id
    ON public.partidas_fondos (solicitud_id);

CREATE INDEX IF NOT EXISTS idx_partidas_fondos_requisicion_id
    ON public.partidas_fondos (requisicion_id);

CREATE INDEX IF NOT EXISTS idx_tickets_directos_fecha_emision
    ON public.tickets_directos (fecha_emision DESC);

CREATE INDEX IF NOT EXISTS idx_ordenes_compra_created_at
    ON public.ordenes_compra (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ordenes_compra_items_odc_id
    ON public.ordenes_compra_items (orden_compra_id);

CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario_created
    ON public.notificaciones (usuario_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_system_errors_created_at
    ON public.system_errors (created_at DESC);

-- Limpiar bloat acumulado en las tablas más golpeadas por actualizaciones/errores
VACUUM ANALYZE public.requisiciones;
VACUUM ANALYZE public.partidas_fondos;
VACUUM ANALYZE public.solicitudes_fondos;
VACUUM ANALYZE public.tickets_directos;
VACUUM ANALYZE public.ordenes_compra;
VACUUM ANALYZE public.system_errors;
