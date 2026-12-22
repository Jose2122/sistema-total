/**
 * itBitacoraFormatter.js
 * Corrector ortográfico, normalizador de estilo técnico en español y
 * detector automático de persona → departamento / sede / equipo para Bitácora Diaria IT.
 */

const normalizeSearch = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// Diccionario de correcciones frecuentes en reportes técnicos y escritura en español (Venezuela / IT)
const DICCIONARIO_CORRECCIONES = {
  // Hardware y periféricos
  labtop: 'laptop',
  laptod: 'laptop',
  laptos: 'laptops',
  portatil: 'portátil',
  portatiles: 'portátiles',
  inpresora: 'impresora',
  impresor: 'impresora',
  inpresoras: 'impresoras',
  imprecion: 'impresión',
  impresion: 'impresión',
  escaner: 'escáner',
  scaner: 'escáner',
  bateria: 'batería',
  baterias: 'baterías',
  teclao: 'teclado',
  teclad: 'teclado',
  maus: 'mouse',
  mause: 'mouse',
  raton: 'ratón',
  pantaya: 'pantalla',
  monitro: 'monitor',
  targeta: 'tarjeta',
  procesado: 'procesador',
  proceador: 'procesador',
  disoc: 'disco',
  memoria: 'memoria',
  cargado: 'cargador',
  camara: 'cámara',
  camaras: 'cámaras',
  telefono: 'teléfono',
  telefonos: 'teléfonos',
  inalambrico: 'inalámbrico',
  inalambrica: 'inalámbrica',
  ianlambrico: 'inalámbrico',
  electrico: 'eléctrico',
  electrica: 'eléctrica',
  electronico: 'electrónico',
  electronica: 'electrónica',
  tecnologico: 'tecnológico',
  tecnologica: 'tecnológica',
  biometrico: 'biométrico',
  audifono: 'audífono',
  audifonos: 'audífonos',
  microfono: 'micrófono',

  // Redes y conectividad
  conecxion: 'conexión',
  conecion: 'conexión',
  conexion: 'conexión',
  desconecxion: 'desconexión',
  desconexion: 'desconexión',
  interned: 'internet',
  interne: 'internet',
  internt: 'internet',
  wifi: 'Wi-Fi',
  'wi-fi': 'Wi-Fi',
  eternet: 'Ethernet',
  ruter: 'router',
  moden: 'módem',
  modem: 'módem',
  senial: 'señal',
  senal: 'señal',
  contrasena: 'contraseña',
  contraseña: 'contraseña',
  clabe: 'clave',
  acseso: 'acceso',
  aceso: 'acceso',
  sesion: 'sesión',
  cesion: 'sesión',

  // Software y sistemas
  guindous: 'Windows',
  windos: 'Windows',
  windous: 'Windows',
  exel: 'Excel',
  excell: 'Excel',
  guord: 'Word',
  ofis: 'Office',
  ofice: 'Office',
  gugul: 'Google',
  crome: 'Chrome',
  wasap: 'WhatsApp',
  whatsap: 'WhatsApp',
  whastapp: 'WhatsApp',
  guasa: 'WhatsApp',
  coreo: 'correo',
  corro: 'correo',
  correo: 'correo',
  pagina: 'página',
  paginas: 'páginas',
  modulo: 'módulo',
  modulos: 'módulos',
  codigo: 'código',
  codigos: 'códigos',
  numero: 'número',
  numeros: 'números',
  archivo: 'archivo',
  archibo: 'archivo',
  archibos: 'archivos',
  carpeta: 'carpeta',
  aplicasion: 'aplicación',
  aplicacion: 'aplicación',
  programa: 'programa',
  sistems: 'sistemas',
  antibiruz: 'antivirus',
  antibirus: 'antivirus',
  actulizacion: 'actualización',
  actualisacion: 'actualización',
  actualizacion: 'actualización',
  instalacion: 'instalación',
  intalacion: 'instalación',
  instalasión: 'instalación',
  configuracion: 'configuración',
  configurasion: 'configuración',
  verificacion: 'verificación',
  reparacion: 'reparación',
  reparasion: 'reparación',
  revision: 'revisión',
  rebision: 'revisión',
  atencion: 'atención',
  atension: 'atención',
  solucion: 'solución',
  solusion: 'solución',
  optimizacion: 'optimización',
  optimisacion: 'optimización',
  informacion: 'información',
  informasion: 'información',
  asignacion: 'asignación',
  asignasion: 'asignación',
  migracion: 'migración',
  creacion: 'creación',
  eliminacion: 'eliminación',
  activacion: 'activación',
  sincronizacion: 'sincronización',
  comunicacion: 'comunicación',
  ubicacion: 'ubicación',
  estacion: 'estación',
  operacion: 'operación',
  administracion: 'administración',
  estimacion: 'estimación',
  calibracion: 'calibración',
  inspeccion: 'inspección',
  evaluacion: 'evaluación',
  proteccion: 'protección',
  alimentacion: 'alimentación',

  // Verbos comunes en pasado (bitácora)
  reviso: 'revisó',
  rebiso: 'revisó',
  instalo: 'instaló',
  intalo: 'instaló',
  configuro: 'configuró',
  cambio: 'cambió',
  canbio: 'cambió',
  actualizo: 'actualizó',
  actualiso: 'actualizó',
  actulizo: 'actualizó',
  formateo: 'formateó',
  limpio: 'limpió',
  linpio: 'limpió',
  reparo: 'reparó',
  verifico: 'verificó',
  soluciono: 'solucionó',
  respaldo: 'respaldó',
  conecto: 'conectó',
  desconecto: 'desconectó',
  reinicio: 'reinició',
  restauro: 'restauró',
  entrego: 'entregó',
  asigno: 'asignó',
  retiro: 'retiró',
  traslado: 'trasladó',
  atendio: 'atendió',
  realizo: 'realizó',
  realiso: 'realizó',
  efectuo: 'efectuó',
  chequeo: 'chequeó',
  checo: 'chequeó',
  agrego: 'agregó',
  elimino: 'eliminó',
  corrigio: 'corrigió',
  corrijio: 'corrigió',
  habilito: 'habilitó',
  deshabilito: 'deshabilitó',
  activo: 'activó',
  desactivo: 'desactivó',
  creo: 'creó',
  genero: 'generó',
  imprimio: 'imprimió',
  escaneo: 'escaneó',
  etiqueto: 'etiquetó',
  coloco: 'colocó',
  remplazo: 'reemplazó',
  reemplazo: 'reemplazó',
  sustituyo: 'sustituyó',
  probo: 'probó',
  comprobo: 'comprobó',
  reporto: 'reportó',
  diagnostico: 'diagnosticó',
  detecto: 'detectó',
  resolvio: 'resolvió',
  resolbio: 'resolvió',
  quedo: 'quedó',
  funcionando: 'funcionando',
  funsionando: 'funcionando',
  funsiona: 'funciona',
  funciona: 'funciona',

  // Errores ortográficos frecuentes en español
  hiso: 'hizo',
  iso: 'hizo',
  aser: 'hacer',
  haser: 'hacer',
  haci: 'así',
  asi: 'así',
  avia: 'había',
  habia: 'había',
  tubo: 'tuvo',
  estaba: 'estaba',
  estava: 'estaba',
  tambien: 'también',
  tanbien: 'también',
  tamien: 'también',
  despues: 'después',
  depues: 'después',
  ademas: 'además',
  atras: 'atrás',
  mas: 'más',
  rapido: 'rápido',
  tecnico: 'técnico',
  tecnica: 'técnica',
  mantenimineto: 'mantenimiento',
  manteniento: 'mantenimiento',
  mantemiento: 'mantenimiento',
  mtto: 'mantenimiento',
  limpiesa: 'limpieza',
  linpieza: 'limpieza',
  falla: 'falla',
  faya: 'falla',
  fayas: 'fallas',
  dañao: 'dañado',
  danado: 'dañado',
  danada: 'dañada',
  danio: 'daño',
  area: 'área',
  areas: 'áreas',
  almacen: 'almacén',
  boscan: 'Boscán',
  maracaibo: 'Maracaibo',
  mcbo: 'Maracaibo',
  dia: 'día',
  dias: 'días',
  proximo: 'próximo',
  ultimo: 'último',
  ultima: 'última',
  unico: 'único',
  unica: 'única',
  basico: 'básico',
  basica: 'básica',
  automatico: 'automático',
  automatica: 'automática',
  especifico: 'específico',
  especifica: 'específica',
  fisico: 'físico',
  fisica: 'física',
  logico: 'lógico',
  optimo: 'óptimo',
  optima: 'óptima',
  valido: 'válido',
  valida: 'válida',
  exito: 'éxito',
  exitosamente: 'exitosamente',
  exelente: 'excelente',
  nesecita: 'necesita',
  nesesita: 'necesita',
  nececidad: 'necesidad',
  nesesario: 'necesario',
  problema: 'problema',
  probelma: 'problema',
  poblema: 'problema',
  usuario: 'usuario',
  usario: 'usuario',
  usurio: 'usuario',
  eqipo: 'equipo',
  equpo: 'equipo',
  ecipo: 'equipo',
  computador: 'computador',
  conputador: 'computador',
  conputadora: 'computadora',
  oficina: 'oficina',
  ofisina: 'oficina',
  gerensia: 'gerencia',
  departameto: 'departamento',
  dpto: 'departamento',
  depto: 'departamento',
  solicito: 'solicitó',
  solisito: 'solicitó',
  pendinte: 'pendiente',
  pendeinte: 'pendiente',
  traves: 'través',
  trabez: 'través',
};

