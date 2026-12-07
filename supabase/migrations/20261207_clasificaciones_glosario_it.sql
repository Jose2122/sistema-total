-- ============================================================================
-- TABLA DE CLASIFICACIONES VIGENTES Y GLOSARIO IT — TOTAL CLEAN, C.A.
-- Permite consultar el catálogo oficial vigente y registrar nuevas clasificaciones.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.clasificaciones_it (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  grupo VARCHAR(80) NOT NULL DEFAULT 'Movilidad y Periféricos',
  nombre VARCHAR(150) NOT NULL,
  sigla VARCHAR(25) UNIQUE NOT NULL,
  formato_codigo VARCHAR(40) NOT NULL,
  ejemplo_o_control VARCHAR(60) NOT NULL,
  tipo_control VARCHAR(30) NOT NULL DEFAULT 'INDIVIDUAL', -- 'INDIVIDUAL' | 'STOCK'
  tabla_destino VARCHAR(60) NOT NULL DEFAULT 'accesorios_movilidad',
  glosario TEXT NOT NULL,
  es_base BOOLEAN NOT NULL DEFAULT FALSE,
  activa BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.clasificaciones_it ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "it_auth_all_clasificaciones_it" ON public.clasificaciones_it;
CREATE POLICY "it_auth_all_clasificaciones_it" ON public.clasificaciones_it
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Precarga de las 31 clasificaciones vigentes oficiales
INSERT INTO public.clasificaciones_it (grupo, nombre, sigla, formato_codigo, ejemplo_o_control, tipo_control, tabla_destino, glosario, es_base) VALUES
('Inventario Actual', 'Computador de Escritorio (PC)', 'PC', 'TC-PC-###', 'TC-PC-001', 'INDIVIDUAL', 'equipos_computo', 'Estaciones de trabajo fijas (torre/desktop). En hostnames se usa CPU.', TRUE),
('Inventario Actual', 'Computador Portátil (Laptop)', 'LAP', 'TC-LAP-###', 'TC-LAP-001', 'INDIVIDUAL', 'equipos_computo', 'Equipos portátiles asignados a personal administrativo o de campo.', TRUE),
('Inventario Actual', 'Monitor Externo', 'MTR', 'TC-MON-###', 'TC-MON-001', 'INDIVIDUAL', 'monitores', 'Pantallas adicionales o de PC de escritorio.', TRUE),
('Inventario Actual', 'Impresora / Multifuncional', 'IMP', 'TC-IMP-###', 'TC-IMP-001', 'INDIVIDUAL', 'impresoras', 'Equipos de impresión láser, tinta continua o red.', TRUE),
('Inventario Actual', 'Unidad de Respaldo Eléctrico (UPS)', 'UPS', 'TC-UPS-###', 'TC-UPS-001', 'INDIVIDUAL', 'energia_ups', 'UPS de puestos de trabajo y respaldo eléctrico.', TRUE),
('Inventario Actual', 'Nodo de Red / Router', 'RED', 'TC-RED-###', 'TC-RED-001', 'INDIVIDUAL', 'red_infraestructura', 'Routers principales o nodos de distribución.', TRUE),
('Inventario Actual', 'Equipo Inactivo / Desincorporado', 'INA', 'TC-INA-###', 'TC-INA-001', 'INDIVIDUAL', 'equipos_inactivos', 'Hardware fuera de servicio, en taller o para repuestos.', TRUE),
('Ampliación Infraestructura', 'Switch de Red', 'SW', 'TC-SW-###', 'TC-SW-001', 'INDIVIDUAL', 'red_infraestructura', 'Switches administrables o no administrables en rack o área.', TRUE),
('Ampliación Infraestructura', 'Punto de Acceso Wi-Fi / Mesh', 'AP', 'TC-AP-###', 'TC-AP-001', 'INDIVIDUAL', 'red_infraestructura', 'Access Points y nodos Mesh (ej. TP-Link Deco / Mercusys).', TRUE),
('Ampliación Infraestructura', 'Antena / Kit Satelital Starlink', 'STK', 'TC-STK-###', 'TC-STK-001', 'INDIVIDUAL', 'red_infraestructura', 'Antenas satelitales y routers Starlink.', TRUE),
('Ampliación Infraestructura', 'Servidor Físico', 'SRV', 'TC-SRV-###', 'TC-SRV-001', 'INDIVIDUAL', 'red_infraestructura', 'Servidores locales (Windows Server, SQL, archivos).', TRUE),
('Seguridad y Control', 'Cámara de Seguridad CCTV', 'CMR', 'TC-CMR-###', 'TC-CMR-001', 'INDIVIDUAL', 'camaras_cctv', 'Cámaras IP / Wi-Fi (ej. Imou en Base y Campo Boscán).', TRUE),
('Seguridad y Control', 'Control Biométrico / Huellero', 'HLL', 'TC-HLL-###', 'TC-HLL-001', 'INDIVIDUAL', 'camaras_cctv', 'Relojes marcadores de asistencia de personal.', TRUE),
('Movilidad y Periféricos', 'Teléfono Celular Corporativo', 'CLL', 'TC-CLL-###', 'TC-CLL-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Líneas y equipos móviles asignados a operaciones.', TRUE),
('Movilidad y Periféricos', 'Proyector / Video Beam', 'PRY', 'TC-PRY-###', 'TC-PRY-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Equipos audiovisuales de sala de reuniones.', TRUE),
('Movilidad y Periféricos', 'Regleta / Protector de Voltaje', 'PRT', 'TC-PRT-###', 'TC-PRT-001', 'INDIVIDUAL', 'energia_ups', 'Protectores electrónicos sin batería de respaldo.', TRUE),
('Accesorios y Periféricos', 'Teclado', 'TCL', 'TC-TCL-###', 'TC-TCL-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Teclados USB o inalámbricos asignados a estaciones.', TRUE),
('Accesorios y Periféricos', 'Mouse', 'MOU', 'TC-MOU-###', 'TC-MOU-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Ratones ópticos USB o inalámbricos.', TRUE),
('Accesorios y Periféricos', 'Cargador / Adaptador de Corriente', 'CRG', 'TC-CRG-###', 'TC-CRG-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Cargadores de laptops, tablets o celulares corporativos.', TRUE),
('Accesorios y Periféricos', 'Pendrive / Memoria USB', 'PDV', 'TC-PDV-###', 'TC-PDV-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Unidades de almacenamiento flash USB portátiles.', TRUE),
('Accesorios y Periféricos', 'Batería Laptop', 'BDL', 'TC-BDL-###', 'TC-BDL-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Baterías de reemplazo o inventario para equipos portátiles.', TRUE),
('Accesorios y Periféricos', 'Cornetas / Altavoces', 'CRT', 'TC-CRT-###', 'TC-CRT-001', 'INDIVIDUAL', 'accesorios_movilidad', 'Cornetas de escritorio USB / Jack 3.5 mm.', TRUE),
('Consumibles y Cables (Stock)', 'Cable de Poder AC (3 puntas)', 'CBL-PWR', 'TC-CBL-PWR', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable estándar de alimentación para PC, monitores e impresoras.', TRUE),
('Consumibles y Cables (Stock)', 'Cable de Video HDMI', 'CBL-HDMI', 'TC-CBL-HDMI', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable de video digital HDMI (1.5 m / 3 m).', TRUE),
('Consumibles y Cables (Stock)', 'Cable de Video VGA', 'CBL-VGA', 'TC-CBL-VGA', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable analógico VGA con filtros de ferrita.', TRUE),
('Consumibles y Cables (Stock)', 'Adaptador VGA a HDMI', 'ADP-VH', 'TC-ADP-VH', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Convertidor de señal analógica VGA a digital HDMI.', TRUE),
('Consumibles y Cables (Stock)', 'Cable DisplayPort / Mini DP', 'CBL-DP', 'TC-CBL-DP', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable de video DisplayPort para monitores/equipos Dell/HP.', TRUE),
('Consumibles y Cables (Stock)', 'Adaptador HDMI a VGA', 'ADP-HV', 'TC-ADP-HV', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Convertidor de señal digital HDMI a VGA.', TRUE),
('Consumibles y Cables (Stock)', 'Patch Cord de Red UTP Cat6', 'CBL-UTP', 'TC-CBL-UTP', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cables de red certificados (1 m, 2 m, 3 m) para estaciones.', TRUE),
('Consumibles y Cables (Stock)', 'Cable USB Impresora (Tipo A-B)', 'CBL-IMP', 'TC-CBL-IMP', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable de datos USB para impresoras y escáneres.', TRUE),
('Consumibles y Cables (Stock)', 'Cable Trébol / Mickey (Cargador)', 'CBL-TRB', 'TC-CBL-TRB', 'Control por Lote / Stock', 'STOCK', 'stock_consumibles_it', 'Cable de alimentación de 3 pines para fuentes de laptop.', TRUE)
ON CONFLICT (sigla) DO NOTHING;
