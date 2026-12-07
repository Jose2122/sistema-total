-- ============================================================================
-- MIGRACIÓN INCREMENTAL v3 — REESTRUCTURACIÓN DE CATÁLOGO Y CORRELATIVOS IT
-- Total Clean, C.A. (MCBO & CAMPO BOSCAN)
-- Fecha: 2026-12-07
-- Segura e idempotente: NO borra los 82 activos ya cargados.
-- ============================================================================

-- 1. AMPLIAR ENUMS EXISTENTES
ALTER TYPE public.it_categoria_red_infra ADD VALUE IF NOT EXISTS 'SERVIDOR FISICO';
ALTER TYPE public.it_categoria_energia ADD VALUE IF NOT EXISTS 'REGLETA / PROTECTOR';
ALTER TYPE public.it_tipo_camara ADD VALUE IF NOT EXISTS 'BIOMETRICO / HUELLERO';

DO $$ BEGIN
  CREATE TYPE public.it_categoria_accesorio AS ENUM (
    'CLL', -- Teléfono Celular Corporativo
    'PRY', -- Proyector / Video Beam
    'TCL', -- Teclado
    'MOU', -- Mouse
    'CRG', -- Cargador / Adaptador de Corriente
    'PDV', -- Pendrive / Memoria USB
    'BDL', -- Batería Laptop
    'CRT'  -- Cornetas / Altavoces
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. ACTUALIZAR TRIGGERS DE CORRELATIVOS (OPCIÓN 2: TC-[TIPO]-###)
-- ============================================================================

-- 2.1 Equipos de Cómputo: TC-PC-### / TC-LAP-### (respeta códigos históricos ya cargados)
CREATE OR REPLACE FUNCTION public.fn_it_equipos_computo_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    v_prefijo := CASE WHEN NEW.tipo = 'LAPTOP' THEN 'TC-LAP-' ELSE 'TC-PC-' END;
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_' || v_prefijo));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ ('^' || v_prefijo || '[0-9]+$') THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.equipos_computo WHERE id_activo LIKE v_prefijo || '%';
    NEW.id_activo := v_prefijo || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN
    NEW.frecuencia_dias := CASE WHEN NEW.sucursal = 'CAMPO BOSCAN' THEN 120 ELSE 180 END;
  END IF;

  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2.2 Infraestructura de Red y Servidores: TC-RED / TC-SW / TC-AP / TC-STK / TC-SRV
CREATE OR REPLACE FUNCTION public.fn_it_red_infra_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    v_prefijo := CASE NEW.categoria::TEXT
      WHEN 'SWITCH' THEN 'TC-SW-'
      WHEN 'ACCESS POINT' THEN 'TC-AP-'
      WHEN 'STARLINK' THEN 'TC-STK-'
      WHEN 'SERVIDOR FISICO' THEN 'TC-SRV-'
      ELSE 'TC-RED-'
    END;
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_' || v_prefijo));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ ('^' || v_prefijo || '[0-9]+$') THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.red_infraestructura WHERE id_activo LIKE v_prefijo || '%';
    NEW.id_activo := v_prefijo || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN NEW.frecuencia_dias := 180; END IF;
  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2.3 Energía y Protección: TC-UPS-### / TC-PRT-###
CREATE OR REPLACE FUNCTION public.fn_it_energia_ups_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    v_prefijo := CASE
      WHEN NEW.categoria::TEXT IN ('REGLETA / PROTECTOR', 'REGULADOR') THEN 'TC-PRT-'
      ELSE 'TC-UPS-'
    END;
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_' || v_prefijo));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ ('^' || v_prefijo || '[0-9]+$') THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.energia_ups WHERE id_activo LIKE v_prefijo || '%';
    NEW.id_activo := v_prefijo || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN NEW.frecuencia_dias := 180; END IF;
  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 2.4 Seguridad y Control (Cámaras CCTV y Biométricos): TC-CMR-### / TC-HLL-### / TC-NVR-###
CREATE OR REPLACE FUNCTION public.fn_it_camaras_cctv_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_camara IS NULL OR BTRIM(NEW.id_camara) = '' THEN
    v_prefijo := CASE
      WHEN NEW.tipo::TEXT = 'BIOMETRICO / HUELLERO' THEN 'TC-HLL-'
      WHEN NEW.tipo::TEXT IN ('DVR / NVR', 'DISCO CCTV') THEN 'TC-NVR-'
      ELSE 'TC-CMR-'
    END;
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_' || v_prefijo));
    SELECT COALESCE(MAX(
      CASE WHEN id_camara ~ ('^' || v_prefijo || '[0-9]+$') THEN SUBSTRING(id_camara FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.camaras_cctv WHERE id_camara LIKE v_prefijo || '%';
    NEW.id_camara := v_prefijo || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN
    NEW.frecuencia_dias := CASE WHEN NEW.sucursal = 'CAMPO BOSCAN' THEN 120 ELSE 180 END;
  END IF;

  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 3. NUEVA TABLA: MOVILIDAD, ACCESORIOS Y PERIFÉRICOS (CLL, PRY, TCL, MOU, CRG, PDV, BDL, CRT)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.accesorios_movilidad (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_activo VARCHAR(30) UNIQUE NOT NULL,
  fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  categoria public.it_categoria_accesorio NOT NULL DEFAULT 'CLL',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  responsable VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  equipo_asociado_id UUID REFERENCES public.equipos_computo(id) ON DELETE SET NULL,
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  serial VARCHAR(120) DEFAULT 'SIN SERIAL',
  detalle_adicional VARCHAR(200) DEFAULT '',
  estado public.it_estado_operativo NOT NULL DEFAULT 'OPERATIVO',
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.fn_it_accesorios_movilidad_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    v_prefijo := 'TC-' || NEW.categoria::TEXT || '-';
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_' || v_prefijo));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ ('^' || v_prefijo || '[0-9]+$') THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.accesorios_movilidad WHERE id_activo LIKE v_prefijo || '%';
    NEW.id_activo := v_prefijo || LPAD(v_next::TEXT, 3, '0');
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_it_accesorios_movilidad_before ON public.accesorios_movilidad;
CREATE TRIGGER trg_it_accesorios_movilidad_before
  BEFORE INSERT OR UPDATE ON public.accesorios_movilidad
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_accesorios_movilidad_before();

CREATE INDEX IF NOT EXISTS idx_accesorios_movilidad_sucursal ON public.accesorios_movilidad(sucursal);
CREATE INDEX IF NOT EXISTS idx_accesorios_movilidad_categoria ON public.accesorios_movilidad(categoria);
CREATE INDEX IF NOT EXISTS idx_accesorios_movilidad_equipo ON public.accesorios_movilidad(equipo_asociado_id);

-- ============================================================================
-- 4. NUEVA TABLA: CONSUMIBLES Y CABLES (CONTROL POR LOTE / STOCK POR SEDE)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.stock_consumibles_it (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo VARCHAR(30) UNIQUE NOT NULL,
  sigla VARCHAR(20) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  descripcion TEXT,
  stock_mcbo INTEGER NOT NULL DEFAULT 0,
  stock_campo_boscan INTEGER NOT NULL DEFAULT 0,
  stock_minimo INTEGER NOT NULL DEFAULT 2,
  unidad VARCHAR(20) NOT NULL DEFAULT 'UND',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Precarga de los 9 ítems oficiales de Consumibles y Cables
INSERT INTO public.stock_consumibles_it (codigo, sigla, nombre, descripcion, stock_mcbo, stock_campo_boscan, stock_minimo) VALUES
('TC-CBL-PWR',  'CBL-PWR',  'Cable de Poder AC (3 puntas)',       'Cable estándar de alimentación para PC, monitores e impresoras.', 0, 0, 3),
('TC-CBL-HDMI', 'CBL-HDMI', 'Cable de Video HDMI',                'Cable de video digital HDMI (1.5 m / 3 m).', 0, 0, 3),
('TC-CBL-VGA',  'CBL-VGA',  'Cable de Video VGA',                 'Cable analógico VGA con filtros de ferrita.', 0, 0, 2),
('TC-ADP-VH',   'ADP-VH',   'Adaptador VGA a HDMI',               'Convertidor de señal analógica VGA a digital HDMI.', 0, 0, 2),
('TC-CBL-DP',   'CBL-DP',   'Cable DisplayPort / Mini DP',        'Cable de video DisplayPort para monitores/equipos Dell/HP.', 0, 0, 2),
('TC-ADP-HV',   'ADP-HV',   'Adaptador HDMI a VGA',               'Convertidor de señal digital HDMI a VGA.', 0, 0, 2),
('TC-CBL-UTP',  'CBL-UTP',  'Patch Cord de Red UTP Cat6',         'Cables de red certificados (1 m, 2 m, 3 m) para estaciones.', 0, 0, 5),
('TC-CBL-IMP',  'CBL-IMP',  'Cable USB Impresora (Tipo A-B)',     'Cable de datos USB para impresoras y escáneres.', 0, 0, 2),
('TC-CBL-TRB',  'CBL-TRB',  'Cable Trébol / Mickey (Cargador)',   'Cable de alimentación de 3 pines para fuentes de laptop.', 0, 0, 2)
ON CONFLICT (codigo) DO NOTHING;

-- ============================================================================
-- 5. RLS Y ACTUALIZACIÓN DE VISTA KPI
-- ============================================================================
ALTER TABLE public.accesorios_movilidad ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_consumibles_it ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "it_auth_all_accesorios_movilidad" ON public.accesorios_movilidad;
CREATE POLICY "it_auth_all_accesorios_movilidad" ON public.accesorios_movilidad
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "it_auth_all_stock_consumibles_it" ON public.stock_consumibles_it;
CREATE POLICY "it_auth_all_stock_consumibles_it" ON public.stock_consumibles_it
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP VIEW IF EXISTS public.v_it_resumen_kpis;
CREATE VIEW public.v_it_resumen_kpis AS
SELECT
  (SELECT COUNT(*) FROM public.equipos_computo) AS total_equipos,
  (SELECT COUNT(*) FROM public.equipos_computo WHERE sucursal = 'MCBO') AS equipos_mcbo,
  (SELECT COUNT(*) FROM public.equipos_computo WHERE sucursal = 'CAMPO BOSCAN') AS equipos_campo_boscan,
  (SELECT COUNT(*) FROM public.equipos_computo WHERE acta_entrega = 'PENDIENTE') AS actas_pendientes,
  (SELECT COUNT(*) FROM public.monitores) AS total_monitores,
  (SELECT COUNT(*) FROM public.impresoras) AS total_impresoras,
  (SELECT COUNT(*) FROM public.red_infraestructura) AS total_red,
  (SELECT COUNT(*) FROM public.energia_ups) AS total_ups,
  (SELECT COUNT(*) FROM public.camaras_cctv) AS total_camaras,
  (SELECT COUNT(*) FROM public.accesorios_movilidad) AS total_accesorios,
  (SELECT COUNT(*) FROM public.stock_consumibles_it WHERE (stock_mcbo + stock_campo_boscan) <= stock_minimo) AS alertas_stock_bajo,
  (SELECT COUNT(*) FROM public.equipos_inactivos) AS total_inactivos,
  (SELECT COUNT(*) FROM public.bitacora_movimientos) AS total_movimientos,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'VIGENTE') AS mtto_vigente,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'PROXIMO') AS mtto_proximo,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'VENCIDO') AS mtto_vencido;