// Siglas y nombres propios que deben conservar su formato exacto
const SIGLAS_EXACTAS = {
  sitc: 'SITC',
  saint: 'Saint',
  pcp: 'PCP',
  pdf: 'PDF',
  ups: 'UPS',
  ssd: 'SSD',
  hdd: 'HDD',
  nvme: 'NVMe',
  ram: 'RAM',
  cpu: 'CPU',
  pc: 'PC',
  hdmi: 'HDMI',
  vga: 'VGA',
  usb: 'USB',
  utp: 'UTP',
  lan: 'LAN',
  wan: 'WAN',
  vpn: 'VPN',
  ip: 'IP',
  dns: 'DNS',
  qr: 'QR',
  cctv: 'CCTV',
  rrhh: 'RRHH',
  rrll: 'RRLL',
  siaho: 'SIAHO',
  it: 'IT',
  ti: 'TI',
  dell: 'Dell',
  hp: 'HP',
  lenovo: 'Lenovo',
  acer: 'Acer',
  asus: 'ASUS',
  canon: 'Canon',
  ricoh: 'Ricoh',
  epson: 'Epson',
  imou: 'Imou',
  starlink: 'Starlink',
  dahua: 'Dahua',
  'tp-link': 'TP-Link',
  tplink: 'TP-Link',
  mercusys: 'Mercusys',
  anydesk: 'AnyDesk',
  teamviewer: 'TeamViewer',
  outlook: 'Outlook',
  autocad: 'AutoCAD',
  canva: 'Canva',
  excel: 'Excel',
  word: 'Word',
  windows: 'Windows',
  office: 'Office',
  chrome: 'Chrome',
  google: 'Google',
  whatsapp: 'WhatsApp',
};

