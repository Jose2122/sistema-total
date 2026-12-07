-- ============================================================================
-- CARGA LOTE 3 (07/12/2026) — PENDIENTES DE MCBO + SEPARACIÓN DE DEPARTAMENTOS
-- Total Clean, C.A.
-- Ejecutar DESPUÉS de 20261207_seed_lote2_mtto_y_red.sql
-- Idempotente: omite automáticamente los equipos ya existentes en BD.
-- ============================================================================

-- ============================================================================
-- 1. SEPARAR Y NORMALIZAR DEPARTAMENTOS EXISTENTES (sin mezclar áreas)
-- ============================================================================
UPDATE public.equipos_computo SET departamento = 'ESTIMACIÓN Y COSTOS' WHERE departamento = 'CONTABILIDAD Y ESTIMACIÓN';
UPDATE public.equipos_computo SET departamento = 'CALIDAD' WHERE departamento = 'CALIDAD Y ESTIMACIÓN';
UPDATE public.equipos_computo SET departamento = 'RRHH' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'MCBO';
UPDATE public.equipos_computo SET departamento = 'RRLL' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'CAMPO BOSCAN';
UPDATE public.equipos_computo SET departamento = 'SOPORTE E IT' WHERE responsable = 'CARLOS RIOS' AND sucursal = 'MCBO';
UPDATE public.equipos_computo SET hostname = 'TC-DELL55', serial_equipo = 'B29RP22', responsable = 'KAROLA DOMINGUEZ'
  WHERE responsable IN ('KAROLA DELGADO', 'KAROLA DOMINGUEZ') AND sucursal = 'MCBO';

-- Corrección de nombres solicitada (HABNER HERRERA y XIOMARA ACEVEDO)
UPDATE public.equipos_computo SET responsable = 'HABNER HERRERA' WHERE responsable = 'HABNNER HERRERA';
UPDATE public.impresoras SET responsable_usuario = 'HABNER HERRERA' WHERE responsable_usuario = 'HABNNER HERRERA';
UPDATE public.bitacora_movimientos SET usuario_nuevo = 'HABNER HERRERA' WHERE usuario_nuevo = 'HABNNER HERRERA';
UPDATE public.bitacora_movimientos SET usuario_anterior = 'HABNER HERRERA' WHERE usuario_anterior = 'HABNNER HERRERA';

UPDATE public.equipos_computo SET responsable = 'XIOMARA ACEVEDO' WHERE responsable = 'XIOMARA ACEVEDO (RENUNCIO)';
UPDATE public.monitores SET responsable = 'XIOMARA ACEVEDO' WHERE responsable = 'XIOMARA ACEVEDO (RENUNCIO)';
UPDATE public.impresoras SET responsable_usuario = 'XIOMARA ACEVEDO' WHERE responsable_usuario = 'XIOMARA ACEVEDO (RENUNCIO)';
UPDATE public.bitacora_movimientos SET usuario_nuevo = 'XIOMARA ACEVEDO' WHERE usuario_nuevo = 'XIOMARA ACEVEDO (RENUNCIO)';
UPDATE public.bitacora_movimientos SET usuario_anterior = 'XIOMARA ACEVEDO' WHERE usuario_anterior = 'XIOMARA ACEVEDO (RENUNCIO)';

UPDATE public.monitores SET departamento = 'ESTIMACIÓN Y COSTOS' WHERE departamento = 'CONTABILIDAD Y ESTIMACIÓN';
UPDATE public.monitores SET departamento = 'CALIDAD' WHERE departamento = 'CALIDAD Y ESTIMACIÓN';
UPDATE public.monitores SET departamento = 'RRHH' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'MCBO';
UPDATE public.monitores SET departamento = 'RRLL' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'CAMPO BOSCAN';

UPDATE public.impresoras SET departamento = 'ESTIMACIÓN Y COSTOS' WHERE departamento = 'CONTABILIDAD Y ESTIMACIÓN';
UPDATE public.impresoras SET departamento = 'RRHH' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'MCBO';
UPDATE public.impresoras SET departamento = 'RRLL' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'CAMPO BOSCAN';

