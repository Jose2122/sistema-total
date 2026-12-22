// Catálogos, constantes y utilidades del Módulo de Gestión IT — Total Clean, C.A.

export const IT_SUBMODULOS_CATALOGO = [
  { id: 'it_dashboard', label: 'Panel IT (Ejecutivo)' },
  { id: 'it_inventario', label: 'Inventario de Activos' },
  { id: 'it_mantenimiento', label: 'Mantenimientos Preventivos' },
  { id: 'it_documentos', label: 'Actas y Etiquetas QR' },
  { id: 'it_formatos', label: 'Formatos y Bitácora Diaria' },
  { id: 'it_clasificaciones', label: 'Clasificaciones y Glosario' },
  { id: 'it_bitacora', label: 'Bitácora e Importación' },
];

export const SUCURSALES_IT = ['MCBO', 'CAMPO BOSCAN'];

export const DEPARTAMENTOS_IT = [
  'ADMINISTRACIÓN',
  'ALMACÉN',
  'CALIDAD',
  'COMPRAS',
  'CONTABILIDAD',
  'ESTIMACIÓN Y COSTOS',
  'EXCELENCIA',
  'GERENCIA GENERAL',
  'INFRAESTRUCTURA / RED',
  'MANTENIMIENTO',
  'MANTENIMIENTO MAYOR',
  'RRHH / RRLL',
  'SIAHO',
  'SISTEMAS Y SOPORTE IT',
  'VACUUM',
  'SIN ASIGNAR',
];

export function normalizarDepartamentoIT(depto) {
  const raw = String(depto || '').trim();
  if (!raw) return 'SIN ASIGNAR';
  const up = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim();

  if (up.includes('SIAHO') || up.includes('SIAOH')) return 'SIAHO';
  if (up === 'RRHH' || up === 'RRLL' || up.includes('RRHH') || up.includes('RRLL') || up.includes('RECURSOS HUMANOS') || up.includes('RELACIONES LABORALES')) {
    return 'RRHH / RRLL';
  }
  if (up === 'SISTEMAS' || up.includes('SOPORTE E IT') || up.includes('SOPORTE IT') || up.includes('SISTEMAS Y SOPORTE')) {
    return 'SISTEMAS Y SOPORTE IT';
  }
  if (up.includes('MECANIC') || up.includes('MTTO. MECA') || up.includes('MTTO MECA') || up.includes('MTRTO. MECA')) {
    return 'MANTENIMIENTO';
  }
  return raw.toUpperCase();
}