// Frases comunes con errores compuestos
const REGLAS_FRASES = [
  [/\bse le iso\b/gi, 'se le hizo'],
  [/\bse le hiso\b/gi, 'se le hizo'],
  [/\bse iso\b/gi, 'se hizo'],
  [/\bse hiso\b/gi, 'se hizo'],
  [/\ba ser\b/gi, 'a hacer'],
  [/\biva a\b/gi, 'iba a'],
  [/\bcampo boscan\b/gi, 'Campo Boscán'],
  [/\btotal clean\b/gi, 'Total Clean'],
  [/\bcorreo electronico\b/gi, 'correo electrónico'],
  [/\bpunto de red\b/gi, 'punto de red'],
  [/\bse cambio\b/gi, 'se cambió'],
  [/\bse reviso\b/gi, 'se revisó'],
  [/\bse instalo\b/gi, 'se instaló'],
  [/\bse configuro\b/gi, 'se configuró'],
  [/\bse actualizo\b/gi, 'se actualizó'],
  [/\bse verifico\b/gi, 'se verificó'],
  [/\bse realizo\b/gi, 'se realizó'],
  [/\bse soluciono\b/gi, 'se solucionó'],
  [/\bse entrego\b/gi, 'se entregó'],
  [/\bse asigno\b/gi, 'se asignó'],
  [/\bse respaldo\b/gi, 'se respaldó'],
  [/\bse formateo\b/gi, 'se formateó'],
  [/\bse limpio\b/gi, 'se limpió'],
  [/\bse reparo\b/gi, 'se reparó'],
  [/\bse conecto\b/gi, 'se conectó'],
  [/\bse reinicio\b/gi, 'se reinició'],
  [/\bse restauro\b/gi, 'se restauró'],
  [/\bse habilito\b/gi, 'se habilitó'],
  [/\bse creo\b/gi, 'se creó'],
  [/\bse elimino\b/gi, 'se eliminó'],
  [/\bse reemplazo\b/gi, 'se reemplazó'],
  [/\bse sustituyo\b/gi, 'se sustituyó'],
  [/\bse corrigio\b/gi, 'se corrigió'],
  [/\bse reporto\b/gi, 'se reportó'],
  [/\bse detecto\b/gi, 'se detectó'],
  [/\bse probo\b/gi, 'se probó'],
  [/\bse comprobo\b/gi, 'se comprobó'],
  [/\bse resolvio\b/gi, 'se resolvió'],
  [/\bse retiro\b/gi, 'se retiró'],
  [/\bse traslado\b/gi, 'se trasladó'],
  [/\bse atendio\b/gi, 'se atendió'],
  [/\bquedo operativo\b/gi, 'quedó operativo'],
  [/\bquedo operativa\b/gi, 'quedó operativa'],
  [/\bquedo funcionando\b/gi, 'quedó funcionando'],
  [/\bquedo listo\b/gi, 'quedó listo'],
  [/\bquedo lista\b/gi, 'quedó lista'],
  [/\bmas tarde\b/gi, 'más tarde'],
  [/\bpor q\b/gi, 'porque'],
  [/\bpq\b/gi, 'porque'],
  [/\bxq\b/gi, 'porque'],
  [/\bq\b/gi, 'que'],
  [/\bqe\b/gi, 'que'],
  [/\btbn\b/gi, 'también'],
  [/\btmb\b/gi, 'también'],
  [/\bxb\b/gi, 'por'],
];

