-- ============================================================================
-- MÓDULO DE GESTIÓN DE INVENTARIO IT E INFRAESTRUCTURA (v2)
-- Total Clean, C.A. (Sedes: MCBO & CAMPO BOSCAN)
-- Incluye: Cómputo, Monitores, Impresoras, Red, Energía/UPS, Cámaras/CCTV,
--          Equipos Inactivos y Bitácora de Movimientos.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TIPOS ENUM (Creación idempotente)
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE public.it_sucursal AS ENUM ('MCBO', 'CAMPO BOSCAN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_tipo_equipo AS ENUM ('PC', 'LAPTOP', 'PENDIENTE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_estatus_equipo AS ENUM ('NUEVO', 'USADO', 'DISPONIBLE', 'PENDIENTE', 'EN REVISION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_acta_entrega AS ENUM ('FIRMADA', 'PENDIENTE', 'DEVUELTA', 'N/A');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_tipo_ram AS ENUM ('DDR3', 'DDR4', 'DDR5', 'N/A');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_tipo_disco AS ENUM ('SSD', 'NVMe', 'HDD', 'N/A');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_estado_bateria AS ENUM ('OPERATIVA', 'REGULAR', 'DAÑADA', 'PENDIENTE', 'N/A (ESCRITORIO)');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_estado_operativo AS ENUM ('OPERATIVO', 'CON DETALLE', 'DAÑADO');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_estado_impresora AS ENUM ('OPERATIVA', 'EN REVISION', 'DAÑADA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_conexion_impresora AS ENUM (
    'USB', 'WI-FI', 'ETHERNET', 'USB / WI-FI', 'USB / WI-FI / ETHERNET', 'N/A'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_categoria_red_infra AS ENUM (
    'ROUTER', 'SWITCH', 'STARLINK', 'ACCESS POINT', 'ANTENA / ENLACE', 'FIREWALL'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_categoria_energia AS ENUM (
    'UPS / RESPALDO', 'MINI UPS', 'REGULADOR', 'INVERSOR / BATERIA'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_tipo_camara AS ENUM (
    'CAMARA IP', 'CAMARA ANALOGICA', 'PTZ', 'DOMO', 'BULLET', 'DVR / NVR', 'DISCO CCTV'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_estado_camara AS ENUM (
    'OPERATIVA', 'SIN SEÑAL', 'EN REVISION', 'DAÑADA'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_disposicion_baja AS ENUM ('EN TALLER', 'DESINCORPORADO', 'REPUESTOS');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.it_tipo_movimiento AS ENUM (
    'CENSO INICIAL',
    'CENSO INICIAL 2026',
    'ENTREGA / ASIGNACIÓN',
    'PENDIENTE ASIGNACIÓN',
    'DEVOLUCIÓN / EGRESO',
    'TRASLADO DE SEDE',
    'INGRESO A TALLER',
    'MANTENIMIENTO PREVENTIVO',
    'BAJA DEFINITIVA'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- 2. TABLAS PRINCIPALES
-- ============================================================================

-- 2.1 Equipos de Cómputo (PC y Laptops)
CREATE TABLE IF NOT EXISTS public.equipos_computo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_activo VARCHAR(30) UNIQUE NOT NULL,
  fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  responsable VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  hostname VARCHAR(100) DEFAULT 'SIN HOSTNAME',
  tipo public.it_tipo_equipo NOT NULL DEFAULT 'PC',
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  serial_equipo VARCHAR(120) DEFAULT 'SIN SERIAL / OEM',
  estatus public.it_estatus_equipo NOT NULL DEFAULT 'USADO',
  acta_entrega public.it_acta_entrega NOT NULL DEFAULT 'PENDIENTE',
  nro_acta VARCHAR(60) DEFAULT 'SIN ACTA',
  acta_url TEXT,
  tarjeta_madre VARCHAR(150) DEFAULT 'N/A',
  procesador VARCHAR(150) DEFAULT 'N/A',
  ram_gb INTEGER DEFAULT 0,
  tipo_ram public.it_tipo_ram DEFAULT 'N/A',
  detalle_ram_seriales TEXT DEFAULT 'N/A',
  disco_gb INTEGER DEFAULT 0,
  tipo_disco public.it_tipo_disco DEFAULT 'N/A',
  detalle_disco_serial TEXT DEFAULT 'N/A',
  sistema_operativo VARCHAR(150) DEFAULT 'N/A',
  mac_ethernet VARCHAR(80) DEFAULT 'N/A',
  mac_wifi VARCHAR(80) DEFAULT 'N/A',
  estado_bateria public.it_estado_bateria DEFAULT 'N/A (ESCRITORIO)',
  teclado VARCHAR(180) DEFAULT 'N/A',
  mouse VARCHAR(180) DEFAULT 'N/A',
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER,
  proximo_mtto DATE,
  observaciones TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 Monitores Externos
CREATE TABLE IF NOT EXISTS public.monitores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_monitor VARCHAR(30) UNIQUE NOT NULL,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  responsable VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  equipo_asociado_id UUID REFERENCES public.equipos_computo(id) ON DELETE SET NULL,
  marca VARCHAR(80) DEFAULT 'N/A',
  tamano_pulgadas VARCHAR(30) DEFAULT 'N/A',
  serial_monitor VARCHAR(120) DEFAULT 'SIN SERIAL',
  descripcion_completa TEXT,
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER NOT NULL DEFAULT 365,
  proximo_mtto DATE,
  estado public.it_estado_operativo NOT NULL DEFAULT 'OPERATIVO',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.3 Impresoras y Multifuncionales
CREATE TABLE IF NOT EXISTS public.impresoras (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_impresora VARCHAR(30) UNIQUE NOT NULL,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  responsable_usuario VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  equipo_asociado_id UUID REFERENCES public.equipos_computo(id) ON DELETE SET NULL,
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  serial_impresora VARCHAR(120) DEFAULT 'SIN SERIAL',
  conexion public.it_conexion_impresora NOT NULL DEFAULT 'USB',
  descripcion_completa TEXT,
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER NOT NULL DEFAULT 90,
  proximo_mtto DATE,
  estado public.it_estado_impresora NOT NULL DEFAULT 'OPERATIVA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.4 Infraestructura de Red (Routers, Switches, Starlink, Access Points)
CREATE TABLE IF NOT EXISTS public.red_infraestructura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_activo VARCHAR(30) UNIQUE NOT NULL,
  fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  categoria public.it_categoria_red_infra NOT NULL DEFAULT 'ROUTER',
  departamento VARCHAR(120) DEFAULT 'INFRAESTRUCTURA / RED',
  ubicacion_nodo VARCHAR(150) DEFAULT 'NODO PRINCIPAL',
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  ip_gestion VARCHAR(80) DEFAULT 'N/A',
  capacidad_puertos VARCHAR(180) DEFAULT 'N/A',
  serial VARCHAR(120) DEFAULT 'SIN SERIAL',
  ssid_red VARCHAR(150) DEFAULT 'N/A',
  respaldo_mini_ups VARCHAR(150) DEFAULT 'N/A',
  credenciales_acceso TEXT,
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER NOT NULL DEFAULT 180,
  proximo_mtto DATE,
  notas_tecnicas TEXT,
  estado public.it_estado_operativo NOT NULL DEFAULT 'OPERATIVO',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.5 Energía y Respaldo Eléctrico (UPS, Mini UPS, Reguladores)
CREATE TABLE IF NOT EXISTS public.energia_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_activo VARCHAR(30) UNIQUE NOT NULL,
  fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  categoria public.it_categoria_energia NOT NULL DEFAULT 'UPS / RESPALDO',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  responsable_equipo VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  equipo_asociado_id UUID REFERENCES public.equipos_computo(id) ON DELETE SET NULL,
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  capacidad_va VARCHAR(180) DEFAULT 'N/A',
  nro_tomas VARCHAR(40) DEFAULT 'N/A',
  serial VARCHAR(120) DEFAULT 'SIN SERIAL',
  fecha_cambio_bateria DATE,
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER NOT NULL DEFAULT 180,
  proximo_mtto DATE,
  notas_tecnicas TEXT,
  estado public.it_estado_operativo NOT NULL DEFAULT 'OPERATIVO',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.6 Cámaras y CCTV (Cámaras IP/Analógicas, PTZ, DVR/NVR)
CREATE TABLE IF NOT EXISTS public.camaras_cctv (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_camara VARCHAR(30) UNIQUE NOT NULL,
  fecha_registro DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  zona_ubicacion VARCHAR(160) NOT NULL DEFAULT 'AREA GENERAL',
  tipo public.it_tipo_camara NOT NULL DEFAULT 'CAMARA IP',
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  serial VARCHAR(120) DEFAULT 'SIN SERIAL',
  ip_o_canal VARCHAR(80) DEFAULT 'N/A',
  dvr_nvr_asociado VARCHAR(120) DEFAULT 'N/A',
  resolucion VARCHAR(40) DEFAULT '2MP',
  vision_nocturna BOOLEAN NOT NULL DEFAULT TRUE,
  respaldo_ups VARCHAR(120) DEFAULT 'N/A',
  credenciales_acceso TEXT,
  ultimo_mtto DATE DEFAULT CURRENT_DATE,
  frecuencia_dias INTEGER,
  proximo_mtto DATE,
  observaciones TEXT,
  estado public.it_estado_camara NOT NULL DEFAULT 'OPERATIVA',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.7 Equipos Inactivos (Bajas y Hardware en Revisión)
CREATE TABLE IF NOT EXISTS public.equipos_inactivos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_baja VARCHAR(30) UNIQUE NOT NULL,
  fecha_baja DATE NOT NULL DEFAULT CURRENT_DATE,
  sucursal public.it_sucursal NOT NULL DEFAULT 'MCBO',
  departamento_origen VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  ultimo_responsable VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  tipo VARCHAR(60) DEFAULT 'PC',
  marca VARCHAR(80) DEFAULT 'N/A',
  modelo VARCHAR(120) DEFAULT 'N/A',
  serial VARCHAR(120) DEFAULT 'SIN SERIAL',
  especificaciones_rescatables TEXT,
  motivo_falla TEXT,
  disposicion_final public.it_disposicion_baja NOT NULL DEFAULT 'EN TALLER',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.8 Bitácora de Movimientos (Auditoría y Trazabilidad)
CREATE TABLE IF NOT EXISTS public.bitacora_movimientos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_movimiento VARCHAR(30) UNIQUE NOT NULL,
  fecha TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  id_activo VARCHAR(40) NOT NULL,
  sucursal VARCHAR(40) NOT NULL DEFAULT 'MCBO',
  tipo_movimiento public.it_tipo_movimiento NOT NULL DEFAULT 'CENSO INICIAL',
  usuario_anterior VARCHAR(150) DEFAULT 'INVENTARIO BASE',
  usuario_nuevo VARCHAR(150) DEFAULT 'SIN ASIGNAR',
  departamento VARCHAR(120) DEFAULT 'SIN ASIGNAR',
  motivo_detalle TEXT,
  ejecutado_por VARCHAR(150) DEFAULT 'COORDINACIÓN IT',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. FUNCIONES Y TRIGGERS DE CORRELATIVOS Y CÁLCULO DE MANTENIMIENTO
-- ============================================================================

-- 3.1 Equipos de Cómputo
CREATE OR REPLACE FUNCTION public.fn_it_equipos_computo_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    v_prefijo := CASE WHEN NEW.sucursal = 'CAMPO BOSCAN' THEN 'TC-CB-' ELSE 'TC-MCBO-' END;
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

DROP TRIGGER IF EXISTS trg_it_equipos_computo_before ON public.equipos_computo;
CREATE TRIGGER trg_it_equipos_computo_before
  BEFORE INSERT OR UPDATE ON public.equipos_computo
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_equipos_computo_before();

-- 3.2 Monitores
CREATE OR REPLACE FUNCTION public.fn_it_monitores_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_monitor IS NULL OR BTRIM(NEW.id_monitor) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_TC-MON-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_monitor ~ '^TC-MON-[0-9]+$' THEN SUBSTRING(id_monitor FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.monitores;
    NEW.id_monitor := 'TC-MON-' || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN NEW.frecuencia_dias := 365; END IF;
  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_it_monitores_before ON public.monitores;
CREATE TRIGGER trg_it_monitores_before
  BEFORE INSERT OR UPDATE ON public.monitores
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_monitores_before();

-- 3.3 Impresoras
CREATE OR REPLACE FUNCTION public.fn_it_impresoras_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_impresora IS NULL OR BTRIM(NEW.id_impresora) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_TC-IMP-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_impresora ~ '^TC-IMP-[0-9]+$' THEN SUBSTRING(id_impresora FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.impresoras;
    NEW.id_impresora := 'TC-IMP-' || LPAD(v_next::TEXT, 3, '0');
  END IF;

  IF NEW.frecuencia_dias IS NULL OR NEW.frecuencia_dias <= 0 THEN NEW.frecuencia_dias := 90; END IF;
  NEW.proximo_mtto := CASE
    WHEN NEW.ultimo_mtto IS NOT NULL THEN (NEW.ultimo_mtto + (NEW.frecuencia_dias || ' days')::INTERVAL)::DATE
    ELSE NULL
  END;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_it_impresoras_before ON public.impresoras;
CREATE TRIGGER trg_it_impresoras_before
  BEFORE INSERT OR UPDATE ON public.impresoras
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_impresoras_before();

-- 3.4 Infraestructura de Red (TC-RED-001)
CREATE OR REPLACE FUNCTION public.fn_it_red_infra_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_TC-RED-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ '^TC-RED-[0-9]+$' THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.red_infraestructura;
    NEW.id_activo := 'TC-RED-' || LPAD(v_next::TEXT, 3, '0');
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

DROP TRIGGER IF EXISTS trg_it_red_infra_before ON public.red_infraestructura;
CREATE TRIGGER trg_it_red_infra_before
  BEFORE INSERT OR UPDATE ON public.red_infraestructura
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_red_infra_before();

-- 3.5 Energía y UPS (TC-UPS-001)
CREATE OR REPLACE FUNCTION public.fn_it_energia_ups_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_activo IS NULL OR BTRIM(NEW.id_activo) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_TC-UPS-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_activo ~ '^TC-UPS-[0-9]+$' THEN SUBSTRING(id_activo FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.energia_ups;
    NEW.id_activo := 'TC-UPS-' || LPAD(v_next::TEXT, 3, '0');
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

DROP TRIGGER IF EXISTS trg_it_energia_ups_before ON public.energia_ups;
CREATE TRIGGER trg_it_energia_ups_before
  BEFORE INSERT OR UPDATE ON public.energia_ups
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_energia_ups_before();

-- 3.6 Cámaras y CCTV (TC-CAM-001 / TC-NVR-001)
CREATE OR REPLACE FUNCTION public.fn_it_camaras_cctv_before()
RETURNS TRIGGER AS $$
DECLARE
  v_prefijo TEXT;
  v_next INT;
BEGIN
  IF NEW.id_camara IS NULL OR BTRIM(NEW.id_camara) = '' THEN
    v_prefijo := CASE WHEN NEW.tipo IN ('DVR / NVR', 'DISCO CCTV') THEN 'TC-NVR-' ELSE 'TC-CAM-' END;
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

DROP TRIGGER IF EXISTS trg_it_camaras_cctv_before ON public.camaras_cctv;
CREATE TRIGGER trg_it_camaras_cctv_before
  BEFORE INSERT OR UPDATE ON public.camaras_cctv
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_camaras_cctv_before();

-- 3.7 Equipos Inactivos
CREATE OR REPLACE FUNCTION public.fn_it_equipos_inactivos_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_baja IS NULL OR BTRIM(NEW.id_baja) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_TC-INA-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_baja ~ '^TC-INA-[0-9]+$' THEN SUBSTRING(id_baja FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.equipos_inactivos;
    NEW.id_baja := 'TC-INA-' || LPAD(v_next::TEXT, 3, '0');
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_it_equipos_inactivos_before ON public.equipos_inactivos;
CREATE TRIGGER trg_it_equipos_inactivos_before
  BEFORE INSERT OR UPDATE ON public.equipos_inactivos
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_equipos_inactivos_before();

-- 3.8 Bitácora de Movimientos
CREATE OR REPLACE FUNCTION public.fn_it_bitacora_before()
RETURNS TRIGGER AS $$
DECLARE v_next INT;
BEGIN
  IF NEW.id_movimiento IS NULL OR BTRIM(NEW.id_movimiento) = '' THEN
    PERFORM pg_advisory_xact_lock(hashtext('it_seq_MOV-'));
    SELECT COALESCE(MAX(
      CASE WHEN id_movimiento ~ '^MOV-[0-9]+$' THEN SUBSTRING(id_movimiento FROM '[0-9]+$')::INT ELSE 0 END
    ), 0) + 1 INTO v_next FROM public.bitacora_movimientos;
    NEW.id_movimiento := 'MOV-' || LPAD(v_next::TEXT, 4, '0');
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_it_bitacora_before ON public.bitacora_movimientos;
CREATE TRIGGER trg_it_bitacora_before
  BEFORE INSERT OR UPDATE ON public.bitacora_movimientos
  FOR EACH ROW EXECUTE FUNCTION public.fn_it_bitacora_before();

-- ============================================================================
-- 4. ÍNDICES DE RENDIMIENTO
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_equipos_computo_sucursal ON public.equipos_computo(sucursal);
CREATE INDEX IF NOT EXISTS idx_equipos_computo_departamento ON public.equipos_computo(departamento);
CREATE INDEX IF NOT EXISTS idx_equipos_computo_proximo_mtto ON public.equipos_computo(proximo_mtto);
CREATE INDEX IF NOT EXISTS idx_equipos_computo_acta ON public.equipos_computo(acta_entrega);

CREATE INDEX IF NOT EXISTS idx_monitores_equipo ON public.monitores(equipo_asociado_id);
CREATE INDEX IF NOT EXISTS idx_monitores_proximo_mtto ON public.monitores(proximo_mtto);

CREATE INDEX IF NOT EXISTS idx_impresoras_equipo ON public.impresoras(equipo_asociado_id);
CREATE INDEX IF NOT EXISTS idx_impresoras_proximo_mtto ON public.impresoras(proximo_mtto);

CREATE INDEX IF NOT EXISTS idx_red_infra_sucursal ON public.red_infraestructura(sucursal);
CREATE INDEX IF NOT EXISTS idx_red_infra_proximo_mtto ON public.red_infraestructura(proximo_mtto);

CREATE INDEX IF NOT EXISTS idx_energia_ups_equipo ON public.energia_ups(equipo_asociado_id);
CREATE INDEX IF NOT EXISTS idx_energia_ups_proximo_mtto ON public.energia_ups(proximo_mtto);

CREATE INDEX IF NOT EXISTS idx_camaras_cctv_sucursal ON public.camaras_cctv(sucursal);
CREATE INDEX IF NOT EXISTS idx_camaras_cctv_proximo_mtto ON public.camaras_cctv(proximo_mtto);

CREATE INDEX IF NOT EXISTS idx_bitacora_id_activo ON public.bitacora_movimientos(id_activo);
CREATE INDEX IF NOT EXISTS idx_bitacora_fecha ON public.bitacora_movimientos(fecha DESC);

-- ============================================================================
-- 5. VISTAS RESUMEN PARA DASHBOARD Y SEMÁFORO CONSOLIDADO (6 CATEGORÍAS ACTIVAS)
-- ============================================================================
DROP VIEW IF EXISTS public.v_it_resumen_kpis;
DROP VIEW IF EXISTS public.v_it_semaforo_mantenimiento;

CREATE VIEW public.v_it_semaforo_mantenimiento AS
WITH todos AS (
  SELECT id, 'equipos_computo'::TEXT AS tabla_origen, 'Cómputo'::TEXT AS categoria,
    id_activo AS codigo_activo, sucursal::TEXT AS sucursal, departamento, responsable,
    CONCAT_WS(' ', tipo::TEXT, marca, modelo) AS descripcion, ultimo_mtto, frecuencia_dias,
    proximo_mtto, estatus::TEXT AS estado_actual
  FROM public.equipos_computo
  UNION ALL
  SELECT id, 'monitores'::TEXT, 'Monitor'::TEXT, id_monitor, sucursal::TEXT, departamento,
    responsable, CONCAT_WS(' ', 'Monitor', marca, tamano_pulgadas), ultimo_mtto,
    frecuencia_dias, proximo_mtto, estado::TEXT
  FROM public.monitores
  UNION ALL
  SELECT id, 'impresoras'::TEXT, 'Impresora'::TEXT, id_impresora, sucursal::TEXT, departamento,
    responsable_usuario, CONCAT_WS(' ', 'Impresora', marca, modelo), ultimo_mtto,
    frecuencia_dias, proximo_mtto, estado::TEXT
  FROM public.impresoras
  UNION ALL
  SELECT id, 'red_infraestructura'::TEXT, categoria::TEXT, id_activo, sucursal::TEXT, departamento,
    ubicacion_nodo, CONCAT_WS(' ', categoria::TEXT, marca, modelo), ultimo_mtto,
    frecuencia_dias, proximo_mtto, estado::TEXT
  FROM public.red_infraestructura
  UNION ALL
  SELECT id, 'energia_ups'::TEXT, categoria::TEXT, id_activo, sucursal::TEXT, departamento,
    responsable_equipo, CONCAT_WS(' ', categoria::TEXT, marca, modelo), ultimo_mtto,
    frecuencia_dias, proximo_mtto, estado::TEXT
  FROM public.energia_ups
  UNION ALL
  SELECT id, 'camaras_cctv'::TEXT, tipo::TEXT, id_camara, sucursal::TEXT, 'SEGURIDAD / CCTV'::TEXT,
    zona_ubicacion, CONCAT_WS(' ', tipo::TEXT, marca, modelo), ultimo_mtto,
    frecuencia_dias, proximo_mtto, estado::TEXT
  FROM public.camaras_cctv
)
SELECT
  t.*,
  CASE WHEN t.proximo_mtto IS NULL THEN NULL ELSE (t.proximo_mtto - CURRENT_DATE) END AS dias_restantes,
  CASE
    WHEN t.proximo_mtto IS NULL THEN 'SIN_FECHA'
    WHEN t.proximo_mtto < CURRENT_DATE THEN 'VENCIDO'
    WHEN (t.proximo_mtto - CURRENT_DATE) <= 30 THEN 'PROXIMO'
    ELSE 'VIGENTE'
  END AS alerta_mtto
FROM todos t;

CREATE OR REPLACE VIEW public.v_it_resumen_kpis AS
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
  (SELECT COUNT(*) FROM public.equipos_inactivos) AS total_inactivos,
  (SELECT COUNT(*) FROM public.bitacora_movimientos) AS total_movimientos,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'VIGENTE') AS mtto_vigente,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'PROXIMO') AS mtto_proximo,
  (SELECT COUNT(*) FROM public.v_it_semaforo_mantenimiento WHERE alerta_mtto = 'VENCIDO') AS mtto_vencido;

-- ============================================================================
-- 6. SEGURIDAD: POLÍTICAS RLS (Row Level Security)
-- ============================================================================
ALTER TABLE public.equipos_computo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monitores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impresoras ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.red_infraestructura ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.energia_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.camaras_cctv ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipos_inactivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bitacora_movimientos ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'equipos_computo',
    'monitores',
    'impresoras',
    'red_infraestructura',
    'energia_ups',
    'camaras_cctv',
    'equipos_inactivos',
    'bitacora_movimientos'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "it_auth_all_%s" ON public.%I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "it_auth_all_%s" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
      tbl, tbl
    );
  END LOOP;
END $$;