export const TIPOS_EQUIPO = ['PC', 'LAPTOP', 'PENDIENTE'];
export const ESTATUS_EQUIPO = ['NUEVO', 'USADO', 'DISPONIBLE', 'PENDIENTE', 'EN REVISION'];
export const ACTA_ESTADOS = ['FIRMADA', 'PENDIENTE', 'DEVUELTA', 'N/A'];
export const TIPOS_RAM = ['DDR3', 'DDR4', 'DDR5', 'N/A'];
export const TIPOS_DISCO = ['SSD', 'NVMe', 'HDD', 'N/A'];
export const ESTADOS_BATERIA = ['OPERATIVA', 'REGULAR', 'DAÑADA', 'PENDIENTE', 'N/A (ESCRITORIO)'];
export const ESTADOS_OPERATIVO = ['OPERATIVO', 'CON DETALLE', 'DAÑADO'];
export const ESTADOS_IMPRESORA = ['OPERATIVA', 'EN REVISION', 'DAÑADA'];
export const CONEXIONES_IMPRESORA = [
  'USB',
  'WI-FI',
  'ETHERNET',
  'USB / WI-FI',
  'USB / WI-FI / ETHERNET',
  'N/A',
];
export const CATEGORIAS_RED_INFRA = [
  'ROUTER',
  'SWITCH',
  'ACCESS POINT',
  'STARLINK',
  'SERVIDOR FISICO',
  'ANTENA / ENLACE',
  'FIREWALL',
];
export const CATEGORIAS_ENERGIA = [
  'UPS / RESPALDO',
  'MINI UPS',
  'REGLETA / PROTECTOR',
  'REGULADOR',
  'INVERSOR / BATERIA',
];
export const TIPOS_CAMARA = [
  'CAMARA IP',
  'CAMARA ANALOGICA',
  'PTZ',
  'DOMO',
  'BULLET',
  'BIOMETRICO / HUELLERO',
  'DVR / NVR',
  'DISCO CCTV',
];
export const CATEGORIAS_ACCESORIOS_MOVILIDAD = [
  { sigla: 'CLL', label: 'Teléfono Celular Corporativo', prefijo: 'TC-CLL-' },
  { sigla: 'PRY', label: 'Proyector / Video Beam', prefijo: 'TC-PRY-' },
  { sigla: 'TCL', label: 'Teclado', prefijo: 'TC-TCL-' },
  { sigla: 'MOU', label: 'Mouse', prefijo: 'TC-MOU-' },
  { sigla: 'CRG', label: 'Cargador / Adaptador de Corriente', prefijo: 'TC-CRG-' },
  { sigla: 'PDV', label: 'Pendrive / Memoria USB', prefijo: 'TC-PDV-' },
  { sigla: 'BDL', label: 'Batería Laptop', prefijo: 'TC-BDL-' },
  { sigla: 'CRT', label: 'Cornetas / Altavoces', prefijo: 'TC-CRT-' },
];
export const ACCESORIO_LABEL_MAP = Object.fromEntries(
  CATEGORIAS_ACCESORIOS_MOVILIDAD.map((c) => [c.sigla, c.label])
);

export const MARCAS_POR_TABLA = {
  equipos_computo: ['DELL', 'HP', 'LENOVO', 'BYTESPEED', 'GENÉRICA', 'ASUS', 'ACER', 'APPLE', 'VIT', 'N/A'],
  monitores: ['DAHUA', 'SPIDERTEC', 'LG', 'AOC', 'BENQ', 'AUCE', 'VIT', 'DELL', 'HP', 'SAMSUNG', 'N/A'],
  impresoras: ['CANON', 'RICOH', 'EPSON', 'HP', 'BROTHER', 'XEROX', 'N/A'],
  red_infraestructura: ['VANIN', 'TP-LINK', 'MERCUSYS', 'STARLINK', 'UBIQUITI', 'MIKROTIK', 'CISCO', 'D-LINK', 'DELL', 'HP', 'N/A'],
  energia_ups: ['BEGPROD', 'EXPLORER', 'DAHUA', 'LOGAN', 'WIREPLUS', 'ASTRA', 'APC', 'FORZA', 'TRIPP-LITE', 'N/A'],
  camaras_cctv: ['IMOU', 'DAHUA', 'HIKVISION', 'EZVIZ', 'ZKTECO', 'TP-LINK', 'N/A'],
  accesorios_movilidad: ['SAMSUNG', 'XIAOMI', 'MOTOROLA', 'IMEXX', 'LOGITECH', 'FANTECH', 'GENIUS', 'HAVIT', 'MICROSOFT', 'EPSON', 'KINGSTON', 'SANDISK', 'DELL', 'HP', 'LENOVO', 'N/A'],
  equipos_inactivos: ['DELL', 'HP', 'LENOVO', 'BYTESPEED', 'GENÉRICA', 'LG', 'DAHUA', 'CANON', 'RICOH', 'ATHLON X2', 'N/A'],
};

export const GRUPOS_CLASIFICACION_IT = [
  'Inventario Actual',
  'Ampliación Infraestructura',
  'Seguridad y Control',
  'Movilidad y Periféricos',
  'Accesorios y Periféricos',
  'Consumibles y Cables (Stock)',
];