/**
 * Corrige ortografía, tildes, siglas técnicas, espacios y puntuación de una bitácora diaria.
 * Retorna { textoCorregido, correcciones, cambios }.
 */
export function corregirYFormatearBitacora(textoOriginal) {
  const raw = String(textoOriginal || '').trim();
  if (!raw) return { textoCorregido: '', correcciones: 0, cambios: [] };

  let correcciones = 0;
  const cambios = [];

  // Procesar línea por línea para respetar listas de actividades
  const lineasRaw = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const lineasLimpias = lineasRaw.map((lineaOriginal) => {
    // Quitar viñetas/guiones iniciales desordenados
    let linea = lineaOriginal.replace(/^[-*•·]+\s*/, '').replace(/\s+/g, ' ').trim();

    // 1. Reglas de frases compuestas
    for (const [regex, reemplazo] of REGLAS_FRASES) {
      linea = linea.replace(regex, (match) => {
        if (match.toLowerCase() !== reemplazo.toLowerCase() || match !== reemplazo) {
          correcciones += 1;
          cambios.push(`${match} → ${reemplazo}`);
        }
        return reemplazo;
      });
    }

    // 2. Corrección palabra por palabra (conservando signos y códigos TC-XXX-###)
    linea = linea.replace(/([A-Za-zÁÉÍÓÚáéíóúÑñ0-9-]+)/g, (token) => {
      // Preservar códigos de activo TC-PC-001, TC-LAP-005, etc.
      if (/^tc-[a-z0-9-]+$/i.test(token)) {
        const up = token.toUpperCase();
        if (up !== token) correcciones += 1;
        return up;
      }

      const lower = token.toLowerCase();

      if (SIGLAS_EXACTAS[lower]) {
        const exact = SIGLAS_EXACTAS[lower];
        if (exact !== token) {
          correcciones += 1;
          cambios.push(`${token} → ${exact}`);
        }
        return exact;
      }

      if (DICCIONARIO_CORRECCIONES[lower]) {
        let fixed = DICCIONARIO_CORRECCIONES[lower];
        // Conservar mayúscula inicial si el token original comenzaba en mayúscula (y no es todo mayúsculas por accidente)
        if (token[0] === token[0].toUpperCase() && token !== token.toUpperCase()) {
          fixed = fixed.charAt(0).toUpperCase() + fixed.slice(1);
        }
        if (fixed !== token) {
          correcciones += 1;
          cambios.push(`${token} → ${fixed}`);
        }
        return fixed;
      }

      return token;
    });

    // 3. Limpiar puntuación: sin espacios antes de coma/punto, un espacio después
    linea = linea
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/([,.;:])([^\s\d])/g, '$1 $2')
      .replace(/\s{2,}/g, ' ')
      .trim();

    // 4. Si todo estaba en MAYÚSCULAS sostenidas (gritando), convertir a formato oración respetando siglas
    const letras = linea.replace(/[^A-Za-zÁÉÍÓÚáéíóúÑñ]/g, '');
    if (letras.length >= 12 && letras === letras.toUpperCase()) {
      linea = linea.toLowerCase().replace(/([A-Za-zÁÉÍÓÚáéíóúÑñ0-9-]+)/g, (tok) => {
        if (/^tc-[a-z0-9-]+$/i.test(tok)) return tok.toUpperCase();
        return SIGLAS_EXACTAS[tok.toLowerCase()] || tok;
      });
      correcciones += 1;
    }

    // 5. Capitalizar primera letra y letras después de punto seguido
    if (linea.length > 0) {
      const prevFirst = linea.charAt(0);
      const upperFirst = prevFirst.toUpperCase();
      if (prevFirst !== upperFirst) {
        linea = upperFirst + linea.slice(1);
        correcciones += 1;
      }
    }
    linea = linea.replace(/([.!?]\s+)([a-záéíóúñ])/g, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);

    // 6. Asegurar punto final
    if (linea.length > 0 && !/[.!?]$/.test(linea)) {
      linea = `${linea}.`;
    }

    return linea;
  });

  const textoCorregido =
    lineasLimpias.length > 1
      ? lineasLimpias.map((l) => `• ${l}`).join('\n')
      : lineasLimpias[0] || '';

  return {
    textoCorregido,
    correcciones,
    cambios: Array.from(new Set(cambios)).slice(0, 12),
  };
}

