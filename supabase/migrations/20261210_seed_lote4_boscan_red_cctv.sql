-- ============================================================================
-- SEED INCREMENTAL LOTE 4: CAMPO BOSCÁN (RED, CÁMARAS IMOU, MINI UPS Y PERIFÉRICOS)
-- Total Clean, C.A. — Inserta ÚNICAMENTE activos nuevos (verificados por serial).
-- Los equipos ya cargados en Lote 2 (MTTO. MAYOR, Deco Almacén, AC1200, Starlink/MR80X
-- de Mtto. Mecánico) se omiten intactos y NO se modifican.
-- ============================================================================

-- 1. INFRAESTRUCTURA DE RED NUEVA (10 equipos en CAMPO BOSCAN)
INSERT INTO public.red_infraestructura (
  fecha_registro, sucursal, categoria, departamento, ubicacion_nodo,
  marca, modelo, capacidad_puertos, serial, ssid_red,
  respaldo_mini_ups, credenciales_acceso, estado
)
SELECT
  v.fecha_registro::date,
  v.sucursal::public.it_sucursal,
  v.categoria::public.it_categoria_red_infra,
  v.departamento,
  v.ubicacion_nodo,
  v.marca,
  v.modelo,
  v.capacidad_puertos,
  v.serial,
  v.ssid_red,
  v.respaldo_mini_ups,
  v.credenciales_acceso,
  'OPERATIVO'::public.it_estado_operativo