export const CLASIFICACIONES_IT_BASE = [
  { grupo: 'Inventario Actual', nombre: 'Computador de Escritorio (PC)', sigla: 'PC', formato_codigo: 'TC-PC-###', ejemplo_o_control: 'TC-PC-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'equipos_computo', glosario: 'Estaciones de trabajo fijas (torre/desktop). En hostnames se usa CPU.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Computador Portátil (Laptop)', sigla: 'LAP', formato_codigo: 'TC-LAP-###', ejemplo_o_control: 'TC-LAP-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'equipos_computo', glosario: 'Equipos portátiles asignados a personal administrativo o de campo.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Monitor Externo', sigla: 'MTR', formato_codigo: 'TC-MON-###', ejemplo_o_control: 'TC-MON-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'monitores', glosario: 'Pantallas adicionales o de PC de escritorio.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Impresora / Multifuncional', sigla: 'IMP', formato_codigo: 'TC-IMP-###', ejemplo_o_control: 'TC-IMP-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'impresoras', glosario: 'Equipos de impresión láser, tinta continua o red.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Unidad de Respaldo Eléctrico (UPS)', sigla: 'UPS', formato_codigo: 'TC-UPS-###', ejemplo_o_control: 'TC-UPS-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'energia_ups', glosario: 'UPS de puestos de trabajo y respaldo eléctrico.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Nodo de Red / Router', sigla: 'RED', formato_codigo: 'TC-RED-###', ejemplo_o_control: 'TC-RED-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'red_infraestructura', glosario: 'Routers principales o nodos de distribución.', es_base: true },
  { grupo: 'Inventario Actual', nombre: 'Equipo Inactivo / Desincorporado', sigla: 'INA', formato_codigo: 'TC-INA-###', ejemplo_o_control: 'TC-INA-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'equipos_inactivos', glosario: 'Hardware fuera de servicio, en taller o para repuestos.', es_base: true },
  { grupo: 'Ampliación Infraestructura', nombre: 'Switch de Red', sigla: 'SW', formato_codigo: 'TC-SW-###', ejemplo_o_control: 'TC-SW-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'red_infraestructura', glosario: 'Switches administrables o no administrables en rack o área.', es_base: true },
  { grupo: 'Ampliación Infraestructura', nombre: 'Punto de Acceso Wi-Fi / Mesh', sigla: 'AP', formato_codigo: 'TC-AP-###', ejemplo_o_control: 'TC-AP-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'red_infraestructura', glosario: 'Access Points y nodos Mesh (ej. TP-Link Deco / Mercusys).', es_base: true },
  { grupo: 'Ampliación Infraestructura', nombre: 'Antena / Kit Satelital Starlink', sigla: 'STK', formato_codigo: 'TC-STK-###', ejemplo_o_control: 'TC-STK-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'red_infraestructura', glosario: 'Antenas satelitales y routers Starlink.', es_base: true },
  { grupo: 'Ampliación Infraestructura', nombre: 'Servidor Físico', sigla: 'SRV', formato_codigo: 'TC-SRV-###', ejemplo_o_control: 'TC-SRV-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'red_infraestructura', glosario: 'Servidores locales (Windows Server, SQL, archivos).', es_base: true },
  { grupo: 'Seguridad y Control', nombre: 'Cámara de Seguridad CCTV', sigla: 'CMR', formato_codigo: 'TC-CMR-###', ejemplo_o_control: 'TC-CMR-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'camaras_cctv', glosario: 'Cámaras IP / Wi-Fi (ej. Imou en Base y Campo Boscán).', es_base: true },
  { grupo: 'Seguridad y Control', nombre: 'Control Biométrico / Huellero', sigla: 'HLL', formato_codigo: 'TC-HLL-###', ejemplo_o_control: 'TC-HLL-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'camaras_cctv', glosario: 'Relojes marcadores de asistencia de personal.', es_base: true },
  { grupo: 'Movilidad y Periféricos', nombre: 'Teléfono Celular Corporativo', sigla: 'CLL', formato_codigo: 'TC-CLL-###', ejemplo_o_control: 'TC-CLL-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Líneas y equipos móviles asignados a operaciones.', es_base: true },
  { grupo: 'Movilidad y Periféricos', nombre: 'Proyector / Video Beam', sigla: 'PRY', formato_codigo: 'TC-PRY-###', ejemplo_o_control: 'TC-PRY-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Equipos audiovisuales de sala de reuniones.', es_base: true },
  { grupo: 'Movilidad y Periféricos', nombre: 'Regleta / Protector de Voltaje', sigla: 'PRT', formato_codigo: 'TC-PRT-###', ejemplo_o_control: 'TC-PRT-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'energia_ups', glosario: 'Protectores electrónicos sin batería de respaldo.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Teclado', sigla: 'TCL', formato_codigo: 'TC-TCL-###', ejemplo_o_control: 'TC-TCL-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Teclados USB o inalámbricos asignados a estaciones.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Mouse', sigla: 'MOU', formato_codigo: 'TC-MOU-###', ejemplo_o_control: 'TC-MOU-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Ratones ópticos USB o inalámbricos.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Cargador / Adaptador de Corriente', sigla: 'CRG', formato_codigo: 'TC-CRG-###', ejemplo_o_control: 'TC-CRG-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Cargadores de laptops, tablets o celulares corporativos.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Pendrive / Memoria USB', sigla: 'PDV', formato_codigo: 'TC-PDV-###', ejemplo_o_control: 'TC-PDV-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Unidades de almacenamiento flash USB portátiles.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Batería Laptop', sigla: 'BDL', formato_codigo: 'TC-BDL-###', ejemplo_o_control: 'TC-BDL-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Baterías de reemplazo o inventario para equipos portátiles.', es_base: true },
  { grupo: 'Accesorios y Periféricos', nombre: 'Cornetas / Altavoces', sigla: 'CRT', formato_codigo: 'TC-CRT-###', ejemplo_o_control: 'TC-CRT-001', tipo_control: 'INDIVIDUAL', tabla_destino: 'accesorios_movilidad', glosario: 'Cornetas de escritorio USB / Jack 3.5 mm.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable de Poder AC (3 puntas)', sigla: 'CBL-PWR', formato_codigo: 'TC-CBL-PWR', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable estándar de alimentación para PC, monitores e impresoras.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable de Video HDMI', sigla: 'CBL-HDMI', formato_codigo: 'TC-CBL-HDMI', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable de video digital HDMI (1.5 m / 3 m).', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable de Video VGA', sigla: 'CBL-VGA', formato_codigo: 'TC-CBL-VGA', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable analógico VGA con filtros de ferrita.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Adaptador VGA a HDMI', sigla: 'ADP-VH', formato_codigo: 'TC-ADP-VH', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Convertidor de señal analógica VGA a digital HDMI.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable DisplayPort / Mini DP', sigla: 'CBL-DP', formato_codigo: 'TC-CBL-DP', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable de video DisplayPort para monitores/equipos Dell/HP.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Adaptador HDMI a VGA', sigla: 'ADP-HV', formato_codigo: 'TC-ADP-HV', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Convertidor de señal digital HDMI a VGA.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Patch Cord de Red UTP Cat6', sigla: 'CBL-UTP', formato_codigo: 'TC-CBL-UTP', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cables de red certificados (1 m, 2 m, 3 m) para estaciones.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable USB Impresora (Tipo A-B)', sigla: 'CBL-IMP', formato_codigo: 'TC-CBL-IMP', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable de datos USB para impresoras y escáneres.', es_base: true },
  { grupo: 'Consumibles y Cables (Stock)', nombre: 'Cable Trébol / Mickey (Cargador)', sigla: 'CBL-TRB', formato_codigo: 'TC-CBL-TRB', ejemplo_o_control: 'Control por Lote / Stock', tipo_control: 'STOCK', tabla_destino: 'stock_consumibles_it', glosario: 'Cable de alimentación de 3 pines para fuentes de laptop.', es_base: true },
];
export const ESTADOS_CAMARA = ['OPERATIVA', 'SIN SEÑAL', 'EN REVISION', 'DAÑADA'];
export const RESOLUCIONES_CAMARA = ['1080p / 2MP', '2MP', '4MP', '5MP', '8MP / 4K', 'N/A'];
export const DISPOSICIONES_BAJA = ['EN TALLER', 'DESINCORPORADO', 'REPUESTOS'];

export const TIPOS_MOVIMIENTO = [
  'CENSO INICIAL',
  'CENSO INICIAL 2026',
  'ENTREGA / ASIGNACIÓN',
  'PENDIENTE ASIGNACIÓN',
  'DEVOLUCIÓN / EGRESO',
  'TRASLADO DE SEDE',
  'INGRESO A TALLER',
  'MANTENIMIENTO PREVENTIVO',
  'BAJA DEFINITIVA',
];

export const MATRIZ_MANTENIMIENTO = [
  {
    categoria: 'Computadores (PC y Laptops)',
    sede: 'CAMPO BOSCAN',
    frecuencia: 120,
    frecuenciaTexto: 'Cada 120 días (4 meses)',
    actividades:
      'Limpieza interna de polvo/hidrocarburos, cambio de pasta térmica, revisión de ventiladores y salud de batería/disco.',
    justificacion: 'Ambiente industrial con mayor exposición a polvo y temperatura.',
  },
  {
    categoria: 'Computadores (PC y Laptops)',
    sede: 'MCBO',
    frecuencia: 180,
    frecuenciaTexto: 'Cada 180 días (6 meses)',
    actividades:
      'Sopleteo interno, limpieza de contactos RAM, verificación de actualizaciones Windows/antivirus y respaldo.',
    justificacion: 'Ambiente de oficina climatizado estándar.',
  },
  {
    categoria: 'Impresoras y Multifuncionales',
    sede: 'TODAS LAS SEDES',
    frecuencia: 90,
    frecuenciaTexto: 'Cada 90 días (3 meses)',
    actividades:
      'Limpieza de rodillos de arrastre, fusor/cabezales, bandeja de tóner/tinta y calibración de red/USB.',
    justificacion: 'Alto desgaste mecánico por fricción de papel y residuos de tóner.',
  },
  {
    categoria: 'UPS y Mini UPS (Respaldo)',
    sede: 'TODAS LAS SEDES',
    frecuencia: 180,
    frecuenciaTexto: 'Cada 180 días (6 meses)',
    actividades:
      'Prueba de descarga/autonomía, medición de voltaje de salida, limpieza de bornes y revisión de carga conectada.',
    justificacion: 'Prevención de fallas ante fluctuaciones eléctricas; reemplazo de batería cada 18-24 meses.',
  },
  {
    categoria: 'Routers, Switches y Starlink',
    sede: 'TODAS LAS SEDES',
    frecuencia: 180,
    frecuenciaTexto: 'Cada 180 días (6 meses)',
    actividades:
      'Revisión de temperatura, limpieza de rejillas, verificación de conectores RJ45/antena y respaldo de configuración.',
    justificacion: 'Garantizar continuidad operativa de enlaces críticos.',
  },
  {
    categoria: 'Cámaras y CCTV (Cámaras / DVR / NVR)',
    sede: 'CAMPO BOSCAN / MCBO',
    frecuencia: 120,
    frecuenciaTexto: '120 días (Boscán) / 180 días (MCBO)',
    actividades:
      'Limpieza de lentes y carcasas, verificación de conectores/PoE, prueba de visión nocturna, estado de disco duro NVR/DVR y respaldo UPS.',
    justificacion: 'Exposición a intemperie, polvo industrial y continuidad de grabación 24/7.',
  },
  {
    categoria: 'Monitores Externos',
    sede: 'TODAS LAS SEDES',
    frecuencia: 365,
    frecuenciaTexto: 'Cada 365 días (12 meses)',
    actividades:
      'Limpieza de panel LED/LCD con producto antiestático, revisión de cables VGA/HDMI y fuente de poder.',
    justificacion: 'Bajo índice de desgaste mecánico; inspección preventiva anual.',
  },
];

export const CLAUSULA_ACTA_ENTREGA =
  'El colaborador declara recibir en perfecto estado operativo los activos tecnológicos descritos en la presente acta, comprometiéndose a utilizarlos exclusivamente para fines laborales de TOTAL CLEAN, C.A., velar por su resguardo físico y notificar de inmediato a Coordinación de Optimización de Procesos / Soporte IT ante cualquier falla, daño o traslado requerido.';

export function getHoyISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function sumarDiasISO(fechaISO, dias) {
  if (!fechaISO || !dias) return null;
  const base = new Date(`${String(fechaISO).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  base.setDate(base.getDate() + Number(dias));
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calcularSemaforoMtto(proximoMtto, ultimoMtto = null, frecuenciaDias = null) {
  if (!ultimoMtto && !proximoMtto) {
    return {
      estado: 'SIN_MTTO',
      diasRestantes: -9999,
      label: 'Sin Mtto.',
      tone: 'danger',
      proximoMtto: null,
    };
  }
  let fechaObjetivo = proximoMtto;
  if (!fechaObjetivo && ultimoMtto && frecuenciaDias) {
    fechaObjetivo = sumarDiasISO(ultimoMtto, frecuenciaDias);
  }
  if (!fechaObjetivo) {
    return {
      estado: 'SIN_MTTO',
      diasRestantes: -9999,
      label: 'Sin Mtto.',
      tone: 'danger',
      proximoMtto: null,
    };
  }
  const hoy = new Date(`${getHoyISO()}T00:00:00`);
  const target = new Date(`${String(fechaObjetivo).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) {
    return { estado: 'SIN_FECHA', diasRestantes: null, label: 'Sin fecha', tone: 'neutral' };
  }
  const diffDias = Math.round((target.getTime() - hoy.getTime()) / 86400000);
  if (diffDias < 0) {
    return {
      estado: 'VENCIDO',
      diasRestantes: diffDias,
      label: `Vencido (${Math.abs(diffDias)}d)`,
      tone: 'danger',
      proximoMtto: fechaObjetivo,
    };
  }
  if (diffDias <= 30) {
    return {
      estado: 'PROXIMO',
      diasRestantes: diffDias,
      label: `Próximo (${diffDias}d)`,
      tone: 'warning',
      proximoMtto: fechaObjetivo,
    };
  }
  return {
    estado: 'VIGENTE',
    diasRestantes: diffDias,
    label: `Vigente (${diffDias}d)`,
    tone: 'success',
    proximoMtto: fechaObjetivo,
  };
}

export function getFrecuenciaDefault(tabla, sucursal = 'MCBO') {
  if (tabla === 'equipos_computo') return sucursal === 'CAMPO BOSCAN' ? 120 : 180;
  if (tabla === 'camaras_cctv') return sucursal === 'CAMPO BOSCAN' ? 120 : 180;
  if (tabla === 'monitores') return 365;
  if (tabla === 'impresoras') return 90;
  if (tabla === 'red_infraestructura' || tabla === 'energia_ups') return 180;
  return 180;
}

export function calcularAlertaBateriaUPS(fechaCambio) {
  if (!fechaCambio) return null;
  const hoy = new Date(`${getHoyISO()}T00:00:00`);
  const base = new Date(`${String(fechaCambio).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  const meses = Math.floor((hoy.getTime() - base.getTime()) / (86400000 * 30.4375));
  if (meses >= 24) return { meses, label: `Batería ${meses}m (Reemplazar)`, tone: 'danger' };
  if (meses >= 18) return { meses, label: `Batería ${meses}m (Revisar)`, tone: 'warning' };
  return { meses, label: `Batería ${meses}m (OK)`, tone: 'success' };
}

export function formatearFecha(fecha) {
  if (!fecha) return '—';
  const s = String(fecha).slice(0, 10);
  const parts = s.split('-');
  if (parts.length !== 3) return s;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}
