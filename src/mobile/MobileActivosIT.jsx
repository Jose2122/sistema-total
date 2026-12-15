import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import jsQR from 'jsqr';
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
  Flashlight,
  ArrowLeftRight,
  AlertTriangle,
  Plus,
  ScanBarcode,
} from 'lucide-react';
import {
  fetchAllITData,
  registrarMantenimiento,
  reasignarEquipo,
  updateActivo,
  createActivo,
  registrarBitacora,
} from '../services/itService';
import {
  calcularSemaforoMtto,
  formatearFecha,
  ACCESORIO_LABEL_MAP,
  DEPARTAMENTOS_IT,
  SUCURSALES_IT,
  MARCAS_POR_TABLA,
  CATEGORIAS_RED_INFRA,
  CATEGORIAS_ENERGIA,
  TIPOS_CAMARA,
  CATEGORIAS_ACCESORIOS_MOVILIDAD,
  CONEXIONES_IMPRESORA,
} from '../constants/itConstants';
import ITSerialScannerModal from '../components/IT/ITSerialScannerModal';

const CAT_FILTERS = [
  { id: 'TODOS', label: 'Todos' },
  { id: 'equipos_computo', label: 'Cómputo' },
  { id: 'monitores', label: 'Monitores' },
  { id: 'impresoras', label: 'Impresoras' },
  { id: 'red_infraestructura', label: 'Red' },
  { id: 'energia_ups', label: 'UPS' },
  { id: 'camaras_cctv', label: 'CCTV' },
  { id: 'accesorios_movilidad', label: 'Accesorios' },
  { id: 'equipos_inactivos', label: 'Inactivos' },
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
  if (tone === 'success') return { bg: 'rgba(16, 185, 129, 0.18)', color: '#34d399', border: 'rgba(16, 185, 129, 0.4)' };
  if (tone === 'warning') return { bg: 'rgba(245, 158, 11, 0.18)', color: '#fbbf24', border: 'rgba(245, 158, 11, 0.4)' };
  if (tone === 'danger') return { bg: 'rgba(244, 63, 94, 0.18)', color: '#fb7185', border: 'rgba(244, 63, 94, 0.4)' };
  return { bg: 'rgba(56, 189, 248, 0.16)', color: '#38bdf8', border: 'rgba(56, 189, 248, 0.35)' };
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

  // Escáner de cámara con jsQR + BarcodeDetector + Linterna (Torch)
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('Iniciando cámara...');
  const [scannerError, setScannerError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const todosActivosRef = useRef([]);

  // Acciones rápidas: Reasignar custodio y Reportar novedad/falla
  const [modalAccion, setModalAccion] = useState(null); // null | 'reasignar' | 'novedad'
  const [guardandoAccion, setGuardandoAccion] = useState(false);
  const [reasigForm, setReasigForm] = useState({
    sucursal: 'MCBO',
    departamento: 'SIN ASIGNAR',
    responsable: '',
    motivo: '',
  });
  const [novedadForm, setNovedadForm] = useState({
    tipo: 'OBSERVACIÓN / NOVEDAD',
    detalle: '',
    marcarEnRevision: false,
  });

  // Registro rápido de Nuevo Activo desde móvil + Escáner de Serial
  const [modalNuevoOpen, setModalNuevoOpen] = useState(false);
  const [serialScannerOpen, setSerialScannerOpen] = useState(false);
  const [guardandoNuevo, setGuardandoNuevo] = useState(false);
  const [nuevoForm, setNuevoForm] = useState({
    tabla: 'equipos_computo',
    sucursal: 'MCBO',
    departamento: 'SIN ASIGNAR',
    responsable: '',
    tipo: 'LAPTOP',
    marca: 'DELL',
    modelo: '',
    serial: '',
    hostname: '',
    estatus: 'NUEVO',
    procesador: '',
    ram_gb: '8',
    tipo_ram: 'DDR4',
    disco_gb: '256',
    tipo_disco: 'SSD',
    sistema_operativo: 'Windows 11 Pro x64',
    extra1: '',
    extra2: '',
  });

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

  useEffect(() => {
    todosActivosRef.current = todosActivos;
  }, [todosActivos]);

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

  // Mantener actualizado el activo seleccionado tras recargar
  useEffect(() => {
    if (!activoSeleccionado || todosActivos.length === 0) return;
    const updated = todosActivos.find((a) => a.key === activoSeleccionado.key);
    if (updated && updated !== activoSeleccionado) {
      setActivoSeleccionado(updated);
    }
  }, [todosActivos, activoSeleccionado]);

  const cerrarScanner = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
    setScannerOpen(false);
    setScannerError('');
  }, []);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchOn(next);
    } catch {
      toast.error('No se pudo activar la linterna en este dispositivo.', { id: 'sitc-torch-err' });
    }
  };

  // Ciclo de vida real de cámara + decodificación jsQR + BarcodeDetector
  useEffect(() => {
    if (!scannerOpen) return undefined;

    let cancelled = false;
    let detected = false;
    let timerId = null;

    const iniciarCamara = async () => {
      setScannerError('');
      setScannerStatus('Activando cámara...');

      if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setScannerError('Tu navegador no permite acceso a la cámara. Busca el código manualmente en el buscador.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const videoTrack = stream.getVideoTracks?.()[0];
        const caps = videoTrack?.getCapabilities?.();
        setTorchSupported(Boolean(caps?.torch));
        setTorchOn(false);

        const videoEl = videoRef.current;
        if (!videoEl) return;

        videoEl.srcObject = stream;
        videoEl.setAttribute('playsinline', 'true');
        await videoEl.play();
        setScannerStatus('Apunta al código QR del equipo...');

        const nativeDetector =
          typeof window.BarcodeDetector !== 'undefined'
            ? new window.BarcodeDetector({ formats: ['qr_code'] })
            : null;

        const procesarResultado = (rawValue) => {
          if (detected) return true;
          const codigo = extraerCodigoDeQR(rawValue);
          if (!codigo) return false;
          detected = true;
          if (timerId) {
            clearInterval(timerId);
            timerId = null;
          }
          if (navigator.vibrate) navigator.vibrate(80);
          cerrarScanner();
          const found = todosActivosRef.current.find(
            (a) => String(a.codigo || '').trim().toUpperCase() === codigo
          );
          if (found) {
            setActivoSeleccionado(found);
            toast.success(`Equipo detectado: ${found.codigo}`, { id: 'sitc-qr-scan', duration: 2200 });
          } else {
            setActivoSeleccionado(null);
            setBusqueda(codigo);
            toast.error(`QR leído (${codigo}), sin coincidencia.`, { id: 'sitc-qr-scan', duration: 2600 });
          }
          return true;
        };

        timerId = setInterval(async () => {
          if (cancelled || detected || !videoRef.current || videoRef.current.readyState < 2) return;
          const v = videoRef.current;
          if (!v.videoWidth || !v.videoHeight) return;

          // 1. Decodificador universal jsQR (funciona en Android, Xiaomi, iOS, PWA)
          try {
            const canvas = canvasRef.current;
            if (canvas) {
              const scale = Math.min(1, 640 / v.videoWidth);
              const w = Math.floor(v.videoWidth * scale);
              const h = Math.floor(v.videoHeight * scale);
              if (canvas.width !== w) canvas.width = w;
              if (canvas.height !== h) canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              ctx.drawImage(v, 0, 0, w, h);
              const imgData = ctx.getImageData(0, 0, w, h);
              const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
              if (qr?.data && procesarResultado(qr.data)) return;
            }
          } catch {
            // continuar al detector nativo si falla canvas
          }

          // 2. Respaldo nativo BarcodeDetector
          if (nativeDetector) {
            try {
              const barcodes = await nativeDetector.detect(v);
              if (barcodes?.length > 0 && barcodes[0].rawValue) {
                procesarResultado(barcodes[0].rawValue);
              }
            } catch {
              // ignorar frame
            }
          }
        }, 180);
      } catch {
        if (!cancelled) {
          setScannerError('No se pudo activar la cámara. Verifica los permisos de cámara del navegador o app.');
        }
      }
    };

    iniciarCamara();

    return () => {
      cancelled = true;
      if (timerId) clearInterval(timerId);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [scannerOpen, cerrarScanner]);

  const abrirModalReasignar = () => {
    if (!activoSeleccionado) return;
    setReasigForm({
      sucursal: activoSeleccionado.sucursal || 'MCBO',
      departamento: activoSeleccionado.departamento || 'SIN ASIGNAR',
      responsable: activoSeleccionado.responsable === 'SIN ASIGNAR' ? '' : activoSeleccionado.responsable || '',
      motivo: '',
    });
    setModalAccion('reasignar');
  };

  const abrirModalNovedad = () => {
    setNovedadForm({ tipo: 'OBSERVACIÓN / NOVEDAD', detalle: '', marcarEnRevision: false });
    setModalAccion('novedad');
  };

  const handleConfirmarReasignar = async (e) => {
    e.preventDefault();
    if (!activoSeleccionado) return;
    const nuevoResp = reasigForm.responsable.trim().toUpperCase() || 'SIN ASIGNAR';
    setGuardandoAccion(true);
    try {
      if (activoSeleccionado.tabla === 'equipos_computo') {
        await reasignarEquipo(
          activoSeleccionado.raw,
          {
            responsable: nuevoResp,
            departamento: reasigForm.departamento,
            sucursal: reasigForm.sucursal,
            estatus: nuevoResp === 'SIN ASIGNAR' ? 'DISPONIBLE' : activoSeleccionado.raw.estatus || 'USADO',
            acta_entrega: 'PENDIENTE',
            tipo_movimiento: nuevoResp === 'SIN ASIGNAR' ? 'DEVOLUCIÓN / EGRESO' : 'ENTREGA / ASIGNACIÓN',
            motivo_detalle: reasigForm.motivo.trim() || 'Reasignación rápida desde SITC Móvil (QR)',
            sincronizarPerifericos: true,
          },
          ejecutadoPor
        );
      } else {
        const payload = {
          sucursal: reasigForm.sucursal,
          departamento: reasigForm.departamento,
        };
        if (activoSeleccionado.tabla === 'impresoras') payload.responsable_usuario = nuevoResp;
        else if (activoSeleccionado.tabla === 'energia_ups') payload.responsable_equipo = nuevoResp;
        else if (activoSeleccionado.tabla === 'red_infraestructura') payload.ubicacion_nodo = nuevoResp;
        else if (activoSeleccionado.tabla === 'camaras_cctv') payload.zona_ubicacion = nuevoResp;
        else payload.responsable = nuevoResp;

        await updateActivo(
          activoSeleccionado.tabla,
          activoSeleccionado.raw.id,
          payload,
          activoSeleccionado.raw,
          ejecutadoPor
        );
      }
      toast.success(`Activo ${activoSeleccionado.codigo} reasignado a ${nuevoResp}`, { id: 'sitc-qr-action' });
      setModalAccion(null);
      await cargarDatos(true);
    } catch (err) {
      toast.error(`Error al reasignar: ${err.message}`, { id: 'sitc-qr-action' });
    } finally {
      setGuardandoAccion(false);
    }
  };

  const handleConfirmarNovedad = async (e) => {
    e.preventDefault();
    if (!activoSeleccionado || !novedadForm.detalle.trim()) {
      toast.error('Describe brevemente la novedad o falla.', { id: 'sitc-qr-action' });
      return;
    }
    setGuardandoAccion(true);
    try {
      const tipoMov = novedadForm.tipo === 'INGRESO A TALLER' ? 'INGRESO A TALLER' : 'MANTENIMIENTO PREVENTIVO';
      await registrarBitacora({
        id_activo: activoSeleccionado.codigo,
        sucursal: activoSeleccionado.sucursal || 'MCBO',
        tipo_movimiento: tipoMov,
        usuario_anterior: activoSeleccionado.responsable || 'SIN ASIGNAR',
        usuario_nuevo: activoSeleccionado.responsable || 'SIN ASIGNAR',
        departamento: activoSeleccionado.departamento || 'SIN ASIGNAR',
        motivo_detalle: `[${novedadForm.tipo} — Móvil] ${novedadForm.detalle.trim()}`,
        ejecutado_por: ejecutadoPor,
      });

      if (novedadForm.marcarEnRevision) {
        const patch =
          activoSeleccionado.tabla === 'equipos_computo'
            ? { estatus: 'EN REVISION' }
            : activoSeleccionado.tabla === 'impresoras' || activoSeleccionado.tabla === 'camaras_cctv'
              ? { estado: 'EN REVISION' }
              : { estado: 'CON DETALLE' };
        await updateActivo(activoSeleccionado.tabla, activoSeleccionado.raw.id, patch, null, ejecutadoPor);
      }

      toast.success(`Novedad registrada en bitácora para ${activoSeleccionado.codigo}`, { id: 'sitc-qr-action' });
      setModalAccion(null);
      await cargarDatos(true);
    } catch (err) {
      toast.error(`Error al reportar novedad: ${err.message}`, { id: 'sitc-qr-action' });
    } finally {
      setGuardandoAccion(false);
    }
  };

  const abrirModalNuevo = () => {
    setNuevoForm({
      tabla: 'equipos_computo',
      sucursal: sedeFiltro === 'TODAS' ? 'MCBO' : sedeFiltro,
      departamento: 'SIN ASIGNAR',
      responsable: '',
      tipo: 'LAPTOP',
      marca: '',
      modelo: '',
      serial: '',
      hostname: '',
      estatus: 'NUEVO',
      procesador: '',
      ram_gb: '8',
      tipo_ram: 'DDR4',
      disco_gb: '256',
      tipo_disco: 'SSD',
      sistema_operativo: 'Windows 11 Pro x64',
      extra1: '',
      extra2: '',
    });
    setModalNuevoOpen(true);
  };

  const handleCrearNuevoActivo = async (e) => {
    e.preventDefault();
    setGuardandoNuevo(true);
    try {
      const tabla = nuevoForm.tabla;
      const resp = nuevoForm.responsable.trim().toUpperCase() || 'SIN ASIGNAR';
      const marca = nuevoForm.marca.trim().toUpperCase() || 'N/A';
      const modelo = nuevoForm.modelo.trim() || 'N/A';
      const serial = nuevoForm.serial.trim().toUpperCase() || 'SIN SERIAL';

      let payload = {};
      if (tabla === 'equipos_computo') {
        payload = {
          sucursal: nuevoForm.sucursal,
          departamento: nuevoForm.departamento,
          responsable: resp,
          hostname: nuevoForm.hostname.trim().toUpperCase() || 'SIN HOSTNAME',
          tipo: nuevoForm.tipo || 'LAPTOP',
          marca,
          modelo,
          serial_equipo: serial,
          estatus: nuevoForm.estatus || 'NUEVO',
          acta_entrega: 'PENDIENTE',
          procesador: nuevoForm.procesador.trim() || 'N/A',
          ram_gb: parseInt(nuevoForm.ram_gb, 10) || 0,
          tipo_ram: nuevoForm.tipo_ram || 'DDR4',
          disco_gb: parseInt(nuevoForm.disco_gb, 10) || 0,
          tipo_disco: nuevoForm.tipo_disco || 'SSD',
          sistema_operativo: nuevoForm.sistema_operativo.trim() || 'N/A',
          estado_bateria: nuevoForm.tipo === 'LAPTOP' ? 'OPERATIVA' : 'N/A (ESCRITORIO)',
          ultimo_mtto: null,
          proximo_mtto: null,
        };
      } else if (tabla === 'monitores') {
        payload = {
          sucursal: nuevoForm.sucursal,
          departamento: nuevoForm.departamento,
          responsable: resp,
          marca,
          tamano_pulgadas: nuevoForm.extra1.trim() || '22"',
          serial_monitor: serial,
          descripcion_completa: `${marca} ${nuevoForm.extra1.trim() || ''} ${modelo}`.trim(),
          estado: 'OPERATIVO',
        };
      } else if (tabla === 'impresoras') {
        payload = {
          sucursal: nuevoForm.sucursal,
          departamento: nuevoForm.departamento,
          responsable_usuario: resp,
          marca,
          modelo,
          serial_impresora: serial,
          conexion: nuevoForm.extra1 || 'USB / WI-FI',
          estado: 'OPERATIVA',
        };
      } else if (tabla === 'red_infraestructura') {
        payload = {
          sucursal: nuevoForm.sucursal,
          categoria: nuevoForm.tipo || 'ROUTER',
          departamento: nuevoForm.departamento,
          ubicacion_nodo: resp === 'SIN ASIGNAR' ? 'NODO PRINCIPAL' : resp,
          marca,
          modelo,
          serial,
          capacidad_puertos: nuevoForm.extra1.trim() || 'N/A',
          ssid_red: nuevoForm.extra2.trim() || 'N/A',
          estado: 'OPERATIVO',
        };
      } else if (tabla === 'energia_ups') {
        payload = {
          sucursal: nuevoForm.sucursal,
          categoria: nuevoForm.tipo || 'UPS / RESPALDO',
          departamento: nuevoForm.departamento,
          responsable_equipo: resp,
          marca,
          modelo,
          serial,
          capacidad_va: nuevoForm.extra1.trim() || 'N/A',
          nro_tomas: nuevoForm.extra2.trim() || 'N/A',
          estado: 'OPERATIVO',
        };
      } else if (tabla === 'camaras_cctv') {
        payload = {
          sucursal: nuevoForm.sucursal,
          zona_ubicacion: resp === 'SIN ASIGNAR' ? 'AREA GENERAL' : resp,
          tipo: nuevoForm.tipo || 'CAMARA IP',
          marca,
          modelo,
          serial,
          ip_o_canal: nuevoForm.extra1.trim() || 'Total Clean IoT',
          resolucion: nuevoForm.extra2.trim() || '1080p / 2MP',
          vision_nocturna: true,
          estado: 'OPERATIVA',
        };
      } else {
        payload = {
          sucursal: nuevoForm.sucursal,
          categoria: nuevoForm.tipo || 'CLL',
          departamento: nuevoForm.departamento,
          responsable: resp,
          marca,
          modelo,
          serial,
          detalle_adicional: nuevoForm.extra1.trim() || '',
          estado: 'OPERATIVO',
        };
      }

      const created = await createActivo(tabla, payload, ejecutadoPor);
      const codCreado = created.id_activo || created.id_monitor || created.id_impresora || created.id_camara || '';
      toast.success(`Activo registrado: ${codCreado}`, { id: 'sitc-nuevo-activo' });
      setModalNuevoOpen(false);
      await cargarDatos(true);
    } catch (err) {
      toast.error(`Error al registrar activo: ${err.message}`, { id: 'sitc-nuevo-activo' });
    } finally {
      setGuardandoNuevo(false);
    }
  };

  const handleRegistrarMtto = async () => {
    if (!activoSeleccionado || !activoSeleccionado.semaforo) return;
    setRegistrandoMtto(true);
    try {
      await registrarMantenimiento(
        activoSeleccionado.tabla,
        activoSeleccionado.raw,
        'Registrado desde SITC Móvil (QR)',
        ejecutadoPor
      );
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
      if (catFiltro !== 'TODOS') {
        if (catFiltro === 'equipos_inactivos') {
          const estUpper = String(a.estatus || '').toUpperCase();
          const esInactivo =
            a.tabla === 'equipos_inactivos' ||
            estUpper.includes('INACTIVO') ||
            estUpper.includes('BAJA') ||
            estUpper.includes('DESINCORPORADO') ||
            estUpper.includes('DAÑAD') ||
            estUpper.includes('TALLER') ||
            estUpper.includes('FUERA DE SERVICIO');
          if (!esInactivo) return false;
        } else if (a.tabla !== catFiltro) {
          return false;
        }
      }
      if (q) {
        const blob = `${a.codigo} ${a.responsable} ${a.departamento} ${a.marca} ${a.modelo} ${a.serial} ${a.subtitulo} ${a.estatus || ''} ${a.raw?.hostname || ''}`.toLowerCase();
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

  // Modal Escáner QR (reutilizable tanto en listado como en detalle)
  const renderScannerModal = () =>
    scannerOpen && (
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 99999,
          background: 'rgba(5, 8, 16, 0.96)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            width: '90vw',
            maxWidth: 390,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 14,
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800, color: '#ffffff', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <QrCode size={20} color="#38bdf8" /> Escanear QR
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {torchSupported && (
                <button
                  type="button"
                  onClick={toggleTorch}
                  title={torchOn ? 'Apagar linterna' : 'Encender linterna'}
                  style={{
                    height: 40,
                    padding: '0 12px',
                    borderRadius: 12,
                    background: torchOn ? 'rgba(245, 158, 11, 0.28)' : 'rgba(255,255,255,0.1)',
                    border: torchOn ? '1.5px solid #fbbf24' : '1px solid rgba(255,255,255,0.18)',
                    color: torchOn ? '#fde68a' : '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Flashlight size={17} />
                  <span>{torchOn ? 'Luz ON' : 'Linterna'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={cerrarScanner}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.1)',
                  border: '1px solid rgba(255,255,255,0.18)',
                  color: '#ffffff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {scannerError ? (
            <div
              style={{
                width: '100%',
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 16,
                color: '#fca5a5',
                padding: 18,
                fontSize: '0.9rem',
                textAlign: 'center',
                lineHeight: 1.5,
              }}
            >
              {scannerError}
            </div>
          ) : (
            <>
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  maxHeight: '55vh',
                  aspectRatio: '1 / 1',
                  borderRadius: 20,
                  overflow: 'hidden',
                  border: '2.5px solid #38bdf8',
                  background: '#000',
                  boxShadow: '0 0 28px rgba(56, 189, 248, 0.28)',
                }}
              >
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  autoPlay
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <canvas ref={canvasRef} style={{ display: 'none' }} />
                {/* Marco guía de escaneo */}
                <div
                  style={{
                    position: 'absolute',
                    inset: '14%',
                    border: '2.5px solid #38bdf8',
                    borderRadius: 16,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.42)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
              <div style={{ fontSize: '0.88rem', color: '#e2e8f0', fontWeight: 600, textAlign: 'center' }}>
                {scannerStatus}
              </div>
            </>
          )}

          <button
            type="button"
            onClick={cerrarScanner}
            style={{
              flex: 'none',
              width: '100%',
              height: 48,
              borderRadius: 14,
              background: 'rgba(239, 68, 68, 0.18)',
              border: '1.5px solid rgba(239, 68, 68, 0.42)',
              color: '#fca5a5',
              fontSize: '0.94rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    );

  if (loading) {
    return (
      <div className="m-loading-panel">
        <div className="m-loading-header">
          <div className="m-spinner-ring" style={{ width: 22, height: 22, borderWidth: 2.5 }} />
          <span>Cargando activos IT...</span>
        </div>
        <div className="m-skeleton-card" />
        <div className="m-skeleton-card" />
        <div className="m-skeleton-card" />
      </div>
    );
  }

  // VISTA DETALLE DE ACTIVO ESCANEADO POR QR (Tipografía grande y legible en móvil)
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
        { label: 'Serial del Equipo', value: raw.serial_equipo, mono: true },
        { label: 'Procesador', value: raw.procesador },
        { label: 'Memoria RAM', value: `${raw.ram_gb || 0} GB ${raw.tipo_ram || ''}`.trim() },
        { label: 'Almacenamiento', value: `${raw.disco_gb || 0} GB ${raw.tipo_disco || ''}`.trim() },
        { label: 'Sistema Operativo', value: raw.sistema_operativo },
        { label: 'MAC Ethernet', value: raw.mac_ethernet, mono: true },
        { label: 'MAC Wi-Fi', value: raw.mac_wifi, mono: true },
        { label: 'Estado de Batería', value: raw.estado_bateria },
        { label: 'Teclado', value: raw.teclado },
        { label: 'Mouse', value: raw.mouse },
        { label: 'Acta de Entrega', value: raw.acta_entrega }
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
        { label: 'IP de Gestión', value: raw.ip_gestion, mono: true },
        { label: 'Puertos / Capacidad', value: raw.capacidad_puertos },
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
      <div style={{ padding: '14px 14px 32px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Botones superiores */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button
            type="button"
            onClick={() => setActivoSeleccionado(null)}
            style={{
              height: 44,
              borderRadius: 14,
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#f8fafc',
              fontSize: '0.88rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={17} />
            <span>Listado</span>
          </button>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            style={{
              height: 44,
              borderRadius: 14,
              background: 'rgba(56, 189, 248, 0.16)',
              border: '1px solid rgba(56, 189, 248, 0.4)',
              color: '#38bdf8',
              fontSize: '0.88rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <ScanLine size={17} />
            <span>Escanear QR</span>
          </button>
        </div>

        {/* Tarjeta Principal QR */}
        <div
          className="m-card"
          style={{
            background: 'linear-gradient(145deg, #16233d 0%, #0f172a 100%)',
            borderColor: 'rgba(56, 189, 248, 0.4)',
            padding: 16,
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 13,
                  background: 'rgba(2, 132, 199, 0.25)',
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={22} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'monospace', fontSize: '1.22rem', fontWeight: 900, color: '#38bdf8', lineHeight: 1.15 }}>
                  {activoSeleccionado.codigo}
                </div>
                <div style={{ fontSize: '0.92rem', color: '#ffffff', fontWeight: 700, marginTop: 2, lineHeight: 1.3 }}>
                  {activoSeleccionado.subtitulo}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 999,
                background: activoSeleccionado.sucursal === 'MCBO' ? 'rgba(37, 99, 235, 0.25)' : 'rgba(20, 184, 166, 0.25)',
                color: activoSeleccionado.sucursal === 'MCBO' ? '#93c5fd' : '#5eead4',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              {activoSeleccionado.sucursal}
            </span>
            <span
              style={{
                fontSize: '0.76rem',
                fontWeight: 800,
                padding: '4px 10px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.08)',
                color: '#f8fafc',
                border: '1px solid rgba(255,255,255,0.14)',
              }}
            >
              {activoSeleccionado.estatus}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr',
              gap: 8,
              paddingTop: 10,
              borderTop: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            <div style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12 }}>
              <div style={{ fontSize: '0.75rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 5 }}>
                <User size={13} color="#38bdf8" /> Custodio / Responsable
              </div>
              <div style={{ fontSize: '1rem', fontWeight: 800, color: '#ffffff', marginTop: 2 }}>
                {activoSeleccionado.responsable}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <div style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12 }}>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Building2 size={13} color="#38bdf8" /> Departamento
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#ffffff', marginTop: 2 }}>
                  {activoSeleccionado.departamento}
                </div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12 }}>
                <div style={{ fontSize: '0.74rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Calendar size={13} color="#38bdf8" /> Últ. Asignación
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#38bdf8', marginTop: 2 }}>
                  {formatearFecha(activoSeleccionado.fechaAsignacion)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Acciones Rápidas en Campo */}
        {activoSeleccionado.tabla !== 'equipos_inactivos' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              onClick={abrirModalReasignar}
              style={{
                height: 44,
                borderRadius: 13,
                background: 'rgba(37, 99, 235, 0.2)',
                border: '1px solid rgba(59, 130, 246, 0.45)',
                color: '#93c5fd',
                fontSize: '0.84rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <ArrowLeftRight size={16} />
              <span>Reasignar</span>
            </button>

            <button
              type="button"
              onClick={abrirModalNovedad}
              style={{
                height: 44,
                borderRadius: 13,
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(245, 158, 11, 0.42)',
                color: '#fcd34d',
                fontSize: '0.84rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer',
              }}
            >
              <AlertTriangle size={16} />
              <span>Reportar Falla</span>
            </button>
          </div>
        )}

        {/* Mantenimiento Preventivo */}
        {sem && (
          <div className="m-card" style={{ padding: 16, gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.02rem', color: '#ffffff' }}>
                <Wrench size={18} color="#38bdf8" />
                <span>Mantenimiento</span>
              </div>
              <span
                style={{
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  padding: '4px 12px',
                  borderRadius: 999,
                  background: semColors.bg,
                  color: semColors.color,
                  border: `1px solid ${semColors.border}`,
                }}
              >
                {sem.label}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '10px 12px', borderRadius: 12 }}>
                <div style={{ color: '#cbd5e1', fontSize: '0.78rem' }}>Último Mtto.</div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#ffffff', marginTop: 3 }}>
                  {activoSeleccionado.ultimo_mtto ? formatearFecha(activoSeleccionado.ultimo_mtto) : 'Sin registro'}
                </div>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.04)', padding: '10px 12px', borderRadius: 12 }}>
                <div style={{ color: '#cbd5e1', fontSize: '0.78rem' }}>Próximo Mtto.</div>
                <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#ffffff', marginTop: 3 }}>
                  {activoSeleccionado.proximo_mtto ? formatearFecha(activoSeleccionado.proximo_mtto) : 'Pendiente'}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={registrandoMtto}
              onClick={handleRegistrarMtto}
              style={{
                flex: 'none',
                width: '100%',
                height: 48,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #10b981, #059669)',
                border: 'none',
                color: '#ffffff',
                fontSize: '0.95rem',
                fontWeight: 800,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: 'pointer',
              }}
            >
              <Wrench size={17} />
              <span>{registrandoMtto ? 'Registrando...' : 'Registrar Mantenimiento Hoy'}</span>
            </button>
          </div>
        )}

        {/* Especificaciones Técnicas */}
        <div className="m-card" style={{ padding: 15, gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.95rem', color: '#ffffff' }}>
            <Cpu size={17} color="#38bdf8" />
            <span>Especificaciones del Equipo</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
            {specs
              .filter((s) => s.value && s.value !== 'N/A')
              .map((s) => (
                <div
                  key={s.label}
                  style={{
                    background: 'rgba(0, 0, 0, 0.24)',
                    padding: '9px 12px',
                    borderRadius: 11,
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div style={{ color: '#cbd5e1', fontSize: '0.74rem', fontWeight: 600 }}>{s.label}</div>
                  <div
                    style={{
                      color: '#ffffff',
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      marginTop: 2,
                      fontFamily: s.mono ? 'monospace' : 'inherit',
                      wordBreak: 'break-word',
                    }}
                  >
                    {s.value}
                  </div>
                </div>
              ))}
          </div>
        </div>

        {/* Periféricos Asociados */}
        {(detalleExtra.monitores.length > 0 || detalleExtra.impresoras.length > 0 || detalleExtra.ups.length > 0) && (
          <div className="m-card" style={{ padding: 16, gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.02rem', color: '#ffffff' }}>
              <HardDrive size={18} color="#38bdf8" />
              <span>Periféricos Asociados</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.94rem' }}>
              {detalleExtra.monitores.map((m) => (
                <div key={m.id} style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12, color: '#f8fafc' }}>
                  <strong style={{ color: '#38bdf8', fontFamily: 'monospace' }}>{m.id_monitor}</strong> — Monitor {m.marca} {m.tamano_pulgadas}
                </div>
              ))}
              {detalleExtra.ups.map((u) => (
                <div key={u.id} style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12, color: '#f8fafc' }}>
                  <strong style={{ color: '#fbbf24', fontFamily: 'monospace' }}>{u.id_activo}</strong> — {u.marca} {u.modelo} ({u.capacidad_va})
                </div>
              ))}
              {detalleExtra.impresoras.map((i) => (
                <div key={i.id} style={{ background: 'rgba(0,0,0,0.22)', padding: '10px 12px', borderRadius: 12, color: '#f8fafc' }}>
                  <strong style={{ color: '#34d399', fontFamily: 'monospace' }}>{i.id_impresora}</strong> — {i.marca} {i.modelo}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Historial reciente en Bitácora */}
        {detalleExtra.bitacora.length > 0 && (
          <div className="m-card" style={{ padding: 16, gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.02rem', color: '#ffffff' }}>
              <History size={18} color="#38bdf8" />
              <span>Historial de Movimientos</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {detalleExtra.bitacora.map((b) => (
                <div
                  key={b.id || b.id_movimiento}
                  style={{
                    background: 'rgba(0,0,0,0.22)',
                    borderLeft: '3px solid #38bdf8',
                    padding: '10px 12px',
                    borderRadius: '0 12px 12px 0',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ color: '#ffffff', fontSize: '0.92rem' }}>{b.tipo_movimiento}</strong>
                    <span style={{ color: '#cbd5e1', fontSize: '0.82rem', fontWeight: 600 }}>{formatearFecha(b.fecha)}</span>
                  </div>
                  <div style={{ color: '#e2e8f0', fontSize: '0.9rem', marginTop: 4 }}>
                    {b.usuario_anterior} → <strong>{b.usuario_nuevo}</strong>
                  </div>
                  {b.motivo_detalle && (
                    <div style={{ color: '#cbd5e1', fontSize: '0.84rem', marginTop: 4, lineHeight: 1.4 }}>{b.motivo_detalle}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {renderScannerModal()}

        {/* Bottom Sheet: Reasignar Custodio */}
        {modalAccion === 'reasignar' && (
          <div className="m-modal-overlay" onClick={() => setModalAccion(null)}>
            <form
              className="m-modal-sheet"
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleConfirmarReasignar}
              style={{ gap: 12 }}
            >
              <div className="m-modal-header" style={{ marginBottom: 4 }}>
                <h3 className="m-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ArrowLeftRight size={18} color="#38bdf8" /> Reasignar {activoSeleccionado.codigo}
                </h3>
                <button type="button" className="m-btn-icon" onClick={() => setModalAccion(null)}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>Sucursal / Sede</label>
                  <select
                    className="m-select"
                    style={{ width: '100%' }}
                    value={reasigForm.sucursal}
                    onChange={(e) => setReasigForm((p) => ({ ...p, sucursal: e.target.value }))}
                  >
                    {SUCURSALES_IT.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>Departamento</label>
                  <select
                    className="m-select"
                    style={{ width: '100%' }}
                    value={reasigForm.departamento}
                    onChange={(e) => setReasigForm((p) => ({ ...p, departamento: e.target.value }))}
                  >
                    {DEPARTAMENTOS_IT.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>
                    Nuevo Responsable / Custodio
                  </label>
                  <input
                    type="text"
                    className="m-search-input"
                    style={{
                      width: '100%',
                      background: '#121c32',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 12,
                      padding: '10px 12px',
                      boxSizing: 'border-box',
                    }}
                    placeholder="Ej. MARÍA PÉREZ (vacío = SIN ASIGNAR)"
                    value={reasigForm.responsable}
                    onChange={(e) => setReasigForm((p) => ({ ...p, responsable: e.target.value }))}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>Motivo / Nota</label>
                  <input
                    type="text"
                    className="m-search-input"
                    style={{
                      width: '100%',
                      background: '#121c32',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 12,
                      padding: '10px 12px',
                      boxSizing: 'border-box',
                    }}
                    placeholder="Ej. Traslado de puesto o entrega nueva"
                    value={reasigForm.motivo}
                    onChange={(e) => setReasigForm((p) => ({ ...p, motivo: e.target.value }))}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={guardandoAccion}
                style={{
                  flex: 'none',
                  width: '100%',
                  height: 46,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #0284c7, #2563eb)',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                {guardandoAccion ? 'Guardando...' : 'Confirmar Reasignación'}
              </button>
            </form>
          </div>
        )}

        {/* Bottom Sheet: Reportar Novedad / Falla */}
        {modalAccion === 'novedad' && (
          <div className="m-modal-overlay" onClick={() => setModalAccion(null)}>
            <form
              className="m-modal-sheet"
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleConfirmarNovedad}
              style={{ gap: 12 }}
            >
              <div className="m-modal-header" style={{ marginBottom: 4 }}>
                <h3 className="m-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AlertTriangle size={18} color="#fbbf24" /> Reportar Falla — {activoSeleccionado.codigo}
                </h3>
                <button type="button" className="m-btn-icon" onClick={() => setModalAccion(null)}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>Tipo de reporte</label>
                  <select
                    className="m-select"
                    style={{ width: '100%' }}
                    value={novedadForm.tipo}
                    onChange={(e) => setNovedadForm((p) => ({ ...p, tipo: e.target.value }))}
                  >
                    <option value="OBSERVACIÓN / NOVEDAD">Novedad / Falla operativa</option>
                    <option value="INGRESO A TALLER">Requiere ingreso a taller</option>
                    <option value="INSPECCIÓN EN CAMPO">Inspección / Nota técnica</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', color: '#94a3b8', marginBottom: 4 }}>Detalle *</label>
                  <textarea
                    rows={3}
                    required
                    placeholder="Describe qué falla presenta o qué novedad encontraste..."
                    value={novedadForm.detalle}
                    onChange={(e) => setNovedadForm((p) => ({ ...p, detalle: e.target.value }))}
                    style={{
                      width: '100%',
                      background: '#121c32',
                      border: '1px solid rgba(255,255,255,0.14)',
                      borderRadius: 12,
                      padding: '10px 12px',
                      color: '#ffffff',
                      fontSize: '0.88rem',
                      boxSizing: 'border-box',
                      outline: 'none',
                    }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', color: '#cbd5e1', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={novedadForm.marcarEnRevision}
                    onChange={(e) => setNovedadForm((p) => ({ ...p, marcarEnRevision: e.target.checked }))}
                  />
                  <span>Cambiar estatus del activo a En Revisión / Con Detalle</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={guardandoAccion}
                style={{
                  flex: 'none',
                  width: '100%',
                  height: 46,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #d97706, #b45309)',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '0.92rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  marginTop: 4,
                }}
              >
                {guardandoAccion ? 'Registrando...' : 'Guardar en Bitácora'}
              </button>
            </form>
          </div>
        )}
      </div>
    );
  }

  // VISTA PRINCIPAL: ESCANEAR QR + LISTADO BUSCABLE (escala móvil balanceada)
  return (
    <div style={{ padding: '12px 14px 28px', display: 'flex', flexDirection: 'column', gap: 11 }}>
      {/* Encabezado de Sección + Botón Escanear QR */}
      <div
        className="m-card"
        style={{
          background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.22) 0%, rgba(15, 23, 42, 0.95) 100%)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          padding: 14,
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 800, fontSize: '0.98rem', color: '#ffffff' }}>
              <QrCode size={18} color="#38bdf8" style={{ flexShrink: 0 }} />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Equipos IT / QR</span>
            </div>
            <div style={{ fontSize: '0.76rem', color: '#cbd5e1', marginTop: 2 }}>
              {todosActivos.length} activos registrados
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

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            style={{
              flex: 'none',
              width: '100%',
              height: 44,
              borderRadius: 13,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              border: 'none',
              color: '#ffffff',
              fontSize: '0.86rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
            }}
          >
            <ScanLine size={17} />
            <span>Escanear QR</span>
          </button>

          <button
            type="button"
            onClick={abrirModalNuevo}
            style={{
              flex: 'none',
              width: '100%',
              height: 44,
              borderRadius: 13,
              background: 'linear-gradient(135deg, #0284c7, #2563eb)',
              border: 'none',
              color: '#ffffff',
              fontSize: '0.86rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.3)',
            }}
          >
            <Plus size={17} />
            <span>Nuevo Equipo</span>
          </button>
        </div>
      </div>

      {/* Buscador */}
      <div className="m-input-wrapper">
        <Search size={17} />
        <input
          type="text"
          className="m-search-input"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar TC-LAP-001, responsable, serial..."
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            style={{ background: 'none', border: 'none', color: '#cbd5e1', padding: 4, cursor: 'pointer' }}
          >
            <X size={16} />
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
              padding: '8px 6px',
              borderRadius: 11,
              fontSize: '0.78rem',
              fontWeight: 700,
              border: sedeFiltro === s ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.1)',
              background: sedeFiltro === s ? 'rgba(56, 189, 248, 0.2)' : '#121c32',
              color: sedeFiltro === s ? '#38bdf8' : '#cbd5e1',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {s === 'TODAS' ? 'Todas' : s === 'MCBO' ? 'MCBO' : 'Campo Boscán'}
          </button>
        ))}
      </div>

      {/* Filtro de Categoría (scroll horizontal) */}
      <div className="m-subnav" style={{ padding: '2px 0 4px' }}>
        {CAT_FILTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`m-pill-btn ${catFiltro === c.id ? 'active' : ''}`}
            onClick={() => setCatFiltro(c.id)}
          >
            <span>{c.label}</span>
          </button>
        ))}
      </div>

      {/* Lista de Activos */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activosFiltrados.length === 0 ? (
          <div className="m-card" style={{ textAlign: 'center', padding: 26, color: '#cbd5e1', fontSize: '0.86rem' }}>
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
                style={{ cursor: 'pointer', padding: '13px 14px', gap: 7, borderRadius: 16 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <Icon size={17} color="#38bdf8" style={{ flexShrink: 0 }} />
                    <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '0.96rem', color: '#38bdf8', whiteSpace: 'nowrap' }}>
                      {item.codigo}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                    {item.semaforo && (
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: semColors.bg,
                          color: semColors.color,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.semaforo.label}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.09)',
                        color: '#f1f5f9',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {item.sucursal}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#ffffff', lineHeight: 1.3 }}>
                  {item.subtitulo}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, fontSize: '0.76rem', color: '#cbd5e1', flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                    <User size={13} color="#38bdf8" /> {item.responsable}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#94a3b8' }}>
                    <MapPin size={13} color="#38bdf8" /> {item.departamento}
                  </span>
                </div>
              </div>
            );
          })
        )}
        {activosFiltrados.length > 60 && (
          <div style={{ textAlign: 'center', fontSize: '0.78rem', color: '#94a3b8', padding: 8 }}>
            Mostrando 60 de {activosFiltrados.length} activos. Usa el buscador para filtrar.
          </div>
        )}
      </div>

      {renderScannerModal()}

      {/* Bottom Sheet: Registrar Nuevo Equipo desde Móvil */}
      {modalNuevoOpen && (
        <div className="m-modal-overlay" onClick={() => setModalNuevoOpen(false)}>
          <form
            className="m-modal-sheet"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCrearNuevoActivo}
            style={{ maxHeight: '90vh', overflowY: 'auto', gap: 11 }}
          >
            <div className="m-modal-header" style={{ marginBottom: 4 }}>
              <h3 className="m-modal-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Plus size={18} color="#38bdf8" /> Registrar Nuevo Activo
              </h3>
              <button type="button" className="m-btn-icon" onClick={() => setModalNuevoOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Categoría */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Categoría *</label>
                <select
                  className="m-select"
                  style={{ width: '100%' }}
                  value={nuevoForm.tabla}
                  onChange={(e) => {
                    const t = e.target.value;
                    const defaultTipo =
                      t === 'equipos_computo'
                        ? 'LAPTOP'
                        : t === 'red_infraestructura'
                          ? 'ROUTER'
                          : t === 'energia_ups'
                            ? 'UPS / RESPALDO'
                            : t === 'camaras_cctv'
                              ? 'CAMARA IP'
                              : t === 'accesorios_movilidad'
                                ? 'CLL'
                                : '';
                    setNuevoForm((p) => ({ ...p, tabla: t, tipo: defaultTipo, extra1: '', extra2: '' }));
                  }}
                >
                  <option value="equipos_computo">Computador (PC / Laptop)</option>
                  <option value="monitores">Monitor Externo</option>
                  <option value="impresoras">Impresora / Multifuncional</option>
                  <option value="red_infraestructura">Red (Router / Switch / AP / Starlink)</option>
                  <option value="energia_ups">Energía / UPS / Mini UPS</option>
                  <option value="camaras_cctv">Seguridad / Cámara CCTV</option>
                  <option value="accesorios_movilidad">Movilidad / Accesorio</option>
                </select>
              </div>

              {/* Tipo + Sucursal */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Sede *</label>
                  <select
                    className="m-select"
                    style={{ width: '100%' }}
                    value={nuevoForm.sucursal}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, sucursal: e.target.value }))}
                  >
                    {SUCURSALES_IT.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>

                {nuevoForm.tabla === 'equipos_computo' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tipo *</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.tipo}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, tipo: e.target.value }))}
                    >
                      <option value="LAPTOP">LAPTOP</option>
                      <option value="PC">PC</option>
                    </select>
                  </div>
                )}

                {nuevoForm.tabla === 'red_infraestructura' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tipo Red</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.tipo}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, tipo: e.target.value }))}
                    >
                      {CATEGORIAS_RED_INFRA.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}

                {nuevoForm.tabla === 'energia_ups' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tipo Energía</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.tipo}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, tipo: e.target.value }))}
                    >
                      {CATEGORIAS_ENERGIA.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}

                {nuevoForm.tabla === 'camaras_cctv' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tipo CCTV</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.tipo}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, tipo: e.target.value }))}
                    >
                      {TIPOS_CAMARA.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}

                {nuevoForm.tabla === 'accesorios_movilidad' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tipo Accesorio</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.tipo}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, tipo: e.target.value }))}
                    >
                      {CATEGORIAS_ACCESORIOS_MOVILIDAD.map((c) => <option key={c.sigla} value={c.sigla}>{c.label}</option>)}
                    </select>
                  </div>
                )}

                {nuevoForm.tabla === 'monitores' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Tamaño</label>
                    <input
                      type="text"
                      className="m-search-input"
                      style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                      placeholder='Ej. 22"'
                      value={nuevoForm.extra1}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, extra1: e.target.value }))}
                    />
                  </div>
                )}

                {nuevoForm.tabla === 'impresoras' && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Conexión</label>
                    <select
                      className="m-select"
                      style={{ width: '100%' }}
                      value={nuevoForm.extra1 || 'USB / WI-FI'}
                      onChange={(e) => setNuevoForm((p) => ({ ...p, extra1: e.target.value }))}
                    >
                      {CONEXIONES_IMPRESORA.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                )}
              </div>

              {/* Departamento y Responsable */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Departamento</label>
                  <select
                    className="m-select"
                    style={{ width: '100%' }}
                    value={nuevoForm.departamento}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, departamento: e.target.value }))}
                  >
                    {DEPARTAMENTOS_IT.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>
                    {nuevoForm.tabla === 'camaras_cctv' ? 'Zona / Ubicación' : 'Responsable'}
                  </label>
                  <input
                    type="text"
                    className="m-search-input"
                    style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                    placeholder={nuevoForm.tabla === 'camaras_cctv' ? 'Ej. GARITA ENTRADA' : 'Ej. JUAN PÉREZ'}
                    value={nuevoForm.responsable}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, responsable: e.target.value }))}
                  />
                </div>
              </div>

              {/* Marca y Modelo */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Marca *</label>
                  <input
                    type="text"
                    list="m-marcas-list"
                    required
                    className="m-search-input"
                    style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                    placeholder="Ej. DELL, HP, IMOU..."
                    value={nuevoForm.marca}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, marca: e.target.value }))}
                  />
                  <datalist id="m-marcas-list">
                    {(MARCAS_POR_TABLA[nuevoForm.tabla] || []).map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Modelo</label>
                  <input
                    type="text"
                    className="m-search-input"
                    style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                    placeholder="Ej. Latitude 5400"
                    value={nuevoForm.modelo}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, modelo: e.target.value }))}
                  />
                </div>
              </div>

              {/* Serial + Botón Escáner Automático */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>
                  Serial del Equipo (escribe o escanea con cámara)
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    className="m-search-input"
                    style={{
                      flex: 1,
                      background: '#121c32',
                      border: '1px solid rgba(56, 189, 248, 0.35)',
                      borderRadius: 12,
                      padding: '9px 11px',
                      fontFamily: 'monospace',
                      boxSizing: 'border-box',
                    }}
                    placeholder="Ej. 5CG72449HP"
                    value={nuevoForm.serial}
                    onChange={(e) => setNuevoForm((p) => ({ ...p, serial: e.target.value.toUpperCase() }))}
                  />
                  <button
                    type="button"
                    onClick={() => setSerialScannerOpen(true)}
                    style={{
                      flex: 'none',
                      padding: '0 12px',
                      borderRadius: 12,
                      background: 'rgba(56, 189, 248, 0.18)',
                      border: '1.5px solid rgba(56, 189, 248, 0.45)',
                      color: '#38bdf8',
                      fontSize: '0.8rem',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                    }}
                  >
                    <ScanBarcode size={17} />
                    <span>Escanear</span>
                  </button>
                </div>
              </div>

              {/* Campos técnicos rápidos si es PC / Laptop */}
              {nuevoForm.tabla === 'equipos_computo' && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Hostname</label>
                      <input
                        type="text"
                        className="m-search-input"
                        style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                        placeholder="Ej. TC-DELL76"
                        value={nuevoForm.hostname}
                        onChange={(e) => setNuevoForm((p) => ({ ...p, hostname: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Procesador</label>
                      <input
                        type="text"
                        className="m-search-input"
                        style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 11px', boxSizing: 'border-box' }}
                        placeholder="Ej. Core i5 8va Gen"
                        value={nuevoForm.procesador}
                        onChange={(e) => setNuevoForm((p) => ({ ...p, procesador: e.target.value }))}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>RAM (GB)</label>
                      <input
                        type="number"
                        className="m-search-input"
                        style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 10px', boxSizing: 'border-box' }}
                        value={nuevoForm.ram_gb}
                        onChange={(e) => setNuevoForm((p) => ({ ...p, ram_gb: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Disco (GB)</label>
                      <input
                        type="number"
                        className="m-search-input"
                        style={{ width: '100%', background: '#121c32', border: '1px solid rgba(255,255,255,0.14)', borderRadius: 12, padding: '9px 10px', boxSizing: 'border-box' }}
                        value={nuevoForm.disco_gb}
                        onChange={(e) => setNuevoForm((p) => ({ ...p, disco_gb: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: 4 }}>Estatus</label>
                      <select
                        className="m-select"
                        style={{ width: '100%' }}
                        value={nuevoForm.estatus}
                        onChange={(e) => setNuevoForm((p) => ({ ...p, estatus: e.target.value }))}
                      >
                        <option value="NUEVO">NUEVO</option>
                        <option value="USADO">USADO</option>
                        <option value="DISPONIBLE">DISPONIBLE</option>
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>

            <button
              type="submit"
              disabled={guardandoNuevo}
              style={{
                flex: 'none',
                width: '100%',
                height: 46,
                borderRadius: 14,
                background: 'linear-gradient(135deg, #10b981, #059669)',
                border: 'none',
                color: '#ffffff',
                fontSize: '0.92rem',
                fontWeight: 800,
                cursor: 'pointer',
                marginTop: 6,
              }}
            >
              {guardandoNuevo ? 'Guardando...' : 'Guardar Nuevo Activo'}
            </button>
          </form>
        </div>
      )}

      <ITSerialScannerModal
        open={serialScannerOpen}
        onClose={() => setSerialScannerOpen(false)}
        onDetected={(serialLimpio) => setNuevoForm((p) => ({ ...p, serial: serialLimpio }))}
      />
    </div>
  );
}