FROM (
  VALUES
    ('2026-12-07','CAMPO BOSCAN','ROUTER','ALMACÉN','ALMACÉN - DISPONIBLE','MERCUSYS','MR85X','1 WAN y 3 LAN Gigabit','2254428000286','NINGUNA','NINGUNO','N/A'),
    ('2026-12-07','CAMPO BOSCAN','STARLINK','ALMACÉN','ALMACÉN - DISPONIBLE','STARLINK','UTR-232','1 WAN y 2 LAN Gigabit','W3FV604BMVA00208','NINGUNA','NINGUNO','N/A'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','ALMACÉN','ALMACÉN - DISPONIBLE','TP-LINK','DECO X50','2 LAN Gigabit','22570NJA01229','NINGUNA','NINGUNO','N/A'),
    ('2026-12-07','CAMPO BOSCAN','STARLINK','SERVICIOS GENERALES','LUIS FALLICA','STARLINK','UTR-232','1 WAN y 2 LAN Gigabit','W3WV000001794868','NINGUNA','NINGUNO','N/A'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','SERVICIOS GENERALES','LUIS FALLICA','TP-LINK','DECO X50','2 LAN Gigabit','22570NJB01229','NINGUNA','NINGUNO','N/A'),
    ('2026-12-07','CAMPO BOSCAN','STARLINK','EXCELENCIA','EXCELENCIA - OPERACIONES','STARLINK','UTR-232','1 WAN y 2 LAN Gigabit','W3WV00000296622','TOTALCLEAN 2.4 Y 5G','BEG PROD ECO P18 (12000 mAh)','Totalcleancb2025'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','EXCELENCIA','EXCELENCIA - OPERACIONES','TP-LINK','DECO X50','2 LAN Gigabit','224B254C00997','TOTALCLEAN 2.4 Y 5G','NINGUNO','Totalcleancb2025'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','EXCELENCIA','EXCELENCIA - ASESORES','TP-LINK','DECO X50','2 LAN Gigabit','2248254B00997','TOTALCLEAN 2.4 Y 5G','NINGUNO','Totalcleancb2025'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','GERENCIA GENERAL','GERENCIA','TP-LINK','DECO X50','2 LAN Gigabit','2248254C00661','TOTALCLEAN 2.4 Y 5G','NINGUNO','Totalcleancb2025'),
    ('2026-12-07','CAMPO BOSCAN','ACCESS POINT','SIAHO','SIAHO - EXCELENCIA','TP-LINK','DECO X50','2 LAN Gigabit','2248254A00997','TOTALCLEAN 2.4 Y 5G','NINGUNO','Totalcleancb2025')
) AS v(
  fecha_registro, sucursal, categoria, departamento, ubicacion_nodo,
  marca, modelo, capacidad_puertos, serial, ssid_red,
  respaldo_mini_ups, credenciales_acceso
)
WHERE NOT EXISTS (
  SELECT 1 FROM public.red_infraestructura r
  WHERE UPPER(TRIM(r.serial)) = UPPER(TRIM(v.serial))
);

-- 2. MINI UPS NUEVOS (2 unidades en CAMPO BOSCAN, verificados por serial)
INSERT INTO public.energia_ups (
  fecha_registro, sucursal, categoria, departamento, responsable_equipo,
  marca, modelo, capacidad_va, nro_tomas, serial, estado
)
SELECT
  v.fecha_registro::date,
  v.sucursal::public.it_sucursal,
  'MINI UPS'::public.it_categoria_energia,
  v.departamento,
  v.responsable_equipo,
  v.marca,
  v.modelo,
  v.capacidad_va,
  'N/A',
  v.serial,
  'OPERATIVO'::public.it_estado_operativo
FROM (
  VALUES
    ('2026-12-07','CAMPO BOSCAN','ALMACÉN','NODO ALMACÉN (DECO X50)','BEGPROD','ECO P18','12000 mAh','260506034817'),
    ('2026-12-07','CAMPO BOSCAN','EXCELENCIA','EXCELENCIA - OPERACIONES (STARLINK)','BEGPROD','ECO P18','12000 mAh','2407080101520')
) AS v(fecha_registro, sucursal, departamento, responsable_equipo, marca, modelo, capacidad_va, serial)
WHERE NOT EXISTS (
  SELECT 1 FROM public.energia_ups u
  WHERE UPPER(TRIM(u.serial)) = UPPER(TRIM(v.serial))
);

-- 3. CÁMARAS DE SEGURIDAD CCTV IMOU WI-FI (5 cámaras nuevas en CAMPO BOSCAN)
INSERT INTO public.camaras_cctv (
  fecha_registro, sucursal, zona_ubicacion, tipo, marca, modelo,
  serial, ip_o_canal, resolucion, vision_nocturna, respaldo_ups,
  observaciones, estado
)
SELECT
  v.fecha_registro::date,
  v.sucursal::public.it_sucursal,
  v.zona_ubicacion,
  'CAMARA IP'::public.it_tipo_camara,
  'IMOU',
  'CAMARA WIFI',
  v.serial,
  'Total Clean IoT',
  '1080p / 2MP',
  TRUE,
  'NINGUNO',
  v.observaciones,
  'OPERATIVA'::public.it_estado_camara
FROM (
  VALUES
    ('2026-12-07','CAMPO BOSCAN','MANTENIMIENTO MAYOR','20F458JPSF4FCB0','Fuente serial: ETIQUETA • 1 Puerto Ethernet • Red Wi-Fi Total Clean IoT'),
    ('2026-12-07','CAMPO BOSCAN','GARITA ENTRADA','20F45BJPSFAEF78','Fuente serial: ETIQUETA • 1 Puerto Ethernet • Red Wi-Fi Total Clean IoT'),
    ('2026-12-08','CAMPO BOSCAN','ENTRADA PRINCIPAL','D9083AFPSF1AC78','Fuente serial: APP • 1 Puerto Ethernet • Red Wi-Fi Total Clean IoT'),
    ('2026-12-08','CAMPO BOSCAN','EXCELENCIA OPERACIONES','D9083AFPSFA0273','Fuente serial: APP • 1 Puerto Ethernet • Red Wi-Fi Total Clean IoT'),
    ('2026-12-08','CAMPO BOSCAN','ALMACÉN','D9083AFPSF2B3B2','Fuente serial: APP • 1 Puerto Ethernet • Red Wi-Fi Total Clean IoT')
) AS v(fecha_registro, sucursal, zona_ubicacion, serial, observaciones)
WHERE NOT EXISTS (
  SELECT 1 FROM public.camaras_cctv c
  WHERE UPPER(TRIM(c.serial)) = UPPER(TRIM(v.serial))
);

-- 4. MONITOR NUEVO (LUIS FALLICA — SERVICIOS GENERALES, CAMPO BOSCAN)
INSERT INTO public.monitores (
  sucursal, departamento, responsable, marca, tamano_pulgadas,
  serial_monitor, descripcion_completa, estado
)
SELECT
  'CAMPO BOSCAN'::public.it_sucursal,
  'SERVICIOS GENERALES',
  'LUIS FALLICA',
  'DAHUA',
  '20"',
  'AD06C74PA100181',
  'DAHUA 20", S: AD06C74PA100181',
  'OPERATIVO'::public.it_estado_operativo
WHERE NOT EXISTS (
  SELECT 1 FROM public.monitores m
  WHERE UPPER(TRIM(m.serial_monitor)) = 'AD06C74PA100181'
);

-- 5. IMPRESORAS NUEVAS (HILDA COLINA — MTTO MAYOR y LUIS FALLICA — SERVICIOS GENERALES)
INSERT INTO public.impresoras (
  sucursal, departamento, responsable_usuario, equipo_asociado_id,
  marca, modelo, serial_impresora, conexion, descripcion_completa, estado
)
SELECT
  v.sucursal::public.it_sucursal,
  v.departamento,
  v.responsable_usuario,
  (SELECT id FROM public.equipos_computo e
   WHERE UPPER(TRIM(e.responsable)) = UPPER(TRIM(v.responsable_usuario))
     AND e.sucursal = v.sucursal::public.it_sucursal
   LIMIT 1),
  v.marca,
  v.modelo,
  v.serial_impresora,
  'USB / WI-FI'::public.it_conexion_impresora,
  v.descripcion_completa,
  'OPERATIVA'::public.it_estado_impresora
FROM (
  VALUES
    ('CAMPO BOSCAN','MANTENIMIENTO MAYOR','HILDA COLINA','CANON','LASER F16400','NTGA679900','CANON LASER, MOD: F16400, S: NTGA679900, POR USB Y WIFI'),
    ('CAMPO BOSCAN','SERVICIOS GENERALES','LUIS FALLICA','CANON','LASER F16400','NTGA716809','CANON LASER, MOD: F16400, S: NTGA716809, POR USB Y WIFI')
) AS v(sucursal, departamento, responsable_usuario, marca, modelo, serial_impresora, descripcion_completa)
WHERE NOT EXISTS (
  SELECT 1 FROM public.impresoras i
  WHERE UPPER(TRIM(i.serial_impresora)) = UPPER(TRIM(v.serial_impresora))
);

-- ============================================================================
-- 6. NUEVOS ACTIVOS DETECTADOS EN LOTE MCBO (SOLO LOS QUE NO EXISTÍAN)
--    - Laptop ACER ASPIRE G15-42P de JOSE CONTRERAS (NXJJHAA00354904F003400)
--    - PC DELL OPTIPLEX 3050 de DANIEL NAVA (FFQJHB2) + Monitor HP E221c (CNK3270J5X)
--    - UPS LOGAN 6 TOMAS de CARLOS NUCETTE (310036687DC9893600225)
--    Los otros 28 registros de MCBO ya existen y NO se modifican.
-- ============================================================================

-- 6.1 Equipos de Cómputo nuevos en MCBO
INSERT INTO public.equipos_computo (
  fecha_registro, sucursal, departamento, responsable, hostname, tipo,
  marca, modelo, serial_equipo, estatus, tarjeta_madre, procesador,
  ram_gb, tipo_ram, detalle_ram_seriales, disco_gb, tipo_disco, detalle_disco_serial,
  sistema_operativo, mac_ethernet, mac_wifi, estado_bateria, teclado, mouse,
  ultimo_mtto, proximo_mtto
)
SELECT
  v.fecha_registro::date,
  'MCBO'::public.it_sucursal,
  v.departamento,
  v.responsable,
  v.hostname,
  v.tipo::public.it_tipo_equipo,
  v.marca,
  v.modelo,
  v.serial_equipo,
  v.estatus::public.it_estatus_equipo,
  v.tarjeta_madre,
  v.procesador,
  v.ram_gb,
  v.tipo_ram::public.it_tipo_ram,
  v.detalle_ram,
  v.disco_gb,
  v.tipo_disco::public.it_tipo_disco,
  v.detalle_disco,
  v.so,
  v.mac_eth,
  v.mac_wifi,
  v.bateria::public.it_estado_bateria,
  v.teclado,
  v.mouse,
  NULL,
  NULL
FROM (
  VALUES
    (
      '2026-12-08','SISTEMAS','JOSE CONTRERAS','Optimizacion','LAPTOP',
      'ACER','ASPIRE G15-42P','NXJJHAA00354904F003400','NUEVO',
      'BC Callisto_BCU','AMD Ryzen 7 7730U',
      8,'DDR4','1 - 8 GB DDR4, APACER, S: 1664168004',
      512,'NVMe','512 GB NVM WD PC, S: 25389Y405262',
      'Windows 11 Pro 26H2 x64','38-A7-46-B9-C3-22','50-2E-91-F6-06-86',
      'OPERATIVA','INTEGRADO','INTEGRADO'
    ),
    (
      '2026-10-27','ESTIMACIÓN Y COSTOS','DANIEL NAVA','DELL','PC',
      'DELL','OPTIPLEX 3050','FFQJHB2','PENDIENTE',
      'DELL 05XGC8','Intel Core i5-6500',
      8,'DDR3','2 - 4 GB DDR3 SK HYNIX S1: 2676597301, RAMAXEL TECHNOLOGY S2: 1958852418',
      250,'SSD','250 GB WDC SSD, S: 205140801979',
      'Windows 11 Pro, 24H2 x64','18-66-DA-13-0E-D3','N/A',
      'N/A (ESCRITORIO)','SPIDERTEC USB GENERICO','SPIDERTEC USB GENERICO'
    )
) AS v(
  fecha_registro, departamento, responsable, hostname, tipo,
  marca, modelo, serial_equipo, estatus, tarjeta_madre, procesador,
  ram_gb, tipo_ram, detalle_ram, disco_gb, tipo_disco, detalle_disco,
  so, mac_eth, mac_wifi, bateria, teclado, mouse
)
WHERE NOT EXISTS (
  SELECT 1 FROM public.equipos_computo e
  WHERE UPPER(TRIM(e.serial_equipo)) = UPPER(TRIM(v.serial_equipo))
);

-- Eliminar placeholder PENDIENTE vacío de JOSE CONTRERAS solo si ya quedó cargada su laptop real
DELETE FROM public.equipos_computo
WHERE UPPER(TRIM(responsable)) IN ('JOSE CONTRERAS', 'JOSE CONTERAS')
  AND tipo = 'PENDIENTE'
  AND serial_equipo = 'SIN SERIAL / OEM'
  AND EXISTS (
    SELECT 1 FROM public.equipos_computo
    WHERE UPPER(TRIM(serial_equipo)) = 'NXJJHAA00354904F003400'
  );

-- 6.2 Monitor nuevo en MCBO (HP E221c 22" — DANIEL NAVA)
INSERT INTO public.monitores (
  sucursal, departamento, responsable, equipo_asociado_id,
  marca, tamano_pulgadas, serial_monitor, descripcion_completa, estado
)
SELECT
  'MCBO'::public.it_sucursal,
  'ESTIMACIÓN Y COSTOS',
  'DANIEL NAVA',
  (SELECT id FROM public.equipos_computo WHERE UPPER(TRIM(serial_equipo)) = 'FFQJHB2' LIMIT 1),
  'HP',
  '22"',
  'CNK3270J5X',
  'HP E221c 22", S: CNK3270J5X',
  'OPERATIVO'::public.it_estado_operativo
WHERE NOT EXISTS (
  SELECT 1 FROM public.monitores m
  WHERE UPPER(TRIM(m.serial_monitor)) = 'CNK3270J5X'
);

-- 6.3 UPS nuevo en MCBO (LOGAN L-PW1500-PLUS — CARLOS NUCETTE)
INSERT INTO public.energia_ups (
  fecha_registro, sucursal, categoria, departamento, responsable_equipo,
  equipo_asociado_id, marca, modelo, capacidad_va, nro_tomas, serial, estado
)
SELECT
  '2026-10-27'::date,
  'MCBO'::public.it_sucursal,
  'UPS / RESPALDO'::public.it_categoria_energia,
  'ESTIMACIÓN Y COSTOS',
  'CARLOS NUCETTE',
  (SELECT id FROM public.equipos_computo WHERE UPPER(TRIM(serial_equipo)) = 'DGX2V62' LIMIT 1),
  'LOGAN',
  'L-PW1500-PLUS',
  '1500 VA',
  '6 TOMAS',
  '310036687DC9893600225',
  'OPERATIVO'::public.it_estado_operativo
WHERE NOT EXISTS (
  SELECT 1 FROM public.energia_ups u
  WHERE UPPER(TRIM(u.serial)) = '310036687DC9893600225'
);