UPDATE public.energia_ups SET departamento = 'ESTIMACIÓN Y COSTOS' WHERE departamento = 'CONTABILIDAD Y ESTIMACIÓN';
UPDATE public.energia_ups SET departamento = 'RRHH' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'MCBO';
UPDATE public.energia_ups SET departamento = 'RRLL' WHERE departamento = 'RRHH / RRLL' AND sucursal = 'CAMPO BOSCAN';

UPDATE public.bitacora_movimientos SET departamento = 'ESTIMACIÓN Y COSTOS' WHERE departamento = 'CONTABILIDAD Y ESTIMACIÓN';
UPDATE public.bitacora_movimientos SET departamento = 'CALIDAD' WHERE departamento = 'CALIDAD Y ESTIMACIÓN';

DO $$
DECLARE
  v_eq_id UUID;
  v_eq_cod VARCHAR(30);
  v_rec RECORD;
BEGIN
  -- ==========================================================================
  -- 2. EQUIPOS DE CÓMPUTO PENDIENTES EN MCBO (22 nuevos; los 10 existentes se omiten)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-07','MCBO','CALIDAD','MICHAEL PARRA','PENDIENTE','PENDIENTE','N/A','N/A','SIN SERIAL / OEM','PENDIENTE','N/A','N/A',0,'N/A','N/A',0,'N/A','N/A','N/A','N/A','N/A','PENDIENTE','N/A','N/A','Pendiente levantamiento técnico'),
      ('2026-12-07','MCBO','SISTEMAS','JOSE CONTRERAS','PENDIENTE','PENDIENTE','N/A','N/A','SIN SERIAL / OEM','PENDIENTE','N/A','N/A',0,'N/A','N/A',0,'N/A','N/A','N/A','N/A','N/A','PENDIENTE','N/A','N/A','Pendiente levantamiento técnico'),
      ('2026-12-03','MCBO','RRHH','IDE MARIN','RRHH','LAPTOP','LENOVO','V570','WB05967377WB0204130K','USADO','LENOVO Emerald Lake','Intel Core i5-2450M',6,'DDR3','1 - 4 GB DDR3 SAMSUNG S1: 3770968337; 1 - 2 GB DDR3 S2: 1233491200',240,'SSD','240 GB LEXAR SSD, S: NHH724W1225760S30D','Windows 10 Pro, v1909 x64','F0-DE-F1-E9-1F-AF','3C-A9-F4-A5-80-34','OPERATIVA','INTEGRADO; 1 MICROSOFT USB S: 0065806050073','INTEGRADO; 1 DELU USB MOD: M332 S: M33223F001094',NULL),
      ('2026-12-03','MCBO','RRHH','ANNY SUAREZ','NOMINA-PC2','PC','HP','5810','2UA7182R7T','USADO','Hewlett-Packard 2175','Intel Core i3-4150',8,'DDR3','1 - 4 GB DDR3 SAMSUNG S1: 195465116; 1 - 4 GB DDR3 MICRON S2: 3754121229',240,'SSD','240 GB ADATA SSD, S: 2N4629197EKL','Windows 10 Pro, 22H2 x64','70-5A-0F-41-F5-8B','N/A','N/A (ESCRITORIO)','IMEXX USB; S: IME-20321SP','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-04','MCBO','RRHH','GISELL FERNANDEZ','NOMINA-PC1','PC','DELL','OPTIPLEX 9020','GJHX9Z1','NUEVO','DELL 0XCR8D','Intel Core i5-4570',8,'DDR3','1 - 4 GB DDR3 SAMSUNG S1: 1625320758; 2 - 2 GB DDR3 MICRON S2-3: 1642097974 / 1625320758',256,'SSD','256 GB YTAN SSD, S: YTAN251201137','Windows 11 Pro 21H2 x64','B8-CA-3A-B4-7A-52','N/A','N/A (ESCRITORIO)','MARVO USB, MOD: CM009, S: 2026041576','MYO USB, MOD: MYO-2550, S: N/A',NULL),
      ('2026-12-04','MCBO','COMPRAS','RICARDO HERRERA','DESKTOP-21P2S0G','LAPTOP','DELL','LATITUDE 5400','FB6Q2R2','NUEVO','DELL 0PD9KD','Intel Core i5-8365U',16,'DDR3','1 - 16 GB DDR3 SK HYNIX, S1: 3239346050',256,'NVMe','256 GB NVMe Express S: 59QPC24YPB9N','Windows 10 Pro, 22H2 x64','8C-04-BA-34-8C-9C','90-78-41-10-2E-E9','OPERATIVA','INTEGRADO','INTEGRADO, MARVO USB MOD: MS003 BK, S: 20260302798',NULL),
      ('2026-12-04','MCBO','COMPRAS','GERARDO UZCATEGUI','DESKTOP-21P2S0G','LAPTOP','DELL','LATITUDE 5400','JQ7Q2R2','NUEVO','DELL 0PD9KD','Intel Core i5-8365U',16,'DDR3','1 - 16 GB DDR3 SK HYNIX, S1: 2294467410',256,'NVMe','256 GB NVMe SK HYNIX Express S: CJ97N510111907D3G','Windows 10 Pro, 22H2 x64','8C-04-BA-33-FF-97','90-78-41-80-43-82','OPERATIVA','INTEGRADO','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-04','MCBO','COMPRAS','MARILYN DELGADO','TC-DELL72','PC','DELL','OPTIPLEX 3020','2SN0GB2','NUEVO','DELL 0WMJ54','Intel Core i5-4570',8,'DDR3','2 - 4 GB DDR3 SAMSUNG, S1: 3032058934; S2: 1941391763',240,'SSD','240 GB Patriot SSD, S: PBEFBBA24110819246','Windows 11 Pro 21H2 x64','F4-8E-38-7F-CE-51','N/A','N/A (ESCRITORIO)','Microsoft USB; S: 0065806232935','MICROSOFT USB, MOD: 3000, S: X822066',NULL),
      ('2026-12-04','MCBO','COMPRAS','RICARDO (COMPRAS)','PENDIENTE','PENDIENTE','N/A','N/A','SIN SERIAL / OEM','NUEVO','N/A','N/A',0,'N/A','N/A',0,'N/A','N/A','N/A','N/A','N/A','PENDIENTE','N/A','N/A','Pendiente levantamiento técnico'),
      ('2026-12-03','MCBO','ALMACÉN','DARWIN DE LA OZ','TC-DELL71','PC','DELL','OPTIPLEX 3020','2Z9ZW52','USADO','DELL 0WMJ54','Intel Core i5-4570',8,'DDR3','2 - 4 GB DDR3 SAMSUNG S1: 3644051859; S2: 2657889381',240,'SSD','240 GB PATRIOT SSD; S: PBEFBBA24110819504','Windows 11 Pro 21H2 x64','64-00-6A-0A-B2-00','N/A','N/A (ESCRITORIO)','GENIUS USB MOD: GK-150002; S: UD1612942061','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-03','MCBO','ALMACÉN','DARWIN DE LA OZ','ALMACEN1','LAPTOP','DELL','LATITUDE E6540','50S3K72','USADO','DELL 0RHT9R','Intel Core i5-4310M',8,'DDR3','2 - 4 Gb DDR3 SK HYNIX S1: 1012036354; SAMSUNG S2: 420839831',240,'SSD','240 GB LEXAR SSD; S: ME4609W109740','Windows 11 Pro 21H2 x64','F8-CA-B8-5A-97-E6','7C-5C-F8-A0-3F-B6','OPERATIVA','INTEGRADO','INTEGRADO',NULL),
      ('2026-12-03','MCBO','ALMACÉN','YUBISAI PEÑA','TC-HP19','LAPTOP','HP','ELITEBOOK 840 G3','5CG6454DCB','USADO','HP 8079','Intel Core i5-6300U',16,'DDR4','2 - 8 GB DDR4 SAMSUNG S1: 616522551; S2: 859875985',512,'SSD','512 GB HX SSD; S: HW202310001330','Windows 11 Pro 21H2 x64','C8-D3-FF-73-CA-12','F0-D5-BF-D9-51-57','OPERATIVA','INTEGRADO','INTEGRADO; FANTECH USB WG12R RAIGOR III',NULL),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','PERLA DELGADO','Pdelgado-PC','PC','DELL','OPTIPLEX 5050','4Z2WGP2','NUEVO','DELL 0FDY5C','Intel Core i7-7700',8,'DDR4','1 - 8 GB DDR4 SAMSUNG S1: 66087224',240,'SSD','240 GB ADATA SSD; S: 4N4523I3N4NK','Windows 11 Pro 25H2 x64','D8-9E-F3-47-1E-17','N/A','N/A (ESCRITORIO)','UNNO USB KB6701BK; S: DBKB6701BK24111665','AURA GS3 USB; S: 042725300100',NULL),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','ELISABETH GUTIERREZ','ASISTENTE1','PC','DELL','OPTIPLEX 9010','CC8J6V1','NUEVO','DELL 051FJ8','Intel Core i7-3770',16,'DDR3','4x4 GB DDR3 SK HYNIX S1-2: 230839118/583168846; RAMAXEL S3-4: 1823418903/2102206272',256,'SSD','256 GB Patriot P210 SSD S: P210NDBB24121401516','Windows 11 Pro 21H2 x64','18-03-73-25-C3-1A','N/A','N/A (ESCRITORIO)','GENIUS USB SLIMSTART 230; S: UL2123303705','GENIUS USB; NETSCROLL 120, S: 375030400098',NULL),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','YERALDIN HERNANDEZ','ADMIN2','PC','HP','RP5-5810','2UA8162PQS','USADO','Hewlett-Packard 2175','Intel Core i3-4150',8,'DDR3','2 - 4 GB DDR3 SK HYNIX S1: 821523489; MICRON S2: 1084164380',240,'SSD','240 GB ADATA SSD; S: 2N46292742R7','Windows 10 Pro, 22H2 x64','18-60-24-93-0C-32','N/A','N/A (ESCRITORIO)','DELUXE MOD: K6012 USB, S: K601221L000249','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','FRANCHESKA MUÑOZ','TCLPTP13','LAPTOP','DELL','LATITUDE E6540','HW5QXY1','USADO','DELL 05V0V4','Intel Core i5-4300M',8,'DDR3','2 - 4 GB DDR3 SK HYNIX S1: 3396494080; S2: 3379700480',256,'SSD','256 GB DAHUA SSD S: N8YK29A20A18394','Windows 10 Pro, v1909 x64','F0-1F-AF-58-3A-64','C4-D9-87-14-C6-DE','DAÑADA','INTEGRADO','INTEGRADO, IMEXX MOD: 26985 USB, S: 993016209','Batería dañada'),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','KARELIS LEMUS','ADMIN03','PC','VENRA','AMD FX','SIN SERIAL / OEM','USADO','GIGABYTE GA-78LMT-USB3','AMD FX-6300',8,'DDR3','2 - 4 GB DDR3 PNY ELECTRONICS S1: 2936340480; S2: N/A',240,'SSD','240 GB LEXAR SSD; S: ME4609W109633','Windows 8 Pro, v6.2 x64','F0-1F-AF-58-3A-64','C4-D9-87-14-C6-DE','N/A (ESCRITORIO)','LEADERTECH USB, S: N/A','GENIUS USB; DX-110, S: X6A92136106019',NULL),
      ('2026-12-04','MCBO','ADMINISTRACIÓN','MAIRELIS FINOL','TC-DELL74','PC','DELL','OPTIPLEX 3020','2Z6WW52','NUEVO','DELL 0WMJ54','Intel Core i5-4570',8,'DDR3','2 - 4 GB DDR3 RAMAXEL S1: 562345478; SAMSUNG S2: 1065817238',256,'SSD','256 GB DAHUA SSD S: NBYJ25A57A00558','Windows 11 Pro 21H2 x64','64-00-6A-0B-75-CC','N/A','N/A (ESCRITORIO)','IMEXX USB; S: IME-20355SP','IMEXX, MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-04','MCBO','CONTABILIDAD','JORGE URDANETA','CONTABILIDAD','LAPTOP','COMPAQ','QL15I58M8256','LD004934072500001840','NUEVO','Intel Alder Lake-P PCH','Intel Core i5-1235U',8,'DDR4','1 - 8 GB DDR4 SHENZHEN S1: 865478437',256,'NVMe','256 GB NVMe Express S: Y7TK005202T','Windows 11 Pro 26H2 x64','N/A','78-BE-81-9F-2F-FE','OPERATIVA','INTEGRADO','INTEGRADO, IMEXX MOD: 26985 USB, S: 993016209',NULL),
      ('2026-12-04','MCBO','CONTABILIDAD','CARLOS DELGADO','TPLBTP24','LAPTOP','HP','PAVILION DP7','CND90412H3','USADO','Compal 30F4','Intel Core 2 Duo P8600',4,'N/A','2 - 2 GB DDR2 SAMSUNG S1: 2010008199; S2: 1439451783',256,'SSD','256 GB DAHUA SSD S: N9YC28A00A00241','Windows 10 Pro, v10.0 x64','00-23-5A-22-E8-CB','00-21-5D-A4-35-C8','DAÑADA','INTEGRADO','INTEGRADO, GENERICO USB, S: N/A','Batería dañada / DDR2'),
      ('2026-12-04','MCBO','CONTABILIDAD','NAYJE COHEN','TC-HP-4','LAPTOP','HP','ELITEBOOK 840 G3','5CG9296VCD','USADO','HP 8079','Intel Core i5-6300U',16,'DDR4','1 - 16 GB DDR4 SAMSUNG S1: 269634361',256,'NVMe','256 GB NVMe Express SAMSUNG S: S3TNNE1JC27414','Windows 11 Pro 21H2 x64','F8-B4-6A-88-BA-9D','1C-1B-B5-EE-91-75','OPERATIVA','INTEGRADO, MICROSOFT USB MOD: KB-125; S: UD1612942070','INTEGRADO, DELUXE USB MOD: M139; S: M13922A000811',NULL),
      ('2026-12-04','MCBO','CONTABILIDAD','YEIYELIZ RODRIGUEZ','TCCPU8','PC','SENTEY','GENÉRICA','SIN SERIAL / OEM','NUEVO','ASRock H61M-DGS','Intel Core i7-2600K',10,'DDR3','1 - 8 GB y 1 - 2 GB DDR3 CORSAIR',240,'SSD','240 GB LEXAR SSD; S: ME4609W109735','Windows 10 Pro, v1909 x64','BC-5F-F4-30-13-7F','N/A','N/A (ESCRITORIO)','IMEXX USB; S: IME-20355SP','NINGUNO',NULL),
      ('2026-12-07','CAMPO BOSCAN','SIAHO','YARIDIS GOMEZ','PENDIENTE','PENDIENTE','N/A','N/A','SIN SERIAL / OEM','PENDIENTE','N/A','N/A',0,'N/A','N/A',0,'N/A','N/A','N/A','N/A','N/A','PENDIENTE','N/A','N/A','Pendiente levantamiento técnico (SIAHO - Excelencia)'),
      ('2026-12-07','CAMPO BOSCAN','SIAHO','MARIA LEON','PENDIENTE','PENDIENTE','N/A','N/A','SIN SERIAL / OEM','PENDIENTE','N/A','N/A',0,'N/A','N/A',0,'N/A','N/A','N/A','N/A','N/A','PENDIENTE','N/A','N/A','Pendiente levantamiento técnico (SIAHO - Vacuum)')
    ) AS t(fecha_reg, sucursal, dpto, resp, host, tipo, marca, modelo, serial_eq, estatus, mobo, cpu, ram_gb, tipo_ram, det_ram, disco_gb, tipo_disco, det_disco, so, mac_eth, mac_wifi, bat, tec, mou, obs)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.equipos_computo
      WHERE (serial_equipo <> 'SIN SERIAL / OEM' AND serial_equipo = v_rec.serial_eq)
         OR (responsable = v_rec.resp AND hostname = v_rec.host AND sucursal = v_rec.sucursal::public.it_sucursal)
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
        v_rec.fecha_reg::DATE, CASE WHEN v_rec.sucursal = 'CAMPO BOSCAN' THEN 120 ELSE 180 END, v_rec.obs
      )
      RETURNING id, id_activo INTO v_eq_id, v_eq_cod;

      INSERT INTO public.bitacora_movimientos (
        id_movimiento, fecha, id_activo, sucursal, tipo_movimiento,
        usuario_anterior, usuario_nuevo, departamento, motivo_detalle, ejecutado_por
      ) VALUES (
        '', (v_rec.fecha_reg || ' 09:00:00-04')::TIMESTAMPTZ, v_eq_cod, v_rec.sucursal,
        'CENSO INICIAL 2026', 'INVENTARIO BASE', v_rec.resp, v_rec.dpto,
        'Incorporación lote 3 - Base Maracaibo (MCBO)', 'COORDINACIÓN IT'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 3. SERVIDORES FÍSICOS (TC-SRV-001, TC-SRV-002 en red_infraestructura)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-04','MCBO','SERVIDOR FISICO','SISTEMAS','SERVERTC (SERVIDOR DE SISTEMAS)','LENOVO','N/A','SIN SERIAL','Windows Server 2022 Standard 21H2 x64 | Responsable: ADMINISTRADOR'),
      ('2026-12-04','MCBO','SERVIDOR FISICO','SISTEMAS','SERVIDOR DE ARCHIVOS','DELL','N/A','SIN SERIAL','Servidor de archivos local MCBO | Responsable: ADMINISTRADOR'),
      ('2026-12-03','MCBO','SWITCH','ESTIMACIÓN Y COSTOS','NODO ESTIMACIÓN Y COSTOS','DAHUA','DH-PFS3008-8GT','8E0887EPAJDCD54','8 PTOS GIGABIT | Mini UPS: BEG PROD ECO P18 (12000 mAh)'),
      ('2026-12-03','MCBO','SWITCH','ALMACÉN','NODO ALMACÉN MCBO','DAHUA','DH-PF83008-8GT','BE0887EPAJ50807','8 PTOS GIGABIT | UPS: LOGAN 8 TOMAS L-PW1500-PLUS (S: 310036687DC9893600226)')
    ) AS srv(fecha_s, sucursal, cat, dpto, nodo, marca, modelo, serial_s, notas)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.red_infraestructura WHERE ubicacion_nodo = v_rec.nodo AND sucursal = v_rec.sucursal::public.it_sucursal
    ) THEN
      INSERT INTO public.red_infraestructura (
        id_activo, fecha_registro, sucursal, categoria, departamento, ubicacion_nodo,
        marca, modelo, ip_gestion, capacidad_puertos, serial, ssid_red,
        respaldo_mini_ups, ultimo_mtto, frecuencia_dias, notas_tecnicas, estado
      ) VALUES (
        '', v_rec.fecha_s::DATE, v_rec.sucursal::public.it_sucursal, v_rec.cat::public.it_categoria_red_infra,
        v_rec.dpto, v_rec.nodo, v_rec.marca, v_rec.modelo, 'N/A', 'SERVIDOR LOCAL', v_rec.serial_s,
        'N/A', 'N/A', v_rec.fecha_s::DATE, 180, v_rec.notas, 'OPERATIVO'
      )
      RETURNING id_activo INTO v_eq_cod;

      INSERT INTO public.bitacora_movimientos (
        id_movimiento, fecha, id_activo, sucursal, tipo_movimiento,
        usuario_anterior, usuario_nuevo, departamento, motivo_detalle, ejecutado_por
      ) VALUES (
        '', (v_rec.fecha_s || ' 09:30:00-04')::TIMESTAMPTZ, v_eq_cod, v_rec.sucursal,
        'CENSO INICIAL 2026', 'INVENTARIO BASE', 'ADMINISTRADOR', v_rec.dpto,
        'Alta Servidor Físico: ' || v_rec.nodo, 'COORDINACIÓN IT'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 4. MONITORES EXTERNOS NUEVOS EN MCBO (11 monitores)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('MCBO','RRHH','ANNY SUAREZ','NOMINA-PC2','DAHUA','20"','AB03759PA100158','DAHUA 20" S: AB03759PA100158','2026-12-03'),
      ('MCBO','RRHH','GISELL FERNANDEZ','NOMINA-PC1','MACH','20"','KS042026052934','MACH LED 20", S: KS042026052934','2026-12-04'),
      ('MCBO','COMPRAS','MARILYN DELGADO','TC-DELL72','AON','24"','W2438SG-24BT10100-00198N','AON LED 24", S: W2438SG-24BT10100-00198N','2026-12-04'),
      ('MCBO','ALMACÉN','DARWIN DE LA OZ','TC-DELL71','SPIDERTEC','21.5"','SPI22HD122501940','SPIDERTEC LED 21.5", S: SPI22HD122501940','2026-12-03'),
      ('MCBO','ALMACÉN','YUBISAI PEÑA','TC-HP19','MACH','20"','KS042026053266','MACH LED 20", S: KS042026053266','2026-12-03'),
      ('MCBO','ADMINISTRACIÓN','PERLA DELGADO','Pdelgado-PC','SPIDERTEC','23.8"','SPI24HDW092500099','SPIDERTEC LED 23.8", S: SPI24HDW092500099','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','ELISABETH GUTIERREZ','ASISTENTE1','SIRAGON','24"','24MT5010250507415','SIRAGON LED 24", S: 24MT5010250507415','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','YERALDIN HERNANDEZ','ADMIN2','COMPAQ','24"','LDQM24FSW10H0525000632','COMPAQ LED 24", S: LDQM24FSW10H0525000632','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','KARELIS LEMUS','ADMIN03','DAHUA','20"','AB03759PA100195','DAHUA LED 20", S: AB03759PA100195','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','MAIRELIS FINOL','TC-DELL74','SPIDERTEC','22"','SPI22HD122500928','SPIDERTEC LED 22", S: SPI22HD122500928','2026-12-04'),
      ('MCBO','CONTABILIDAD','YEIYELIZ RODRIGUEZ','TCCPU8','BENQ','20"','ETX4B03150019','BENQ 20" MOD: ET-0025-TA, S: ETX4B03150019','2026-12-04'),
      ('CAMPO BOSCAN','EXCELENCIA / VACUUM','JOHANELL GARCIA','TC-HP13','SPIDERTEC','21.5"','SPI22HD042601469','SPIDERTEC 21.5" S: SPI22HD042601469 (Monitor adicional laptop)','2026-12-02')
    ) AS m(sucursal, dpto, resp, host, marca, tamano, serial_m, descr, fecha_m)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.monitores WHERE serial_monitor = v_rec.serial_m) THEN
      SELECT id INTO v_eq_id FROM public.equipos_computo WHERE responsable = v_rec.resp AND hostname = v_rec.host LIMIT 1;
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
  -- 5. IMPRESORAS NUEVAS EN MCBO (5 impresoras)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('MCBO','RRHH','IDE MARIN','RRHH','CANON','F166400','NTGA536939','USB / WI-FI','CANON LASER, MOD: F166400, S: NTGA536939, POR USB Y WIFI','2026-12-03'),
      ('MCBO','ADMINISTRACIÓN','PERLA DELGADO','Pdelgado-PC','RICOH','MP IM 550F','320XC56304','ETHERNET','RICOH LASER, MPIM 550F, S: 320XC56304, RED CABLE, IP: 192.168.11.18','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','PERLA DELGADO','Pdelgado-PC','CANON','F166400','NCSA314545','USB / WI-FI','CANON LASER, MOD: F166400, S: NCSA314545, POR USB Y WIFI','2026-12-04'),
      ('MCBO','ADMINISTRACIÓN','YERALDIN HERNANDEZ','ADMIN2','CANON','F166400','NTGA693164','USB / WI-FI','CANON LASER, MOD: F166400, S: NTGA693164, POR USB Y WIFI','2026-12-04'),
      ('MCBO','CONTABILIDAD','JORGE URDANETA','CONTABILIDAD','HP','LASERJET PRO MFP M426fdn','PHB8J4G9ZR','ETHERNET','HP LASERJET PRO MFP M426fdn, S: PHB8J4G9ZR, RED CABLE','2026-12-04')
    ) AS imp(sucursal, dpto, resp, host, marca, modelo, serial_i, con, descr, fecha_i)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM public.impresoras WHERE serial_impresora = v_rec.serial_i) THEN
      SELECT id INTO v_eq_id FROM public.equipos_computo WHERE responsable = v_rec.resp AND hostname = v_rec.host LIMIT 1;
      INSERT INTO public.impresoras (
        id_impresora, sucursal, departamento, responsable_usuario, equipo_asociado_id,
        marca, modelo, serial_impresora, conexion, descripcion_completa,
        ultimo_mtto, frecuencia_dias, estado
      ) VALUES (
        '', v_rec.sucursal::public.it_sucursal, v_rec.dpto, v_rec.resp, v_eq_id,
        v_rec.marca, v_rec.modelo, v_rec.serial_i, v_rec.con::public.it_conexion_impresora,
        v_rec.descr, v_rec.fecha_i::DATE, 90, 'OPERATIVA'
      );
    END IF;
  END LOOP;

  -- ==========================================================================
  -- 6. UPS NUEVOS EN MCBO (11 UPS únicos)
  -- ==========================================================================
  FOR v_rec IN
    SELECT * FROM (VALUES
      ('2026-12-03','MCBO','UPS / RESPALDO','RRHH','ANNY SUAREZ','NOMINA-PC2','NEXCOM','N/A','750 VA','4 TOMAS','C1211422460236','NEXCOM 4 TOMAS'),
      ('2026-12-04','MCBO','UPS / RESPALDO','RRHH','GISELL FERNANDEZ','NOMINA-PC1','XMART','SUPRA 900','900 VA','4 TOMAS','321007100392','XMART SUPRA 900'),
      ('2026-12-04','MCBO','UPS / RESPALDO','COMPRAS','MARILYN DELGADO','TC-DELL72','EXPLORER','N/A','750 VA','4 TOMAS','310021103759131600984','EXPLORE 4 TOMAS'),
      ('2026-12-03','MCBO','UPS / RESPALDO','ALMACÉN','DARWIN DE LA OZ','TC-DELL71','UNITEC','UN-I1200','1200 VA','4 TOMAS','E2312001831','Compartido en Almacén (TC-DELL71 / Yubisai Peña)'),
      ('2026-12-04','MCBO','UPS / RESPALDO','ADMINISTRACIÓN','PERLA DELGADO','Pdelgado-PC','EXPLORER','N/A','450 W','4 TOMAS','310021103874896901081','EXPLORER 4 TOMAS 450W'),
      ('2026-12-04','MCBO','UPS / RESPALDO','ADMINISTRACIÓN','ELISABETH GUTIERREZ','ASISTENTE1','DAHUA','N/A','480 VA','2 TOMAS','910813730012406290292','DAHUA 2 TOMAS 480 VA'),
      ('2026-12-04','MCBO','UPS / RESPALDO','ADMINISTRACIÓN','YERALDIN HERNANDEZ','ADMIN2','DAHUA','N/A','480 VA','2 TOMAS','910813730012404290460','DAHUA 2 TOMAS 480 VA'),
      ('2026-12-04','MCBO','UPS / RESPALDO','ADMINISTRACIÓN','FRANCHESKA MUÑOZ','TCLPTP13','UNITEC','UN-I1200','1200 VA','4 TOMAS','E2312001025','Compartido en Administración (Francheska Muñoz / Mairelis Finol)'),
      ('2026-12-04','MCBO','UPS / RESPALDO','ADMINISTRACIÓN','KARELIS LEMUS','ADMIN03','NUWE','NW-08UP','480 VA','4 TOMAS','25022805750','NUWE 4 TOMAS 480 VA'),
      ('2026-12-04','MCBO','UPS / RESPALDO','CONTABILIDAD','CARLOS DELGADO','TPLBTP24','EXPLORER','N/A','450 W','4 TOMAS','BORROSO','EXPLORER 4 TOMAS 450W'),
      ('2026-12-04','MCBO','UPS / RESPALDO','CONTABILIDAD','YEIYELIZ RODRIGUEZ','TCCPU8','DAHUA','N/A','480 VA','2 TOMAS','910813730012404290248','DAHUA 2 TOMAS 480 VA')
    ) AS u(fecha_u, sucursal, cat, dpto, resp, host, marca, modelo, cap, tomas, serial_u, notas)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM public.energia_ups
      WHERE (serial NOT IN ('SIN SERIAL', 'BORROSO') AND serial = v_rec.serial_u)
         OR (responsable_equipo = v_rec.resp AND marca = v_rec.marca)
    ) THEN
      SELECT id INTO v_eq_id FROM public.equipos_computo WHERE responsable = v_rec.resp AND hostname = v_rec.host LIMIT 1;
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
END $$;

-- Verificación de totales consolidados tras el Lote 3
SELECT * FROM public.v_it_resumen_kpis;
