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

  // Escáner de cámara con jsQR + BarcodeDetector
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('Iniciando cámara...');
  const [scannerError, setScannerError] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const todosActivosRef = useRef([]);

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
    setScannerOpen(false);
    setScannerError('');
  }, []);

  // Ciclo de vida real de cámara + decodificación jsQR + BarcodeDetector
  useEffect(() => {
    if (!scannerOpen) return undefined;

    let cancelled = false;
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
          const codigo = extraerCodigoDeQR(rawValue);
          if (!codigo) return false;
          if (navigator.vibrate) navigator.vibrate(80);
          cerrarScanner();
          const found = todosActivosRef.current.find(
            (a) => String(a.codigo || '').trim().toUpperCase() === codigo
          );
          if (found) {
            setActivoSeleccionado(found);
            toast.success(`Equipo detectado: ${found.codigo}`);
          } else {
            setActivoSeleccionado(null);
            setBusqueda(codigo);
            toast.error(`QR leído (${codigo}), pero no coincide con un código activo.`);
          }
          return true;
        };

        timerId = setInterval(async () => {
          if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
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
            width: '92vw',
            maxWidth: 720,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: 900, color: '#ffffff', fontSize: '1.45rem', display: 'flex', alignItems: 'center', gap: 10 }}>
              <QrCode size={26} color="#38bdf8" /> Escanear QR
            </span>
            <button
              type="button"
              onClick={cerrarScanner}
              style={{
                width: 52,
                height: 52,
                borderRadius: 14,
                background: 'rgba(255,255,255,0.12)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={26} />
            </button>
          </div>

          {scannerError ? (
            <div
              style={{
                width: '100%',
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 18,
                color: '#fca5a5',
                padding: 24,
                fontSize: '1.15rem',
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
                  maxHeight: '64vh',
                  aspectRatio: '1 / 1',
                  borderRadius: 24,
                  overflow: 'hidden',
                  border: '3px solid #38bdf8',
                  background: '#000',
                  boxShadow: '0 0 36px rgba(56, 189, 248, 0.3)',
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
                    border: '3px solid #38bdf8',
                    borderRadius: 18,
                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.42)',
                    pointerEvents: 'none',
                  }}
                />
              </div>
              <div style={{ fontSize: '1.15rem', color: '#e2e8f0', fontWeight: 700, textAlign: 'center' }}>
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
              height: 60,
              borderRadius: 16,
              background: 'rgba(239, 68, 68, 0.2)',
              border: '1.5px solid rgba(239, 68, 68, 0.45)',
              color: '#fca5a5',
              fontSize: '1.18rem',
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
      <div style={{ padding: '54px 16px', textAlign: 'center', color: '#cbd5e1' }}>
        <QrCode size={38} style={{ color: '#38bdf8', marginBottom: 12 }} />
        <div style={{ fontSize: '1rem', fontWeight: 700 }}>Cargando inventario de Equipos IT...</div>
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
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <button
            type="button"
            onClick={() => setActivoSeleccionado(null)}
            style={{
              height: 56,
              borderRadius: 16,
              background: 'rgba(255,255,255,0.08)',
              border: '1.5px solid rgba(255,255,255,0.16)',
              color: '#f8fafc',
              fontSize: '1.08rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <ArrowLeft size={22} />
            <span>Listado</span>
          </button>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            style={{
              height: 56,
              borderRadius: 16,
              background: 'rgba(56, 189, 248, 0.18)',
              border: '1.5px solid rgba(56, 189, 248, 0.45)',
              color: '#38bdf8',
              fontSize: '1.08rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              cursor: 'pointer',
            }}
          >
            <ScanLine size={22} />
            <span>Escanear QR</span>
          </button>
        </div>

        {/* Tarjeta Principal QR */}
        <div
          className="m-card"
          style={{
            background: 'linear-gradient(145deg, #16233d 0%, #0f172a 100%)',
            borderColor: 'rgba(56, 189, 248, 0.4)',
            padding: 20,
            gap: 16,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 16,
                  background: 'rgba(2, 132, 199, 0.25)',
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  color: '#38bdf8',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={30} />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: 'monospace', fontSize: '1.8rem', fontWeight: 900, color: '#38bdf8', lineHeight: 1.15 }}>
                  {activoSeleccionado.codigo}
                </div>
                <div style={{ fontSize: '1.18rem', color: '#ffffff', fontWeight: 800, marginTop: 4, lineHeight: 1.3 }}>
                  {activoSeleccionado.subtitulo}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '0.96rem',
                fontWeight: 800,
                padding: '6px 14px',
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
                fontSize: '0.96rem',
                fontWeight: 800,
                padding: '6px 14px',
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
              gap: 12,
              paddingTop: 14,
              borderTop: '1px solid rgba(255,255,255,0.1)',
            }}
          >
            <div style={{ background: 'rgba(0,0,0,0.22)', padding: '12px 14px', borderRadius: 14 }}>
              <div style={{ fontSize: '0.96rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 6 }}>
                <User size={16} color="#38bdf8" /> Custodio / Responsable
              </div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#ffffff', marginTop: 4 }}>
                {activoSeleccionado.responsable}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ background: 'rgba(0,0,0,0.22)', padding: '12px 14px', borderRadius: 14 }}>
                <div style={{ fontSize: '0.92rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={15} color="#38bdf8" /> Departamento
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#ffffff', marginTop: 4 }}>
                  {activoSeleccionado.departamento}
                </div>
              </div>
              <div style={{ background: 'rgba(0,0,0,0.22)', padding: '12px 14px', borderRadius: 14 }}>
                <div style={{ fontSize: '0.92rem', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Calendar size={15} color="#38bdf8" /> Últ. Asignación
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#38bdf8', marginTop: 4 }}>
                  {formatearFecha(activoSeleccionado.fechaAsignacion)}
                </div>
              </div>
            </div>
          </div>
        </div>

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

        {/* Especificaciones Técnicas (Formato vertical grande y nítido) */}
        <div className="m-card" style={{ padding: 18, gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.22rem', color: '#ffffff' }}>
            <Cpu size={22} color="#38bdf8" />
            <span>Especificaciones del Equipo</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {specs
              .filter((s) => s.value && s.value !== 'N/A')
              .map((s) => (
                <div
                  key={s.label}
                  style={{
                    background: 'rgba(0, 0, 0, 0.24)',
                    padding: '12px 14px',
                    borderRadius: 14,
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div style={{ color: '#cbd5e1', fontSize: '0.94rem', fontWeight: 600 }}>{s.label}</div>
                  <div
                    style={{
                      color: '#ffffff',
                      fontSize: '1.18rem',
                      fontWeight: 800,
                      marginTop: 3,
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
      </div>
    );
  }

  // VISTA PRINCIPAL: ESCANEAR QR + LISTADO BUSCABLE
  return (
    <div style={{ padding: '16px 14px 36px', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Encabezado de Sección + Botón Escanear QR */}
      <div
        className="m-card"
        style={{
          background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.24) 0%, rgba(15, 23, 42, 0.95) 100%)',
          borderColor: 'rgba(56, 189, 248, 0.35)',
          padding: 18,
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontWeight: 900, fontSize: '1.35rem', color: '#ffffff' }}>
              <QrCode size={24} color="#38bdf8" />
              <span>Equipos Electrónicos / QR</span>
            </div>
            <div style={{ fontSize: '1rem', color: '#cbd5e1', marginTop: 4 }}>
              {todosActivos.length} activos registrados
            </div>
          </div>
          <button
            type="button"
            className="m-btn-icon"
            style={{ width: 46, height: 46 }}
            onClick={() => cargarDatos(true)}
            disabled={refreshing}
            title="Actualizar inventario"
          >
            <RefreshCw size={22} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          style={{
            flex: 'none',
            width: '100%',
            height: 60,
            borderRadius: 16,
            background: 'linear-gradient(135deg, #10b981, #059669)',
            border: 'none',
            color: '#ffffff',
            fontSize: '1.18rem',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            cursor: 'pointer',
            boxShadow: '0 4px 16px rgba(16, 185, 129, 0.38)',
          }}
        >
          <ScanLine size={24} />
          <span>Escanear Código QR</span>
        </button>
      </div>

      {/* Buscador */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: '#121c32',
          border: '1.5px solid rgba(255,255,255,0.16)',
          borderRadius: 16,
          padding: '0 16px',
          minHeight: 58,
        }}
      >
        <Search size={22} color="#cbd5e1" />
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
            color: '#ffffff',
            fontSize: '1.12rem',
          }}
        />
        {busqueda && (
          <button
            type="button"
            onClick={() => setBusqueda('')}
            style={{ background: 'none', border: 'none', color: '#cbd5e1', padding: 6, cursor: 'pointer' }}
          >
            <X size={22} />
          </button>
        )}
      </div>

      {/* Filtro rápido de Sede */}
      <div style={{ display: 'flex', gap: 10 }}>
        {['TODAS', 'MCBO', 'CAMPO BOSCAN'].map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSedeFiltro(s)}
            style={{
              flex: 1,
              padding: '13px 10px',
              borderRadius: 14,
              fontSize: '1.02rem',
              fontWeight: 800,
              border: sedeFiltro === s ? '1.5px solid #38bdf8' : '1px solid rgba(255,255,255,0.12)',
              background: sedeFiltro === s ? 'rgba(56, 189, 248, 0.22)' : '#121c32',
              color: sedeFiltro === s ? '#38bdf8' : '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            {s === 'TODAS' ? 'Todas' : s === 'MCBO' ? 'MCBO' : 'Campo Boscán'}
          </button>
        ))}
      </div>

      {/* Filtro de Categoría (scroll horizontal) */}
      <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 6 }}>
        {CAT_FILTERS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFiltro(c.id)}
            style={{
              padding: '10px 18px',
              borderRadius: 999,
              fontSize: '1rem',
              fontWeight: 800,
              whiteSpace: 'nowrap',
              border: catFiltro === c.id ? '1.5px solid #0284c7' : '1px solid rgba(255,255,255,0.12)',
              background: catFiltro === c.id ? '#0284c7' : '#121c32',
              color: catFiltro === c.id ? '#ffffff' : '#cbd5e1',
              cursor: 'pointer',
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Lista de Activos (Filas grandes y legibles) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {activosFiltrados.length === 0 ? (
          <div className="m-card" style={{ textAlign: 'center', padding: 34, color: '#cbd5e1', fontSize: '1.1rem' }}>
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
                style={{ cursor: 'pointer', padding: '20px 18px', gap: 12, borderRadius: 20 }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Icon size={24} color="#38bdf8" style={{ flexShrink: 0 }} />
                    <span style={{ fontFamily: 'monospace', fontWeight: 900, fontSize: '1.42rem', color: '#38bdf8', letterSpacing: '0.01em' }}>
                      {item.codigo}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {item.semaforo && (
                      <span
                        style={{
                          fontSize: '0.92rem',
                          fontWeight: 800,
                          padding: '5px 12px',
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
                        fontSize: '0.92rem',
                        fontWeight: 800,
                        padding: '5px 12px',
                        borderRadius: 999,
                        background: 'rgba(255,255,255,0.1)',
                        color: '#f8fafc',
                      }}
                    >
                      {item.sucursal}
                    </span>
                  </div>
                </div>

                <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#ffffff', lineHeight: 1.3 }}>
                  {item.subtitulo}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: '1.05rem', color: '#e2e8f0', flexWrap: 'wrap', paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                    <User size={18} color="#38bdf8" /> {item.responsable}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: '#cbd5e1' }}>
                    <MapPin size={18} color="#38bdf8" /> {item.departamento}
                  </span>
                </div>
              </div>
            );
          })
        )}
        {activosFiltrados.length > 60 && (
          <div style={{ textAlign: 'center', fontSize: '1rem', color: '#cbd5e1', padding: 10 }}>
            Mostrando 60 de {activosFiltrados.length} activos. Usa el buscador para filtrar.
          </div>
        )}
      </div>

      {renderScannerModal()}
    </div>
  );
}