/**
 * Construye un directorio unificado de personas a partir de perfiles + inventario IT
 * con su departamento, gerencia, sede (MCBO / CAMPO BOSCAN) y equipos asignados.
 */
export function construirDirectorioUnificado(directorio = { personas: [] }, dataIT = {}) {
  const map = new Map();

  const upsertPersona = (nombreRaw, info = {}) => {
    const cleanName = String(nombreRaw || '').trim();
    if (!cleanName) return;
    const upper = cleanName.toUpperCase();
    if (['SIN ASIGNAR', 'PENDIENTE', 'NINGUNO', 'N/A', 'ADMINISTRADOR', 'DISPONIBLE'].includes(upper)) return;

    const key = normalizeSearch(cleanName);
    if (!key) return;

    const existing = map.get(key) || {
      key,
      nombre: upper,
      rol: '',
      departamento: '',
      gerencia: '',
      sucursal: '',
      equipos: [],
    };

    if (info.rol && !existing.rol) existing.rol = String(info.rol).trim();
    if (info.departamento && (!existing.departamento || existing.departamento === 'SIN ASIGNAR')) {
      existing.departamento = String(info.departamento).trim().toUpperCase();
    }
    if (info.gerencia && (!existing.gerencia || existing.gerencia === 'SIN ASIGNAR')) {
      existing.gerencia = String(info.gerencia).trim().toUpperCase();
    }
    if (info.sucursal && !existing.sucursal) {
      existing.sucursal = String(info.sucursal).trim().toUpperCase();
    }
    if (info.equipo) {
      const yaExiste = existing.equipos.some((eq) => eq.id_activo === info.equipo.id_activo);
      if (!yaExiste) existing.equipos.push(info.equipo);
    }

    map.set(key, existing);
  };

  // 1. Perfiles de usuarios SITC
  (directorio?.personas || []).forEach((p) => {
    const deptoUp = String(p.departamento || p.gerencia || '').toUpperCase();
    const sedeInferida =
      deptoUp.includes('BOSCAN') || deptoUp.includes('MTTO. MAYOR') || deptoUp.includes('MTTO. MECA') || deptoUp.includes('VACUUM')
        ? 'CAMPO BOSCAN'
        : '';
    upsertPersona(p.nombre, {
      rol: p.rol || '',
      departamento: p.departamento || p.gerencia || '',
      gerencia: p.gerencia || p.departamento || '',
      sucursal: p.sucursal || sedeInferida,
    });
  });

  // 2. Equipos de cómputo (fuente más precisa de sede real + equipos asignados)
  (dataIT?.equipos || []).forEach((e) => {
    upsertPersona(e.responsable, {
      departamento: e.departamento,
      gerencia: e.departamento,
      sucursal: e.sucursal,
      equipo: {
        id_activo: e.id_activo,
        tipo: e.tipo || 'PC',
        marca: e.marca || '',
        modelo: e.modelo || '',
        serial: e.serial_equipo || '',
        sucursal: e.sucursal || 'MCBO',
        departamento: e.departamento || '',
        estatus: e.estatus || 'USADO',
      },
    });
  });

  // 3. Monitores, impresoras, accesorios
  (dataIT?.monitores || []).forEach((m) => {
    upsertPersona(m.responsable, {
      departamento: m.departamento,
      sucursal: m.sucursal,
    });
  });

  (dataIT?.impresoras || []).forEach((i) => {
    upsertPersona(i.responsable_usuario, {
      departamento: i.departamento,
      sucursal: i.sucursal,
    });
  });

  (dataIT?.accesorios || []).forEach((a) => {
    upsertPersona(a.responsable, {
      departamento: a.departamento,
      sucursal: a.sucursal,
      equipo: {
        id_activo: a.id_activo,
        tipo: a.categoria || 'ACCESORIO',
        marca: a.marca || '',
        modelo: a.modelo || '',
        serial: a.serial || '',
        sucursal: a.sucursal || 'MCBO',
        departamento: a.departamento || '',
        estatus: a.estado || 'OPERATIVO',
      },
    });
  });

  return Array.from(map.values())
    .map((p) => ({
      ...p,
      departamento: p.departamento || p.gerencia || 'SIN ASIGNAR',
      gerencia: p.gerencia || p.departamento || 'SIN ASIGNAR',
      sucursal: p.sucursal || 'MCBO',
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/**
 * Detecta automáticamente una persona del directorio a partir de un nombre escrito o
 * incluso mencionándola dentro del texto de la actividad.
 */
export function detectarPersonaEnTexto(nombreInput, textoActividad, personasUnificadas = []) {
  if (!personasUnificadas.length) return null;

  const qNombre = normalizeSearch(nombreInput);
  if (qNombre.length >= 3) {
    const exact = personasUnificadas.find((p) => p.key === qNombre);
    if (exact) return exact;
    const partial = personasUnificadas.find((p) => p.key.includes(qNombre) || qNombre.includes(p.key));
    if (partial) return partial;
    const tokens = qNombre.split(' ').filter((t) => t.length >= 3);
    if (tokens.length > 0) {
      const byTokens = personasUnificadas.find((p) => tokens.every((t) => p.key.includes(t)));
      if (byTokens) return byTokens;
    }
  }

  // Si no se especificó persona, intentar detectarla mencionada en el texto de la actividad
  const qTexto = normalizeSearch(textoActividad);
  if (qTexto.length >= 4) {
    // 1. Coincidencia por nombre completo
    const fullMatch = personasUnificadas.find((p) => p.key.length >= 5 && qTexto.includes(p.key));
    if (fullMatch) return fullMatch;

    // 2. Coincidencia por apellido único (>= 5 caracteres)
    for (const p of personasUnificadas) {
      const parts = p.key.split(' ').filter((w) => w.length >= 5);
      if (parts.length >= 2) {
        const apellido = parts[parts.length - 1];
        const regex = new RegExp(`\\b${apellido}\\b`, 'i');
        if (regex.test(qTexto)) return p;
      }
    }
  }

  return null;
}
