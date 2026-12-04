// Catálogos, constantes y utilidades del Módulo de Gestión IT — Total Clean, C.A.

export const SUCURSALES_IT = ['MCBO', 'CAMPO BOSCAN'];

export const DEPARTAMENTOS_IT = [
  'CONTABILIDAD Y ESTIMACIÓN',
  'CALIDAD Y ESTIMACIÓN',
  'ALMACÉN',
  'RRHH / RRLL',
  'MANTENIMIENTO',
  'MANTENIMIENTO MECÁNICO',
  'COMPRAS',
  'SIAHO / EXCELENCIA',
  'SIAHO / VACUUM',
  'EXCELENCIA / VACUUM',
  'INFRAESTRUCTURA / RED',
  'ADMINISTRACIÓN',
  'GERENCIA GENERAL',
  'SIN ASIGNAR',
];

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
  'STARLINK',
  'ACCESS POINT',
  'ANTENA / ENLACE',
  'FIREWALL',
];
export const CATEGORIAS_ENERGIA = ['UPS / RESPALDO', 'MINI UPS', 'REGULADOR', 'INVERSOR / BATERIA'];
export const TIPOS_CAMARA = [
  'CAMARA IP',
  'CAMARA ANALOGICA',
  'PTZ',
  'DOMO',
  'BULLET',
  'DVR / NVR',
  'DISCO CCTV',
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
  let fechaObjetivo = proximoMtto;
  if (!fechaObjetivo && ultimoMtto && frecuenciaDias) {
    fechaObjetivo = sumarDiasISO(ultimoMtto, frecuenciaDias);
  }
  if (!fechaObjetivo) {
    return { estado: 'SIN_FECHA', diasRestantes: null, label: 'Sin fecha', tone: 'neutral' };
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
