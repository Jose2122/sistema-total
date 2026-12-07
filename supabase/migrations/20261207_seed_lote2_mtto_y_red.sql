-- ============================================================================
-- CARGA LOTE 2 (07/12/2026) — MTTO. MAYOR CAMPO BOSCÁN + INFRAESTRUCTURA DE RED
-- Total Clean, C.A.
-- Ejecutar DESPUÉS de 20261207_reestructuracion_catalogo_it_v3.sql
-- Idempotente: verifica existencia previa para evitar duplicados.
-- Correlativos autogenerados por triggers (TC-PC-###, TC-LAP-###, TC-MON-###,
-- TC-UPS-###, TC-SW-###, TC-AP-###, TC-STK-###, TC-RED-###).
-- ============================================================================

DO $$
DECLARE
  v_eq_id UUID;
  v_eq_cod VARCHAR(30);
  v_rec RECORD;
BEGIN
  -- ==========================================================================
  -- 1. EQUIPOS DE CÓMPUTO (6 PCs + 1 Laptop — MTTO. MAYOR CAMPO BOSCÁN)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','HILDA COLINA','OPERA-AL','PC','GENÉRICA','N/A','SIN SERIAL / OEM','USADO','ASRock H61M-DGS','Intel Core i3-3220',0,'N/A','N/A',0,'N/A','N/A','Windows 7 Pro v7.1','00-FF-6D-CA-38-5E','N/A','N/A (ESCRITORIO)','DELUX USB, MOD: K612, S: K601221L001469','3D SCROLL, MOD: LM9935, S: 140801835','Verificar RAM y Disco duro'),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','JUAN DESCRIVAN','TCCPU30','PC','DELL','OPTIPLEX 3020','2SN4GB2','NUEVO','DELL 0WMJ54','Intel Core i5-4690',8,'DDR3','2 - 4 Gb DDR3 MICRON; S1: 1208558566; 4 Gb DDR3 SAMSUNG S2: 2801029945',240,'SSD','240 Gb KINGSTON SSD S: 50026B77856501CA','Windows 11 Pro 21H2 x64','F4-8E-38-7F-D2-23','N/A','N/A (ESCRITORIO)','DELUX USB, MOD: K6012, S: K700923F001580','DELUX USB, MOD: M138, S: M13823F002196',NULL),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','ANDRES LOZANO','TC-DELL73','PC','DELL','OPTIPLEX 9020','3M61W12','USADO','DELL 06X1TJ','Intel Core i7-4770',16,'DDR3','4x4 Gb DDR3 SAMSUNG S1: 794287907, S2: 709484323, S3: 894064658; SK HYNIX S4: 3937097773',240,'SSD','240 GB PATRIOT SSD S: PBEFBBA24110819480','Windows 11 Pro 21H2 x64','34-17-EB-AF-B2-30','N/A','N/A (ESCRITORIO)','UNNO USB, MOD: KB6701BK, S: DBKB701BK24111663','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','HENRY GALVES','TCCPU10','PC','GENÉRICA','N/A','SIN SERIAL / OEM','USADO','ASUS AM1M-A','AMD Athlon 5150',8,'DDR3','2 - 4 Gb DDR3 CRUCIAL S1: 112078916; SAMSUNG S2: 1433676323',240,'SSD','240 Gb Lexar SSD; S: ME4609W109647','Windows 10 Pro v1909 x64','2C-56-DC-99-DD-60','N/A','N/A (ESCRITORIO)','UNNO USB, MOD: KB6701BK, S: DBKB701BK23070220','VIT MOD: DOK-M696, S: N/A',NULL),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','THANIA GUERRA','DESKTOP-NJ98NCB','PC','BYTESPEED','VALUE H81M-C','2014-06-9790','NUEVO','ASUS H81M-C','Intel Core i5-4430',8,'DDR3','2 - 4 Gb DDR3 AVANT S1: N/A; SK HYNIX S2: 1193099800',128,'SSD','128 Gb LITEON SSD; S: 002518124233','Windows 11 Pro 22H2 x64','E0-3F-49-B4-EE-76','N/A','N/A (ESCRITORIO)','SPIDERTEC USB GENERICO','SPIDERTEC USB GENERICO',NULL),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','KARINA QUINTERO','TC-DELL75','PC','DELL','OPTIPLEX 3020','2SPZFB2','USADO','DELL 0WMJ54','Intel Core i5-4570',8,'DDR3','2 - 4 Gb DDR3 SAMSUNG S1: 276896291; RAMAXEL S2: 2224108353',240,'SSD','240 Gb ADATA SSD; S: 4N4523IJDAYF','Windows 11 Pro 21H2 x64','F4-8E-38-7F-D0-B9','N/A','N/A (ESCRITORIO)','DELUX USB, MOD: K6012, S: K601221L001478','DELUX USB, MOD: M138, S: M33223F001788',NULL),
      ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','JULIO PORTELES','TC-HP7','LAPTOP','HP','ELITEBOOK 840 G3','5CG72449HP','USADO','HP 8079','Intel Core i5-6300U',16,'DDR4','1 - 16 Gb DDR4 KINGSTON S1: 505652961',512,'NVMe','512 Gb SAMSUNG NVMe S: S33YNB0J406226','Windows 11 Pro 21H2 x64','5E-65-14-E2-07-F7','F4-96-34-24-A2-E3','OPERATIVA','INTEGRADO','INTEGRADO, FANTECH USB WG12R RAIGOR III',NULL)
    ) AS t(fecha_reg, sucursal, dpto, resp, host, tipo, marca, modelo, serial_eq, estatus, mobo, cpu, ram_gb, tipo_ram, det_ram, disco_gb, tipo_disco, det_disco, so, mac_eth, mac_wifi, bat, tec, mou, obs)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.equipos_computo
      WHERE responsable = v_rec.resp AND hostname = v_rec.host AND sucursal = v_rec.sucursal::public.it_sucursal
    ) THEN
      INSERT INTO public.equipos_computo (
        id_activo, fecha_registro, sucursal, departamento, responsable, hostname,
        tipo, marca, modelo, serial_equipo, estatus, acta_entrega, nro_acta,
        tarjeta_madre, procesador, ram_gb, tipo_ram, detalle_ram_seriales,
        disco_gb, tipo_disco, detalle_disco_serial, sistema_operativo,
        mac_ethernet, mac_wifi, estado_bateria, teclado, mouse,
        ultimo_mtto, frecuencia_dias, observaciones
      ) VALUES (
        '', v_rec.fecha_reg::DATE, v_rec.sucursal::public.it_sucursal, v_rec.dpto, v_rec.resp, v_rec.host,
        v_rec.tipo::public.it_tipo_equipo, v_rec.marca, v_rec.modelo, v_rec.serial_eq,
        v_rec.estatus::public.it_estatus_equipo, 'PENDIENTE', 'SIN ACTA',
        v_rec.mobo, v_rec.cpu, v_rec.ram_gb, v_rec.tipo_ram::public.it_tipo_ram, v_rec.det_ram,
        v_rec.disco_gb, v_rec.tipo_disco::public.it_tipo_disco, v_rec.det_disco, v_rec.so,
        v_rec.mac_eth, v_rec.mac_wifi, v_rec.bat::public.it_estado_bateria, v_rec.tec, v_rec.mou,
        v_rec.fecha_reg::DATE, 120, v_rec.obs
      )
      RETURNING id, id_activo INTO v_eq_id, v_eq_cod;

      INSERT INTO public.bitacora_movimientos (
        id_movimiento, fecha, id_activo, sucursal, tipo_movimiento,
        usuario_anterior, usuario_nuevo, departamento, motivo_detalle, ejecutado_por
      ) VALUES (
        '', (v_rec.fecha_reg || ' 09:00:00-04')::TIMESTAMPTZ, v_eq_cod, v_rec.sucursal,
        'CENSO INICIAL 2026', 'INVENTARIO BASE', v_rec.resp, v_rec.dpto,
        'Incorporación lote 2 - Mantenimiento Mayor Campo Boscán', 'COORDINACIÓN IT'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 2. MONITORES EXTERNOS (6 monitores vinculados a sus PCs de MTTO. MAYOR)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','HILDA COLINA','LG','22"','303NDRFHR758','LG 22" MOD: 22EN33SA, S: 303NDRFHR758','2026-12-07'),
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','JUAN DESCRIVAN','LG','19"','307NDMT14075','LG 19" MOD: 19EN33S-B, S: 307NDMT14075','2026-12-07'),
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','ANDRES LOZANO','SPIDERTEC','21.5"','SPI22HD122501946','SPIDERTEC 21.5" MOD: SPI22HD, S: SPI22HD122501946','2026-12-07'),
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','HENRY GALVES','LG','19"','307NDEZ14100','LG 19" MOD: 19EN336-B, S: 307NDEZ14100','2026-12-07'),
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','THANIA GUERRA','SPIDERTEC','21.5"','SPI22HD042601382','SPIDERTEC 21.5" MOD: SPI22HD, S: SPI22HD042601382','2026-12-07'),
      ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','KARINA QUINTERO','LG','19"','308NDSKD9862','LG 19" MOD: 19EN336-B, S: 308NDSKD9862','2026-12-07')
    ) AS m(sucursal, dpto, resp, marca, tamano, serial_m, descr, fecha_m)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.monitores WHERE serial_monitor = v_rec.serial_m) THEN
      SELECT id INTO v_eq_id FROM public.equipos_computo WHERE responsable = v_rec.resp LIMIT 1;
      INSERT INTO public.monitores (
        id_monitor, sucursal, departamento, responsable, equipo_asociado_id,
        marca, tamano_pulgadas, serial_monitor, descripcion_completa,
        ultimo_mtto, frecuencia_dias, estado
      ) VALUES (
        '', v_rec.sucursal::public.it_sucursal, v_rec.dpto, v_rec.resp, v_eq_id,
        v_rec.marca, v_rec.tamano, v_rec.serial_m, v_rec.descr,
        v_rec.fecha_m::DATE, 365, 'OPERATIVO'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 3. ENERGÍA Y UPS (6 UPS de puestos MTTO. MAYOR + 1 UPS compartido MTTO. MEC.)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','HILDA COLINA','LOGAN','L-PW10CB-PLUS','1000 VA','4 TOMAS','310036686DC9893309591','UPS puesto de trabajo'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','JUAN DESCRIVAN','EXPLORER','N/A','750 VA','4 TOMAS','SIN SERIAL','EXPLORER 4 TOMAS'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','ANDRES LOZANO','DAHUA','DH-PFM350','650 VA','4 TOMAS','910813730012406290352','UPS puesto de trabajo'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','HENRY GALVES','LOGAN','L-PW750-PLUS','750 VA','4 TOMAS','3100213518C1545700322','LOGAN 4 TOMAS'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','THANIA GUERRA','UNITECH','UN-I1200','1200 VA','4 TOMAS','E2312001059','UPS puesto de trabajo'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MAYOR','KARINA QUINTERO','EXPLORER','A1750','750 W','4 TOMAS','310021103874896901036','EXPLORE 4 TOMAS 750 W'),
      ('2026-12-07','CAMPO BOSCAN','UPS / RESPALDO','MANTENIMIENTO MECÁNICO','NODO RED / STARLINK','BEGPROD','4 TOMAS 600W','600 W','4 TOMAS','260509012909','Respaldo compartido Router Mercusys MR80X y Router Starlink UTR-232')
    ) AS u(fecha_u, sucursal, cat, dpto, resp, marca, modelo, cap, tomas, serial_u, notas)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.energia_ups
      WHERE responsable_equipo = v_rec.resp AND marca = v_rec.marca AND serial = v_rec.serial_u
    ) THEN
      SELECT id INTO v_eq_id FROM public.equipos_computo WHERE responsable = v_rec.resp LIMIT 1;
      INSERT INTO public.energia_ups (
        id_activo, fecha_registro, sucursal, categoria, departamento, responsable_equipo,
        equipo_asociado_id, marca, modelo, capacidad_va, nro_tomas, serial,
        ultimo_mtto, frecuencia_dias, notas_tecnicas, estado
      ) VALUES (
        '', v_rec.fecha_u::DATE, v_rec.sucursal::public.it_sucursal, v_rec.cat::public.it_categoria_energia,
        v_rec.dpto, v_rec.resp, v_eq_id, v_rec.marca, v_rec.modelo, v_rec.cap, v_rec.tomas, v_rec.serial_u,
        v_rec.fecha_u::DATE, 180, v_rec.notas, 'OPERATIVO'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 4. INFRAESTRUCTURA DE RED (9 equipos únicos clasificados: SW, AP, STK, RED)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-03','MCBO','SWITCH','RRHH / RRLL','NODO RRHH','MERCUSY','MS105G','5 PTOS GIGABIT','22262T9001572','N/A','NINGUNO','','Switch 5 puertos Gigabit'),
      ('2026-12-03','MCBO','SWITCH','RRHH / RRLL','NODO RRHH 2','NUWE','NW-32UE','N/A','SIN SERIAL','N/A','NUWE S: 25022401367 (10000 mAH)','','Respaldo Mini UPS NUWE 10000 mAH'),
      ('2026-12-04','MCBO','SWITCH','ADMINISTRACIÓN','NODO ADMINISTRACIÓN','DAHUA','DH-PF63008-8GT-L','8 PTOS GIGABIT','BL0DE32PAJ6E488','N/A','BEGPROD (10000 mAH)','','Switch 8 puertos Gigabit'),
      ('2026-12-03','MCBO','ROUTER','MANTENIMIENTO','NODO MANTENIMIENTO','XIAOMI','Mi 4C','2 PTOS GIGABIT','21894/251464442','SIAHO 2.4 Y SIAHO 5G','CDP S: 20240618-1780772 (10000 mAH)','WiFi: *siaho3*','Router Wi-Fi Mantenimiento'),
      ('2026-12-04','MCBO','ROUTER','ADMINISTRACIÓN','NODO ADMINISTRACIÓN','DAHUA','DH-AX15M','2 PTOS GIGABIT','9JC016517Q3G7A9F','ADMIN','BEGPROD (10000 mAH)','WiFi: TotalMcbo2026*','Router Wi-Fi Administración'),
      ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','ALMACÉN','NODO ALMACÉN (MESH)','TP-LINK','DECO X50','2 LAN GIGABIT','2248254A00661','TOTALCLEAN 2.4 Y 5G','BEG PROD ECO P18 S: 1005800327004 (10000 mAh)','WiFi: Totalcleancb2025','Nodo Mesh TP-Link Deco X50'),
      ('2026-12-07','CAMPO BOSCAN','ROUTER','MANTENIMIENTO MAYOR','NODO MTTO. MAYOR','TP-LINK','AC1200','1 WAN Y 3 LAN GIGABIT','22233J600092','OPERACIONES','SKE S: 23100603658 (10000 mAh)','WiFi: 0peraci0nes*','Router Operaciones Campo Boscán'),
      ('2026-12-07','CAMPO BOSCAN','ROUTER','MANTENIMIENTO MECÁNICO','NODO MTTO. MECÁNICO','MERCUSY','MR80X','1 WAN Y 3 LAN GIGABIT','2261447003305','TOTAL CLEAN A1, TOTAL CLEAN A1 5G','BEGPROD 4 TOMAS 600W (S: 260509012909)','WiFi: Total2026A5G*','Router Wi-Fi 6 Mantenimiento Mecánico'),
      ('2026-12-07','CAMPO BOSCAN','STARLINK','MANTENIMIENTO MECÁNICO','ENLACE STARLINK CB','STARLINK','UTR-232','1 WAN Y 2 LAN GIGABIT','W3WV000004799798','TOTAL CLEAN A','BEGPROD 4 TOMAS 600W (S: 260509012909)','WiFi: *boscan26tc','Kit / Router Satelital Starlink Campo Boscán')
    ) AS r(fecha_r, sucursal, cat, dpto, nodo, marca, modelo, puertos, serial_r, ssid, mini_ups, cred, notas)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.red_infraestructura
      WHERE marca = v_rec.marca AND modelo = v_rec.modelo AND serial = v_rec.serial_r AND sucursal = v_rec.sucursal::public.it_sucursal
    ) THEN
      INSERT INTO public.red_infraestructura (
        id_activo, fecha_registro, sucursal, categoria, departamento, ubicacion_nodo,
        marca, modelo, ip_gestion, capacidad_puertos, serial, ssid_red,
        respaldo_mini_ups, credenciales_acceso, ultimo_mtto, frecuencia_dias, notas_tecnicas, estado
      ) VALUES (
        '', v_rec.fecha_r::DATE, v_rec.sucursal::public.it_sucursal, v_rec.cat::public.it_categoria_red_infra,
        v_rec.dpto, v_rec.nodo, v_rec.marca, v_rec.modelo, 'N/A', v_rec.puertos, v_rec.serial_r,
        v_rec.ssid, v_rec.mini_ups, NULLIF(v_rec.cred, ''), v_rec.fecha_r::DATE, 180, v_rec.notas, 'OPERATIVO'
      )
      RETURNING id_activo INTO v_eq_cod;

      INSERT INTO public.bitacora_movimientos (
        id_movimiento, fecha, id_activo, sucursal, tipo_movimiento,
        usuario_anterior, usuario_nuevo, departamento, motivo_detalle, ejecutado_por
      ) VALUES (
        '', (v_rec.fecha_r || ' 10:00:00-04')::TIMESTAMPTZ, v_eq_cod, v_rec.sucursal,
        'CENSO INICIAL 2026', 'INVENTARIO BASE', v_rec.nodo, v_rec.dpto,
        'Alta infraestructura de red (' || v_rec.cat || ' ' || v_rec.marca || ' ' || v_rec.modelo || ')',
        'COORDINACIÓN IT'
      );
    END IF;
  END LOOP;
END $$;

-- Verificación rápida de totales tras la carga del Lote 2
SELECT * FROM public.v_it_resumen_kpis;
