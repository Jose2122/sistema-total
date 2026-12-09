import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  QrCode,
  Search,
  RefreshCw,
  ArrowLeft,
  Laptop,
  Monitor,
  Printer,
  Wifi,
  Zap,
  Camera,
  Smartphone,
  ArchiveX,
  User,
  Building2,
  MapPin,
  Calendar,
  Wrench,
  Cpu,
  HardDrive,
  ShieldCheck,
  History,
  X,
  ScanLine,
} from 'lucide-react';
import { fetchAllITData, registrarMantenimiento } from '../services/itService';
import { calcularSemaforoMtto, formatearFecha, ACCESORIO_LABEL_MAP } from '../constants/itConstants';

const CAT_FILTERS = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'equipos_computo', label: 'Cómputo' },
  { id: 'monitores', label: 'Monitores' },
  { id: 'impresoras', label: 'Impresoras' },
  { id: 'red_infraestructura', label: 'Red' },
  { id: 'energia_ups', label: 'UPS' },
  { id: 'camaras_cctv', label: 'CCTV' },
  { id: 'accesorios_movilidad', label: 'Accesorios' },
];

function extraerCodigoDeQR(rawText) {
  const texto = String(rawText || '').trim();
  if (!texto) return '';
  try {
    if (texto.startsWith('http://') || texto.startsWith('https://')) {
      const url = new URL(texto);
      const activoParam = url.searchParams.get('activo');
      if (activoParam) return activoParam.trim().toUpperCase();
      const matchPath = url.pathname.match(/\/qr\/([^/?#]+)/i);
      if (matchPath?.[1]) return decodeURIComponent(matchPath[1]).trim().toUpperCase();
    }
  } catch {
    // No es URL válida, continuar como código directo
  }
  const matchCode = texto.match(/TC-[A-Z0-9-]+/i);
  return matchCode ? matchCode[0].toUpperCase() : texto.toUpperCase();
}

function getCatIcon(tabla) {
  switch (tabla) {
    case 'equipos_computo':
      return Laptop;
    case 'monitores':
      return Monitor;
    case 'impresoras':
      return Printer;
    case 'red_infraestructura':
      return Wifi;
    case 'energia_ups':
      return Zap;
    case 'camaras_cctv':
      return Camera;
    case 'accesorios_movilidad':
      return Smartphone;
    default:
      return ArchiveX;
  }
}

function getToneColors(tone) {
  if (tone === 'success') return { bg: 'rgba(16, 185, 129, 0.16)', color: '#34d399', border: 'rgba(16, 185, 129, 0.35)' };
  if (tone === 'warning') return { bg: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24', border: 'rgba(245, 158, 11, 0.35)' };
  if (tone === 'danger') return { bg: 'rgba(244, 63, 94, 0.16)', color: '#fb7185', border: 'rgba(244, 63, 94, 0.35)' };
  return { bg: 'rgba(56, 189, 248, 0.14)', color: '#38bdf8', border: 'rgba(56, 189, 248, 0.3)' };
}

export default function MobileActivosIT({ currentUser, activoInicial = '', onActivoConsumido }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [sedeFiltro, setSedeFiltro] = useState('TODAS');
  const [catFiltro, setCatFiltro] = useState('TODOS');
  const [activoSeleccionado, setActivoSeleccionado] = useState(null);
  const [registrandoMtto, setRegistrandoMtto] = useState(false);

  // Escáner de cámara nativo (BarcodeDetector)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const ejecutadoPor = useMemo(() => {
    if (!currentUser) return 'SOPORTE IT';
    const full = `${currentUser.nombre || ''} ${currentUser.apellido || ''}`.trim();
    return full ? full.toUpperCase() : currentUser.correo || 'SOPORTE IT';
  }, [currentUser]);

  const cargarDatos = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetchAllITData();
      setData(res);
    } catch (err) {
      toast.error(`Error cargando activos IT: ${err.message || 'Error desconocido'}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos(false);
  }, [cargarDatos]);

  // Mapa de última fecha de asignación desde bitácora (igual que en las etiquetas QR)
  const ultimaFechaPorCodigo = useMemo(() => {
    const map = {};
    const bit = data?.bitacora || [];
    bit.forEach((m) => {
      const cod = String(m.id_activo || '').trim().toUpperCase();
      if (!cod) return;
      const tipo = String(m.tipo_movimiento || '').toUpperCase();
      const esAsig =
        tipo.includes('ENTREGA') ||
        tipo.includes('ASIGNAC') ||
        tipo.includes('CENSO') ||
        tipo.includes('TRASLADO');
      if (!map[cod] && esAsig) map[cod] = m.fecha;
    });
    bit.forEach((m) => {
      const cod = String(m.id_activo || '').trim().toUpperCase();
      if (cod && !map[cod]) map[cod] = m.fecha;
    });
    return map;
  }, [data]);

  // Catálogo unificado de todos los activos con QR
  const todosActivos = useMemo(() => {
    if (!data) return [];
    const list = [];
    const getFechaAsig = (cod, f1, f2) => ultimaFechaPorCodigo[String(cod || '').toUpperCase()] || f1 || f2 || null;

    (data.equipos || []).forEach((e) => {
      list.push({
        key: `eq-${e.id}`,
        tabla: 'equipos_computo',
        categoriaLabel: e.tipo || 'PC',
        codigo: e.id_activo,
        sucursal: e.sucursal,
        departamento: e.departamento || 'SIN ASIGNAR',
        responsable: e.responsable || 'SIN ASIGNAR',
        estatus: e.estatus || 'USADO',
        marca: e.marca || 'N/A',
        modelo: e.modelo || '',
        serial: e.serial_equipo || 'N/A',
        subtitulo: `${e.tipo || 'PC'} • ${e.marca || ''} ${e.modelo || ''}`.trim(),
        fechaAsignacion: getFechaAsig(e.id_activo, e.fecha_registro, e.created_at),
        semaforo: calcularSemaforoMtto(e.proximo_mtto, e.ultimo_mtto, e.frecuencia_dias),
        ultimo_mtto: e.ultimo_mtto,
        proximo_mtto: e.proximo_mtto,
        frecuencia_dias: e.frecuencia_dias,
        raw: e,
      });
    });

    (data.monitores || []).forEach((m) => {
      list.push({
        key: `mon-${m.id}`,
        tabla: 'monitores',
        categoriaLabel: 'Monitor',
        codigo: m.id_monitor,
        sucursal: m.sucursal,
        departamento: m.departamento || 'SIN ASIGNAR',
        responsable: m.responsable || 'SIN ASIGNAR',
        estatus: m.estado || 'OPERATIVO',
        marca: m.marca || 'N/A',
        modelo: m.tamano_pulgadas || '',
        serial: m.serial_monitor || 'N/A',
        subtitulo: `Monitor ${m.marca || ''} ${m.tamano_pulgadas || ''}`.trim(),
        fechaAsignacion: getFechaAsig(m.id_monitor, m.ultimo_mtto, m.created_at),
        semaforo: calcularSemaforoMtto(m.proximo_mtto, m.ultimo_mtto, m.frecuencia_dias),
        ultimo_mtto: m.ultimo_mtto,
        proximo_mtto: m.proximo_mtto,
        frecuencia_dias: m.frecuencia_dias,
        raw: m,
      });
    });

    (data.impresoras || []).forEach((i) => {
      list.push({
        key: `imp-${i.id}`,
        tabla: 'impresoras',
        categoriaLabel: 'Impresora',
        codigo: i.id_impresora,
        sucursal: i.sucursal,
        departamento: i.departamento || 'SIN ASIGNAR',
        responsable: i.responsable_usuario || 'SIN ASIGNAR',
        estatus: i.estado || 'OPERATIVA',
        marca: i.marca || 'N/A',
        modelo: i.modelo || '',
        serial: i.serial_impresora || 'N/A',
        subtitulo: `Impresora ${i.marca || ''} ${i.modelo || ''}`.trim(),
        fechaAsignacion: getFechaAsig(i.id_impresora, i.ultimo_mtto, i.created_at),
        semaforo: calcularSemaforoMtto(i.proximo_mtto, i.ultimo_mtto, i.frecuencia_dias),
        ultimo_mtto: i.ultimo_mtto,
        proximo_mtto: i.proximo_mtto,
        frecuencia_dias: i.frecuencia_dias,
        raw: i,
      });
    });

    (data.redInfra || []).forEach((r) => {
      list.push({
        key: `red-${r.id}`,
        tabla: 'red_infraestructura',
        categoriaLabel: r.categoria || 'Red',
        codigo: r.id_activo,
        sucursal: r.sucursal,
        departamento: r.departamento || 'INFRAESTRUCTURA / RED',
        responsable: r.ubicacion_nodo || 'NODO PRINCIPAL',
        estatus: r.estado || 'OPERATIVO',
        marca: r.marca || 'N/A',
        modelo: r.modelo || '',
        serial: r.serial || 'N/A',
        subtitulo: `${r.categoria || 'Red'} ${r.marca || ''} ${r.modelo || ''}`.trim(),
        fechaAsignacion: getFechaAsig(r.id_activo, r.fecha_registro, r.created_at),
        semaforo: calcularSemaforoMtto(r.proximo_mtto, r.ultimo_mtto, r.frecuencia_dias),
        ultimo_mtto: r.ultimo_mtto,
        proximo_mtto: r.proximo_mtto,
        frecuencia_dias: r.frecuencia_dias,
        raw: r,
      });
    });

    (data.energiaUps || []).forEach((u) => {
      list.push({
        key: `ups-${u.id}`,
        tabla: 'energia_ups',
        categoriaLabel: u.categoria || 'UPS',
        codigo: u.id_activo,
        sucursal: u.sucursal,
        departamento: u.departamento || 'SIN ASIGNAR',
        responsable: u.responsable_equipo || 'SIN ASIGNAR',
        estatus: u.estado || 'OPERATIVO',
        marca: u.marca || 'N/A',
        modelo: u.modelo || '',
        serial: u.serial || 'N/A',
        subtitulo: `${u.categoria || 'UPS'} ${u.marca || ''} ${u.capacidad_va || ''}`.trim(),
        fechaAsignacion: getFechaAsig(u.id_activo, u.fecha_registro, u.created_at),
        semaforo: calcularSemaforoMtto(u.proximo_mtto, u.ultimo_mtto, u.frecuencia_dias),
        ultimo_mtto: u.ultimo_mtto,
        proximo_mtto: u.proximo_mtto,
        frecuencia_dias: u.frecuencia_dias,
        raw: u,
      });
    });

    (data.camaras || []).forEach((c) => {
      list.push({
        key: `cam-${c.id}`,
        tabla: 'camaras_cctv',
        categoriaLabel: c.tipo || 'CCTV',
        codigo: c.id_camara,
        sucursal: c.sucursal,
        departamento: 'SEGURIDAD / CCTV',
        responsable: c.zona_ubicacion || 'CCTV',
        estatus: c.estado || 'OPERATIVA',
        marca: c.marca || 'N/A',
        modelo: c.modelo || '',
        serial: c.serial || 'N/A',
        subtitulo: `${c.tipo || 'CCTV'} ${c.marca || ''} ${c.resolucion || ''}`.trim(),
        fechaAsignacion: getFechaAsig(c.id_camara, c.fecha_registro, c.created_at),
        semaforo: calcularSemaforoMtto(c.proximo_mtto, c.ultimo_mtto, c.frecuencia_dias),
        ultimo_mtto: c.ultimo_mtto,
        proximo_mtto: c.proximo_mtto,
        frecuencia_dias: c.frecuencia_dias,
        raw: c,
      });
    });

    (data.accesorios || []).forEach((a) => {
      const catNombre = ACCESORIO_LABEL_MAP[a.categoria] || a.categoria || 'Accesorio';
      list.push({
        key: `acc-${a.id}`,
        tabla: 'accesorios_movilidad',
        categoriaLabel: catNombre,
        codigo: a.id_activo,
        sucursal: a.sucursal,
        departamento: a.departamento || 'SIN ASIGNAR',
        responsable: a.responsable || 'SIN ASIGNAR',
        estatus: a.estado || 'OPERATIVO',
        marca: a.marca || 'N/A',
        modelo: a.modelo || '',
        serial: a.serial || 'N/A',
        subtitulo: `${catNombre} • ${a.marca || ''} ${a.modelo || ''}`.trim(),
        fechaAsignacion: getFechaAsig(a.id_activo, a.fecha_registro, a.created_at),
        semaforo: null,
        raw: a,
      });
    });

    (data.inactivos || []).forEach((b) => {
      list.push({
        key: `ina-${b.id}`,
        tabla: 'equipos_inactivos',
        categoriaLabel: 'Inactivo / Baja',
        codigo: b.id_baja,
        sucursal: b.sucursal,
        departamento: b.departamento_origen || 'SIN ASIGNAR',
        responsable: b.ultimo_responsable || 'SIN ASIGNAR',
        estatus: b.disposicion_final || 'EN TALLER',
        marca: b.marca || 'N/A',
        modelo: b.modelo || '',
        serial: b.serial || 'N/A',
        subtitulo: `${b.tipo || 'Equipo'} ${b.marca || ''} ${b.modelo || ''}`.trim(),
        fechaAsignacion: b.fecha_baja || b.created_at,
        semaforo: null,
        raw: b,
      });
    });

    return list;
  }, [data, ultimaFechaPorCodigo]);

  // Abrir automáticamente el equipo si viene por QR (?activo=TC-LAP-001)
  useEffect(() => {
    if (!activoInicial || loading || todosActivos.length === 0) return;
    const target = extraerCodigoDeQR(activoInicial);
    const found = todosActivos.find((a) => String(a.codigo || '').trim().toUpperCase() === target);
    if (found) {
      setActivoSeleccionado(found);
      if (onActivoConsumido) onActivoConsumido();
    } else {
      setBusqueda(target);
      toast.error(`No se encontró el activo ${target} en el inventario.`);
      if (onActivoConsumido) onActivoConsumido();
    }
  }, [activoInicial, loading, todosActivos, onActivoConsumido]);

  // Mantener actualizado el activo seleccionado cuando se recargan datos (ej. tras registrar mantenimiento)
  useEffect(() => {
    if (!activoSeleccionado || todosActivos.length === 0) return;
    const updated = todosActivos.find((a) => a.key === activoSeleccionado.key);
    if (updated && updated !== activoSeleccionado) {
      setActivoSeleccionado(updated);
    }
  }, [todosActivos, activoSeleccionado]);

  const detenerScanner = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScannerOpen(false);
    setScannerError('');
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const abrirScanner = async () => {
    setScannerError('');
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Tu navegador no permite acceso a la cámara. Busca el código manualmente.');
      return;
    }
    if (typeof window.BarcodeDetector === 'undefined') {
      toast('Escanea el QR directo con la cámara de tu teléfono o escribe el código arriba (ej. TC-LAP-001).', {
        icon: '📷',
        duration: 5000,
      });
      return;
    }

    setScannerOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });

      const scanLoop = async () => {
        if (!videoRef.current || !streamRef.current) return;
        try {
          const barcodes = await detector.detect(videoRef.current);
          if (barcodes?.length > 0 && barcodes[0].rawValue) {
            const codigo = extraerCodigoDeQR(barcodes[0].rawValue);
            detenerScanner();
            const found = todosActivos.find((a) => String(a.codigo || '').trim().toUpperCase() === codigo);
            if (found) {
              setActivoSeleccionado(found);
              toast.success(`Activo encontrado: ${found.codigo}`);
            } else {
              setBusqueda(codigo);
              toast.error(`Código escaneado (${codigo}) no encontrado en inventario.`);
            }
            return;
          }
        } catch {
          // ignorar frame no decodificable
        }
        rafRef.current = requestAnimationFrame(scanLoop);
      };
      rafRef.current = requestAnimationFrame(scanLoop);
    } catch {
      setScannerError('No se pudo activar la cámara. Verifica los permisos de cámara de tu navegador.');
    }
  };

  const handleRegistrarMtto = async () => {
    if (!activoSeleccionado || !activoSeleccionado.semaforo) return;
    setRegistrandoMtto(true);
    try {
      await registrarMantenimiento(activoSeleccionado.tabla, activoSeleccionado.raw, 'Registrado desde SITC Móvil (QR)', ejecutadoPor);
      toast.success(`Mantenimiento registrado para ${activoSeleccionado.codigo}`);
      await cargarDatos(true);
    } catch (err) {
      toast.error(`Error registrando mantenimiento: ${err.message}`);
    } finally {
      setRegistrandoMtto(false);
    }
  };

  const activosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return todosActivos.filter((a) => {
      if (sedeFiltro !== 'TODAS' && a.sucursal !== sedeFiltro) return false;
      if (catFiltro !== 'TODOS' && a.tabla !== catFiltro) return false;
      if (q) {
        const blob = `${a.codigo} ${a.responsable} ${a.departamento} ${a.marca} ${a.modelo} ${a.serial} ${a.subtitulo} ${a.raw?.hostname || ''}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [todosActivos, busqueda, sedeFiltro, catFiltro]);

  // Periféricos vinculados y bitácora del activo seleccionado
  const detalleExtra = useMemo(() => {
    if (!activoSeleccionado || !data) return { monitores: [], impresoras: [], ups: [], bitacora: [] };
    const esEquipo = activoSeleccionado.tabla === 'equipos_computo';
    const eqId = activoSeleccionado.raw?.id;
    const codUpper = String(activoSeleccionado.codigo || '').toUpperCase();
    return {
      monitores: esEquipo ? (data.monitores || []).filter((m) => m.equipo_asociado_id === eqId) : [],
      impresoras: esEquipo ? (data.impresoras || []).filter((i) => i.equipo_asociado_id === eqId) : [],
      ups: esEquipo ? (data.energiaUps || []).filter((u) => u.equipo_asociado_id === eqId) : [],
      bitacora: (data.bitacora || [])
        .filter((b) => String(b.id_activo || '').trim().toUpperCase() === codUpper)
        .slice(0, 6),
    };
  }, [activoSeleccionado, data]);

  if (loading) {
    return (
      <div style={{ padding: '48px 16px', textAlign: 'center', color: '#94a3b8' }}>
        <QrCode size={34} style={{ color: '#38bdf8', marginBottom: 10 }} />
        <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>Cargando inventario de Equipos IT...</div>
      </div>
    );
  }

  // VISTA DETALLE DE ACTIVO ESCANEADO POR QR
  if (activoSeleccionado) {
    const Icon = getCatIcon(activoSeleccionado.tabla);
    const raw = activoSeleccionado.raw || {};
    const sem = activoSeleccionado.semaforo;
    const semColors = sem ? getToneColors(sem.tone) : null;

    const specs = [];
    if (activoSeleccionado.tabla === 'equipos_computo') {
      specs.push(
        { label: 'Tipo', value: raw.tipo },
        { label: 'Hostname', value: raw.hostname, mono: true },
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Serial', value: raw.serial_equipo, mono: true },
        { label: 'Procesador', value: raw.procesador },
        { label: 'RAM', value: `${raw.ram_gb || 0} GB ${raw.tipo_ram || ''}`.trim() },
        { label: 'Almacenamiento', value: `${raw.disco_gb || 0} GB ${raw.tipo_disco || ''}`.trim() },
        { label: 'Sistema Operativo', value: raw.sistema_operativo },
        { label: 'MAC Ethernet', value: raw.mac_ethernet, mono: true },
        { label: 'MAC Wi-Fi', value: raw.mac_wifi, mono: true },
        { label: 'Batería', value: raw.estado_bateria },
        { label: 'Teclado', value: raw.teclado },
        { label: 'Mouse', value: raw.mouse },
        { label: 'Acta Entrega', value: raw.acta_entrega }
      );
    } else if (activoSeleccionado.tabla === 'monitores') {
      specs.push(
        { label: 'Marca', value: raw.marca },
        { label: 'Tamaño', value: raw.tamano_pulgadas },
        { label: 'Serial', value: raw.serial_monitor, mono: true },
        { label: 'Descripción', value: raw.descripcion_completa }
      );
    } else if (activoSeleccionado.tabla === 'impresoras') {
      specs.push(
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Serial', value: raw.serial_impresora, mono: true },
        { label: 'Conexión', value: raw.conexion },
        { label: 'Descripción', value: raw.descripcion_completa }
      );
    } else if (activoSeleccionado.tabla === 'red_infraestructura') {
      specs.push(
        { label: 'Categoría', value: raw.categoria },
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Serial', value: raw.serial, mono: true },
        { label: 'IP Gestión', value: raw.ip_gestion, mono: true },
        { label: 'Puertos / Cap.', value: raw.capacidad_puertos },
        { label: 'SSID / Red', value: raw.ssid_red },
        { label: 'Mini UPS', value: raw.respaldo_mini_ups }
      );
    } else if (activoSeleccionado.tabla === 'energia_ups') {
      specs.push(
        { label: 'Categoría', value: raw.categoria },
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Capacidad', value: raw.capacidad_va },
        { label: 'Nro. Tomas', value: raw.nro_tomas },
        { label: 'Serial', value: raw.serial, mono: true },
        { label: 'Cambio Batería', value: raw.fecha_cambio_bateria ? formatearFecha(raw.fecha_cambio_bateria) : 'Sin registro' }
      );
    } else if (activoSeleccionado.tabla === 'camaras_cctv') {
      specs.push(
        { label: 'Tipo', value: raw.tipo },
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Serial', value: raw.serial, mono: true },
        { label: 'IP / Canal', value: raw.ip_o_canal, mono: true },
        { label: 'Resolución', value: raw.resolucion },
        { label: 'DVR / NVR', value: raw.dvr_nvr_asociado },
        { label: 'Visión Nocturna', value: raw.vision_nocturna ? 'Sí' : 'No' }
      );
    } else {
      specs.push(
        { label: 'Marca / Modelo', value: `${raw.marca || ''} ${raw.modelo || ''}`.trim() },
        { label: 'Serial', value: raw.serial, mono: true },
        { label: 'Detalle', value: raw.detalle_adicional || raw.motivo_falla || raw.especificaciones_rescatables }
      );
    }

    return (
      <div style={{ padding: '14px 14px 28px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Header de regreso */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <button
            type="button"
            className="m-btn"
            style={{
              width: 'auto',
              padding: '8px 14px',
              minHeight: 38,
              background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(255,255,255,0.1)',
              color: '#f8fafc',
              fontSize: '0.8rem',
            }}
            onClick={() => setActivoSeleccionado(null)}
          >
            <ArrowLeft size={16} />
            <span>Volver al listado</span>
          </button>

          <button
            type="button"
            className="m-btn"
            style={{
              width: 'auto',
              padding: '8px 12px',
              minHeight: 38,
              background: 'rgba(56, 189, 248, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: '#38bdf8',
              fontSize: '0.78rem',
            }}
            onClick={abrirScanner}
          >
            <ScanLine size={15} />
            <span>Escanear otro QR</span>
          </button>
        </div>

        {/* Tarjeta Principal QR */}
        <div
          className="m-card"
          style={{
            background: 'linear-gradient(145deg, rgba(18, 28, 50, 0.98) 0%, rgba(15, 23, 42, 0.98) 100%)',
            borderColor: 'rgba(56, 189, 248, 0.35)',
            padding: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  background: 'rgba(2, 132, 199, 0.2)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={22} />
              </div>
              <div>
                <div style={{ fontFamily: 'monospace', fontSize: '1.18rem', fontWeight: 900, color: '#38bdf8', letterSpacing: '0.02em' }}>
                  {activoSeleccionado.codigo}
                </div>
                <div style={{ fontSize: '0.82rem', color: '#e2e8f0', fontWeight: 600, marginTop: 2 }}>
                  {activoSeleccionado.subtitulo}
                </div>
              </div>
            </div>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                padding: '4px 9px',
                borderRadius: 999,
                background: activoSeleccionado.sucursal === 'MCBO' ? 'rgba(37, 99, 235, 0.22)' : 'rgba(20, 184, 166, 0.22)',
                color: activoSeleccionado.sucursal === 'MCBO' ? '#60a5fa' : '#2dd4bf',
                border: '1px solid rgba(255,255,255,0.1)',
                whiteSpace: 'nowrap',
              }}
            >
              {activoSeleccionado.sucursal}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 10,
              marginTop: 14,
              paddingTop: 12,
              borderTop: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div>
              <div style={{ fontSize: '0.67rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <User size={11} /> Custodio / Responsable
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#ffffff', marginTop: 2 }}>
                {activoSeleccionado.responsable}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.67rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Building2 size={11} /> Departamento
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#e2e8f0', marginTop: 2 }}>
                {activoSeleccionado.departamento}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.67rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <Calendar size={11} /> Última Asignación
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#38bdf8', marginTop: 2 }}>
                {formatearFecha(activoSeleccionado.fechaAsignacion)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.67rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4 }}>
                <ShieldCheck size={11} /> Estatus
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f8fafc', marginTop: 2 }}>
                {activoSeleccionado.estatus}
              </div>
            </div>
          </div>
        </div>

        {/* Mantenimiento Preventivo */}
        {sem && (
          <div className="m-card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.84rem', color: '#f8fafc' }}>
                <Wrench size={15} color="#38bdf8" />
                <span>Mantenimiento Preventivo</span>
              </div>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: semColors.bg,
                  color: semColors.color,
                  border: `1px solid ${semColors.border}`,
                }}
              >
                {sem.label}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: '0.78rem', marginBottom: 12 }}>
              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '8px 10px', borderRadius: 10 }}>
                <div style={{ color: '#94a3b8', fontSize: '0.67rem' }}>Último Mtto.</div>
                <div style={{ fontWeight: 700, color: '#f8fafc', marginTop: 2 }}>
                  {activoSeleccionado.ultimo_mtto ? formatearFecha(activoSeleccionado.ultimo_mtto) : 'Sin registro'}
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.03)', padding: '8px 10px', borderRadius: 10 }}>
                <div style={{ color: '#94a3b8', fontSize: '0.67rem' }}>Próximo Mtto.</div>
                <div style={{ fontWeight: 700, color: '#f8fafc', marginTop: 2 }}>
                  {activoSeleccionado.proximo_mtto ? formatearFecha(activoSeleccionado.proximo_mtto) : 'Pendiente'}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="m-btn m-btn-approve"
              style={{ minHeight: 40, fontSize: '0.8rem' }}
              disabled={registrandoMtto}
              onClick={handleRegistrarMtto}
            >
              <Wrench size={15} />
              <span>{registrandoMtto ? 'Registrando...' : 'Registrar Mantenimiento Hoy'}</span>
            </button>
          </div>
        )}

        {/* Especificaciones Técnicas */}
        <div className="m-card" style={{ padding: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.84rem', color: '#f8fafc', marginBottom: 10 }}>
            <Cpu size={15} color="#38bdf8" />
            <span>Especificaciones del Equipo</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {specs
              .filter((s) => s.value && s.value !== 'N/A')
              .map((s) => (
                <div
                  key={s.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '6px 0',
                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                    fontSize: '0.78rem',
                  }}
                >
                  <span style={{ color: '#94a3b8', flexShrink: 0 }}>{s.label}</span>
                  <span
                    style={{
                      color: '#f8fafc',
                      fontWeight: 600,
                      textAlign: 'right',
                      fontFamily: s.mono ? 'monospace' : 'inherit',
                      wordBreak: 'break-word',
                    }}
                  >
                    {s.value}
                  </span>
                </div>
              ))}
          </div>
        </div>

        {/* Periféricos Asociados (si es PC o Laptop) */}
        {(detalleExtra.monitores.length > 0 || detalleExtra.impresoras.length > 0 || detalleExtra.ups.length > 0) && (
          <div className="m-card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.84rem', color: '#f8fafc', marginBottom: 10 }}>
              <HardDrive size={15} color="#38bdf8" />
              <span>Periféricos Asociados</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.78rem' }}>
              {detalleExtra.monitores.map((m) => (
                <div key={m.id} style={{ background: 'rgba(255,255,255,0.03)', padding: '8px 10px', borderRadius: 10 }}>
                  <strong style={{ color: '#38bdf8', fontFamily: 'monospace' }}>{m.id_monitor}</strong> — Monitor {m.marca} {m.tamano_pulgadas}
                </div>
              ))}
              {detalleExtra.ups.map((u) => (
                <div key={u.id} style={{ background: 'rgba(255,255,255,0.03)', padding: '8px 10px', borderRadius: 10 }}>
                  <strong style={{ color: '#fbbf24', fontFamily: 'monospace' }}>{u.id_activo}</strong> — {u.marca} {u.modelo} ({u.capacidad_va})
                </div>
              ))}
              {detalleExtra.impresoras.map((i) => (
                <div key={i.id} style={{ background: 'rgba(255,255,255,0.03)', padding: '8px 10px', borderRadius: 10 }}>
                  <strong style={{ color: '#34d399', fontFamily: 'monospace' }}>{i.id_impresora}</strong> — {i.marca} {i.modelo}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Historial reciente en Bitácora */}
        {detalleExtra.bitacora.length > 0 && (
          <div className="m-card" style={{ padding: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.84rem', color: '#f8fafc', marginBottom: 10 }}>
              <History size={15} color="#38bdf8" />
              <span>Historial de Movimientos (Bitácora)</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {detalleExtra.bitacora.map((b) => (
                <div
                  key={b.id || b.id_movimiento}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    borderLeft: '3px solid #38bdf8',
                    padding: '8px 10px',
                    borderRadius: '0 8px 8px 0',
                    fontSize: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ color: '#f8fafc' }}>{b.tipo_movimiento}</strong>
                    <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>{formatearFecha(b.fecha)}</span>
                  </div>
                  <div style={{ color: '#cbd5e1', marginTop: 3 }}>
                    {b.usuario_anterior} → <strong>{b.usuario_nuevo}</strong>
                  </div>
                  {b.motivo_detalle && (
                    <div style={{ color: '#94a3b8', fontSize: '0.7rem', marginTop: 2 }}>{b.motivo_detalle}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // VISTA PRINCIPAL: ESCANEAR QR + LISTADO BUSCABLE
  return (
    <div style={{ padding: '14px 14px 28px', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Encabezado de Sección + Botón Escanear QR */}
      <div
        className="m-card"
        style={{
          background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.18) 0%, rgba(15, 23, 42, 0.9) 100%)',
          borderColor: 'rgba(56, 189, 248, 0.3)',
          padding: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 900, fontSize: '0.98rem', color: '#ffffff' }}>
              <QrCode size={18} color="#38bdf8" />
              <span>Equipos Electrónicos / QR</span>
            </div>
            <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: 2 }}>
              {todosActivos.length} activos registrados • Escanea o busca por código
            </div>
          </div>
          <button
            type="button"
            className="m-btn-icon"
            onClick={() => cargarDatos(true)}
            disabled={refreshing}
            title="Actualizar inventario"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>

        <button
          type="button"
          className="m-btn m-btn-approve"
          style={{ marginTop: 12, minHeight: 42, fontSize: '0.84rem' }}
          onClick={abrirScanner}
        >
          <ScanLine size={17} />
          <span>Escanear Código QR</span>
        </button>
      </div>

      {/* Buscador */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          background: '#121c32',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 14,
          padding: '0 12px',
          minHeight: 44,
        }}
      >
        <Search size={16} color="#94a3b8" />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar TC-LAP-001, responsable, serial..."
          style={{
            flex: 1,
            background: 'transparent',
            border: 'none',
            outline: 'none',
            color: '#f8fafc',
            fontSize: '0.84rem',
          }}
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            style={{ background: 'none', border: 'none', color: '#94a3b8', padding: 4, cursor: 'pointer' }}
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Filtro rápido de Sede */}
      <div style={{ display: 'flex', gap: 6 }}>
        {['TODAS', 'MCBO', 'CAMPO BOSCAN'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSedeFiltro(s)}
            style={{
              flex: 1,
              padding: '7px 8px',
              borderRadius: 10,
              fontSize: '0.74rem',
              fontWeight: 700,
              border: sedeFiltro === s ? '1px solid #38bdf8' : '1px solid rgba(255,255,255,0.08)',
              background: sedeFiltro === s ? 'rgba(56, 189, 248, 0.18)' : '#121c32',
              color: sedeFiltro === s ? '#38bdf8' : '#94a3b8',
              cursor: 'pointer',
            }}
          >
            {s === 'TODAS' ? 'Todas' : s === 'MCBO' ? 'MCBO' : 'Campo Boscán'}
          </button>
        ))}
      </div>

      {/* Filtro de Categoría (scroll horizontal) */}
      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
        {CAT_FILTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFiltro(c.id)}
            style={{
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: '0.73rem',
              fontWeight: 700,
              whiteSpace: 'nowrap',
              border: catFiltro === c.id ? '1px solid #0284c7' : '1px solid rgba(255,255,255,0.08)',
              background: catFiltro === c.id ? '#0284c7' : '#121c32',
              color: catFiltro === c.id ? '#ffffff' : '#94a3b8',
              cursor: 'pointer',
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Lista de Activos */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activosFiltrados.length === 0 ? (
          <div className="m-card" style={{ textAlign: 'center', padding: 28, color: '#94a3b8', fontSize: '0.82rem' }}>
            No se encontraron activos con ese filtro.
          </div>
        ) : (
          activosFiltrados.slice(0, 60).map((item) => {
            const Icon = getCatIcon(item.tabla);
            const semColors = item.semaforo ? getToneColors(item.semaforo.tone) : null;
            return (
              <div
                key={item.key}
                className="m-card"
                onClick={() => setActivoSeleccionado(item)}
                style={{ cursor: 'pointer', padding: 13, gap: 6 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <Icon size={16} color="#38bdf8" style={{ flexShrink: 0 }} />
                    <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '0.92rem', color: '#38bdf8' }}>
                      {item.codigo}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {item.semaforo && (
                      <span
                        style={{
                          fontSize: '0.64rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: semColors.bg,
                          color: semColors.color,
                        }}
                      >
                        {item.semaforo.label}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '0.64rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.07)',
                        color: '#cbd5e1',
                      }}
                    >
                      {item.sucursal}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f8fafc' }}>{item.subtitulo}</div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.73rem', color: '#94a3b8' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <User size={12} /> {item.responsable}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> {item.departamento}
                  </span>
                </div>
              </div>
            );
          })
        )}
        {activosFiltrados.length > 60 && (
          <div style={{ textAlign: 'center', fontSize: '0.74rem', color: '#94a3b8', padding: 6 }}>
            Mostrando 60 de {activosFiltrados.length} activos. Usa el buscador para filtrar.
          </div>
        )}
      </div>

      {/* Modal Escáner QR con Cámara */}
      {scannerOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(5, 8, 16, 0.94)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <div style={{ width: '100%', maxWidth: 360, display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={{ fontWeight: 800, color: '#ffffff', fontSize: '0.96rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={18} color="#38bdf8" /> Apunta al código QR del equipo
            </span>
            <button type="button" className="m-btn-icon" onClick={detenerScanner}>
              <X size={18} />
            </button>
          </div>

          {scannerError ? (
            <div className="m-card" style={{ width: '100%', maxWidth: 360, textAlign: 'center', color: '#fb7185', padding: 20 }}>
              {scannerError}
            </div>
          ) : (
            <div
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 340,
                aspectRatio: '1 / 1',
                borderRadius: 20,
                overflow: 'hidden',
                border: '2px solid #38bdf8',
                background: '#000',
              }}
            >
              <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              <div
                style={{
                  position: 'absolute',
                  inset: '18%',
                  border: '2px solid rgba(56, 189, 248, 0.85)',
                  borderRadius: 14,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.35)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          )}

          <button
            type="button"
            className="m-btn m-btn-reject"
            style={{ width: '100%', maxWidth: 340, marginTop: 16 }}
            onClick={detenerScanner}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
