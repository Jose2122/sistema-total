import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { supabase } from './supabaseClient';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Upload, FileText, MessageSquare, Paperclip, Clock, CheckCircle2, AlertCircle, ShoppingBag, ChevronDown, X, Landmark, Trash2, Download, Eye, ExternalLink } from 'lucide-react';
import { getSemanaInfo, getSemanaInfoForWeek, safeSupabaseInsert } from './utils/helpers';
import { compressImage } from './utils/compressImage';
import { subirArchivoAVps } from './services/uploadService';
import { obtenerTodosProveedores, invalidarCacheProveedores, asegurarProveedorEnBaseDeDatos } from './services/proveedoresService';
import { consolidarSoportesRequisicion } from './services/requisicionesService';
import './Requisiciones.css';
import './ReportesMaestro.css';

const safeArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  return [];
};

const normalizarDocStr = (str) => {
  if (!str) return '';
  return String(str)
    .toUpperCase()
    .replace(/^(FAC|NC|FACTURA|NOTA\s*DE\s*CREDITO|DOC|ODC)[:\s\-_]*/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .trim();
};

const sonDocsEquivalentes = (d1, d2) => {
  const c1 = normalizarDocStr(d1);
  const c2 = normalizarDocStr(d2);
  if (!c1 || !c2) return false;
  if (c1.length < 2 || c2.length < 2) return false;
  if (c1 === c2) return true;
  const z1 = c1.replace(/^0+/, '');
  const z2 = c2.replace(/^0+/, '');
  if (z1 && z2 && z1 === z2) return true;
  return false;
};

const sonProveedoresCompatibles = (p1, p2) => {
  if (!p1 || !p2) return true;
  const n1 = String(p1).toLowerCase().replace(/[^a-z0-9]/g, '');
  const n2 = String(p2).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!n1 || !n2) return true;
  if (n1 === n2) return true;
  if (n1.length >= 3 && n2.length >= 3 && (n1.includes(n2) || n2.includes(n1))) return true;
  return false;
};

const extraerUrlLimpia = (val) => {
  if (!val) return null;
  let candidate = val;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        candidate = parsed.url || parsed.link || parsed.factura_url || parsed.soporte_url || parsed.archivo_url || null;
      } catch {
        candidate = trimmed;
      }
    } else {
      candidate = trimmed;
    }
  } else if (typeof candidate === 'object') {
    candidate = candidate.url || candidate.link || candidate.factura_url || candidate.soporte_url || candidate.archivo_url || null;
  }

  if (typeof candidate === 'string' && candidate.trim().length > 5) {
    const t = candidate.trim();
    if (t.startsWith('{') && t.endsWith('}')) {
      try {
        const p = JSON.parse(t);
        return p.url || p.link || t;
      } catch {
        return t;
      }
    }
    return t;
  }
  return null;
};

const FormularioAdjuntoToast = ({ 
  cantProcesar, 
  onConfirm, 
  onCancel, 
  item, 
  renglones, 
  requisicionActiva, 
  proveedores, 
  historial = [],
  onPreviewSoporte
}) => {
  const [docNumero, setDocNumero] = useState(item?.doc_numero_actual || '');
  const [docTipo, setDocTipo] = useState(item?.doc_tipo_actual || 'FAC');
  const [fileName, setFileName] = useState('Soporte Compra');
  const [file, setFile] = useState(null);
  const [duplicateUrl, setDuplicateUrl] = useState(null);
  const [loadingCheck] = useState(false);
  const [alertaVisual, setAlertaVisual] = useState('');
  const [subirArchivoNuevo, setSubirArchivoNuevo] = useState(false);

  // Identificar el proveedor actual seleccionado
  const provId = item?.proveedor_seleccionado_id;
  const provObj = (proveedores || []).find(p => String(p.id) === String(provId));
  const provNombre = provObj?.razon_social || provObj?.nombre || item?.proveedor || '';

  // Detección instantánea y precisa sin sobrecargar la base de datos
  useEffect(() => {
    const rawDoc = (docNumero || '').trim();
    const cleanDoc = normalizarDocStr(rawDoc);

    if (!cleanDoc || cleanDoc.length < 2) {
      setDuplicateUrl(null);
      setAlertaVisual('');
      setSubirArchivoNuevo(false);
      return;
    }

    let foundUrl = null;
    let foundSource = '';

    // 1. Búsqueda instantánea en renglones de la requisición activa actual
    if (Array.isArray(renglones)) {
      for (const r of renglones) {
        if (Array.isArray(r.historial_compras)) {
          for (const h of r.historial_compras) {
            const hNum = h.doc_numero || h.factura_num || h.numero_factura || h.odc_numero;
            if (sonDocsEquivalentes(hNum, cleanDoc)) {
              const urlCandidate = extraerUrlLimpia(h.factura_url || h.url || h.soporte_url || h.archivo_url);
              if (urlCandidate) {
                foundUrl = urlCandidate;
                foundSource = 'esta requisición';
                break;
              }
            }
          }
        }
        if (foundUrl) break;
      }
    }

    // 2. Búsqueda en los soportes consolidados de la requisición activa (facturas_url)
    if (!foundUrl && requisicionActiva?.facturas_url) {
      const soportesArr = Array.isArray(requisicionActiva.facturas_url)
        ? requisicionActiva.facturas_url
        : safeArray(requisicionActiva.facturas_url);

      for (const s of soportesArr) {
        let etiqCandidate = '';
        if (typeof s === 'object' && s) etiqCandidate = s.etiqueta || s.name || '';
        else if (typeof s === 'string' && s.trim().startsWith('{')) {
          try { etiqCandidate = JSON.parse(s).etiqueta || ''; } catch { etiqCandidate = ''; }
        }
        const urlCandidate = extraerUrlLimpia(s);
        if (urlCandidate && etiqCandidate && sonDocsEquivalentes(etiqCandidate, cleanDoc)) {
          foundUrl = urlCandidate;
          foundSource = 'esta requisición';
          break;
        }
      }
    }

    // 3. Búsqueda en el historial en memoria de otras requisiciones (filtrando por proveedor compatible)
    if (!foundUrl && Array.isArray(historial)) {
      for (const req of historial) {
        if (req.id === requisicionActiva?.id) continue;
        if (Array.isArray(req.items)) {
          for (const it of req.items) {
            if (Array.isArray(it.historial_compras)) {
              for (const h of it.historial_compras) {
                const hNum = h.doc_numero || h.factura_num || h.numero_factura;
                const hProv = h.proveedor_nombre || h.proveedor || '';
                if (sonDocsEquivalentes(hNum, cleanDoc) && sonProveedoresCompatibles(provNombre, hProv)) {
                  const urlCandidate = extraerUrlLimpia(h.factura_url || h.url || h.soporte_url);
                  if (urlCandidate) {
                    foundUrl = urlCandidate;
                    foundSource = req.correlativo || `Req #${req.id}`;
                    break;
                  }
                }
              }
            }
            if (foundUrl) break;
          }
        }
        if (foundUrl) break;
      }
    }

    if (foundUrl) {
      setDuplicateUrl(foundUrl);
      setAlertaVisual(`✓ Soporte existente detectado (${foundSource}) para ${docTipo} #${rawDoc}${provNombre ? ` (${provNombre})` : ''}.`);
    } else {
      setDuplicateUrl(null);
      setAlertaVisual('');
      setSubirArchivoNuevo(false);
    }
  }, [docNumero, docTipo, renglones, requisicionActiva, provNombre, historial]);

  const abrirVistaPreviaDoc = (e) => {
    e.preventDefault();
    const cleanUrl = extraerUrlLimpia(duplicateUrl);
    if (!cleanUrl) {
      toast.error("No se encontró una URL válida para previsualizar el documento.");
      return;
    }
    const isBase64Img = cleanUrl.startsWith('data:image/');
    const isBase64Pdf = cleanUrl.startsWith('data:application/pdf');
    const lower = cleanUrl.split('?')[0].toLowerCase();
    const isImg = isBase64Img || /\.(jpg|jpeg|png|webp|avif|gif|bmp|svg)($|\?)/i.test(lower);
    const isPdf = isBase64Pdf || /\.pdf($|\?)/i.test(lower);
    const etiquetaDoc = `Soporte: ${docTipo} #${(docNumero || '').trim() || 'Documento'}`;

    if (typeof onPreviewSoporte === 'function') {
      onPreviewSoporte({ url: cleanUrl, etiqueta: etiquetaDoc, isImg, isPdf });
    } else if (!cleanUrl.startsWith('data:')) {
      window.open(cleanUrl, '_blank', 'noopener,noreferrer');
    } else {
      toast("Documento en base64 listo para vincular.", { icon: 'ℹ️' });
    }
  };

  const inputStyle = {
    padding: '8px 12px',
    border: '1px solid #cbd5e1',
    borderRadius: '8px',
    fontSize: '12px',
    width: '100%',
    outline: 'none',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
    backgroundColor: '#f8fafc',
    boxSizing: 'border-box',
    color: '#1e293b'
  };

  const labelStyle = {
    fontSize: '11px',
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginBottom: '4px',
    display: 'block'
  };

  const soporteVinculadoActivo = Boolean(duplicateUrl && !subirArchivoNuevo && !file);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '5px', minWidth: '300px' }}>
      <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: '700', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <FileText size={16} color="#22c55e" />
        Adjuntar Soporte de Compra
      </p>

      {/* Info de la compra */}
      <div style={{ fontSize: '11px', color: '#475569', backgroundColor: '#f1f5f9', padding: '8px 10px', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span><strong>Cant a Procesar:</strong> {cantProcesar}</span>
        {provNombre && <span style={{ color: '#0369a1', fontWeight: '700' }}>🏢 {provNombre}</span>}
      </div>

      {/* Factura / Documento */}
      <div>
        <label style={labelStyle}>Factura # / Documento <span style={{ color: '#ef4444' }}>*</span></label>
        <div style={{ display: 'flex', gap: '8px' }}>
          <select
            value={docTipo}
            onChange={(e) => setDocTipo(e.target.value)}
            style={{ ...inputStyle, width: '70px', padding: '6px' }}
          >
            <option value="FAC">FAC</option>
            <option value="NC">NC</option>
          </select>
          <input
            type="text"
            value={docNumero}
            onChange={(e) => setDocNumero(e.target.value)}
            style={{ ...inputStyle, flex: 1 }}
            placeholder="Número de Factura"
            autoFocus
          />
        </div>
      </div>

      {/* Alerta de duplicado */}
      {loadingCheck && (
        <div style={{ fontSize: '10px', color: '#64748b', fontStyle: 'italic', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Clock size={12} className="animate-spin" /> Verificando soporte de factura en el sistema...
        </div>
      )}
      {alertaVisual && (
        <div style={{
          fontSize: '11px',
          color: '#15803d',
          backgroundColor: '#f0fdf4',
          border: '1px solid #bbf7d0',
          padding: '8px 10px',
          borderRadius: '8px',
          fontWeight: 'bold',
          lineHeight: '1.3'
        }}>
          <div>{alertaVisual}</div>
          {duplicateUrl && (
            <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <a 
                href={typeof duplicateUrl === 'string' && duplicateUrl.startsWith('data:') ? '#' : duplicateUrl} 
                onClick={abrirVistaPreviaDoc}
                style={{ fontSize: '11px', color: '#0284c7', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer', fontWeight: '700' }}
              >
                <Paperclip size={13} /> Ver documento existente enlazado
              </a>
              {!subirArchivoNuevo ? (
                <button
                  type="button"
                  onClick={() => setSubirArchivoNuevo(true)}
                  style={{
                    alignSelf: 'flex-start',
                    marginTop: '2px',
                    fontSize: '10px',
                    color: '#475569',
                    backgroundColor: '#e2e8f0',
                    border: 'none',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontWeight: '600'
                  }}
                >
                  📁 Subir un documento diferente en su lugar
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setSubirArchivoNuevo(false); setFile(null); }}
                  style={{
                    alignSelf: 'flex-start',
                    marginTop: '2px',
                    fontSize: '10px',
                    color: '#0369a1',
                    backgroundColor: '#e0f2fe',
                    border: 'none',
                    padding: '3px 8px',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontWeight: '700'
                  }}
                >
                  ↩️ Volver a usar documento existente detectado
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Adjuntar Soporte File Input */}
      {(!duplicateUrl || subirArchivoNuevo) ? (
        <>
          <div>
            <label style={labelStyle}>
              {subirArchivoNuevo ? 'Seleccionar archivo de reemplazo' : 'Adjuntar Soporte'} <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="file"
              accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  const selectedFile = e.target.files[0];
                  if (selectedFile.size > 5 * 1024 * 1024) {
                    toast.error("El archivo supera el límite de 5MB. Por favor, redúzcalo antes de subirlo.");
                    e.target.value = '';
                    setFile(null);
                    return;
                  }
                  setFile(selectedFile);
                  const cleanName = selectedFile.name.split('.')[0];
                  setFileName(cleanName);
                }
              }}
              style={{ ...inputStyle, padding: '6px', cursor: 'pointer', backgroundColor: 'white' }}
            />
          </div>

          <div>
            <label style={labelStyle}>Nombre del Documento <span style={{ color: '#ef4444' }}>*</span></label>
            <input
              type="text"
              value={fileName}
              onChange={(e) => setFileName(e.target.value)}
              style={inputStyle}
              placeholder="Ej: Factura Compra, Recibo..."
            />
          </div>
        </>
      ) : (
        <div style={{
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          padding: '8px 10px',
          borderRadius: '8px',
          fontSize: '11px',
          color: '#065f46',
          display: 'flex',
          alignItems: 'center',
          gap: '6px'
        }}>
          <CheckCircle2 size={16} color="#10b981" />
          <span>Soporte vinculado. Haga clic en <strong>CONFIRMAR</strong> para registrar.</span>
        </div>
      )}

      {/* Acciones */}
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
        <button
          onClick={() => {
            if (!docNumero.trim()) {
              toast.error('Debe ingresar el número de factura/documento.');
              return;
            }
            if (!soporteVinculadoActivo && !file) {
              toast.error('Debe adjuntar el documento de soporte o vincular el detectado.');
              return;
            }
            if (!soporteVinculadoActivo && !fileName.trim()) {
              toast.error('Debe ingresar un nombre para el soporte.');
              return;
            }
            onConfirm({
              file: soporteVinculadoActivo ? null : file,
              fileName: soporteVinculadoActivo ? (fileName.trim() || 'Soporte Factura') : fileName.trim(),
              docNumero: docNumero.trim(),
              docTipo,
              duplicateUrl: soporteVinculadoActivo ? duplicateUrl : null
            });
          }}
          style={{
            padding: '6px 14px',
            backgroundColor: '#22c55e',
            color: 'white',
            border: 'none',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '0.75rem',
            fontWeight: 'bold',
            boxShadow: '0 2px 4px rgba(34, 197, 94, 0.2)'
          }}
        >
          CONFIRMAR
        </button>
        <button
          onClick={onCancel}
          style={{
            padding: '6px 12px',
            backgroundColor: '#f1f5f9',
            color: '#64748b',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            cursor: 'pointer',
            fontSize: '0.75rem',
            fontWeight: '600'
          }}
        >
          CANCELAR
        </button>
      </div>
    </div>
  );
};

const Compras = () => {
  const [historial, setHistorial] = useState([]);
  const [editandoId, setEditandoId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [hayMasAntiguas, setHayMasAntiguas] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [buscandoEnBD, setBuscandoEnBD] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [expandirHistorial, setExpandirHistorial] = useState({}); // { itemID: boolean }
  const [editandoObs, setEditandoObs] = useState(false);
  const [obsTemporal, setObsTemporal] = useState('');
  const inputRefs = React.useRef({}); // { itemId: { doc_numero, proveedor, cant, pu, save } }

  // --- FILTROS ---
  const [busqueda, setBusqueda] = useState('');
  const [filtroGerencia, setFiltroGerencia] = useState('Todos');
  const [filtroStatusCompra, setFiltroStatusCompra] = useState('Todos');
  const [filtroCategoria, setFiltroCategoria] = useState('Todos');
  const [filtroCentroCosto, setFiltroCentroCosto] = useState('Todos');
  const [filtroSemana, setFiltroSemana] = useState('Actual'); // 'Actual' (Semana Actual por defecto), 'Todas', 'RangoFechas' o key de semana
  const [fechaInicioHistorico, setFechaInicioHistorico] = useState('');
  const [fechaFinHistorico, setFechaFinHistorico] = useState('');
  const [cargandoHistoricoServidor, setCargandoHistoricoServidor] = useState(false);
  const [proveedores, setProveedores] = useState([]);
  const [filtroCatProvOdc, setFiltroCatProvOdc] = useState('TODAS');

  const categoriasProveedoresOdc = useMemo(() => {
    const setCat = new Set();
    (proveedores || []).forEach(p => {
      const c = p.categoria || p.categoria_proveedor || p.rubro;
      if (Array.isArray(c)) {
        c.forEach(x => { if (x) setCat.add(String(x).toUpperCase().trim()); });
      } else if (typeof c === 'string') {
        try {
          const parsed = JSON.parse(c);
          if (Array.isArray(parsed)) {
            parsed.forEach(x => { if (x) setCat.add(String(x).toUpperCase().trim()); });
          } else if (c.trim()) {
            setCat.add(c.toUpperCase().trim());
          }
        } catch {
          if (c.trim()) setCat.add(c.toUpperCase().trim());
        }
      }
    });

    const base = ["SERVICIO", "REPUESTO", "ALIMENTACIÓN", "TECNOLOGÍA", "PAPELERÍA", "LIMPIEZA", "MANTENIMIENTO", "FERRETERÍA", "CONSUMIBLE", "EQUIPO", "TRANSPORTE", "OTROS"];
    base.forEach(b => setCat.add(b));
    return Array.from(setCat).sort();
  }, [proveedores]);

  const proveedoresOdcFiltrados = useMemo(() => {
    if (!filtroCatProvOdc || filtroCatProvOdc === 'TODAS') {
      return proveedores;
    }
    const filtroUpper = filtroCatProvOdc.toUpperCase().trim();
    return proveedores.filter(p => {
      const c = p.categoria || p.categoria_proveedor || p.rubro;
      if (Array.isArray(c)) {
        return c.some(x => String(x).toUpperCase().trim() === filtroUpper);
      }
      if (typeof c === 'string') {
        try {
          const parsed = JSON.parse(c);
          if (Array.isArray(parsed)) {
            return parsed.some(x => String(x).toUpperCase().trim() === filtroUpper);
          }
        } catch {
          // ignore
        }
        return c.toUpperCase().includes(filtroUpper);
      }
      return false;
    });
  }, [proveedores, filtroCatProvOdc]);

  // --- ESTADOS DE CONTROL DE FONDOS EN TIEMPO REAL ---
  const [presupuestoAsignado, setPresupuestoAsignado] = useState(0);
  const [historialPresupuesto, setHistorialPresupuesto] = useState([]);
  const [showModalPresupuesto, setShowModalPresupuesto] = useState(false);
  const [nuevoMontoFondo, setNuevoMontoFondo] = useState('');
  const [conceptoFondo, setConceptoFondo] = useState('');
  const [guardandoFondo, setGuardandoFondo] = useState(false);

  // --- ESTADOS PARA COMPARATIVA DE PRECIOS Y SUGERENCIA DE PROVEEDOR ---
  const [showComparativaModal, setShowComparativaModal] = useState(false);
  const [itemParaComparar, setItemParaComparar] = useState(null);
  const [historialPreciosProducto, setHistorialPreciosProducto] = useState([]);

  // --- CÁLCULO DE SEMANA ACTUAL Y DISPONIBLES ---
  const semanaActualObj = useMemo(() => getSemanaInfo(new Date()), []);

  const semanasDisponibles = useMemo(() => {
    const map = new Map();
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentWeekNum = semanaActualObj?.weekNum || 38;

    // 1. Generar todas las semanas del año actual desde la semana 1 hasta la semana actual (e.g. SEM 38 a SEM 1)
    // Garantiza que SEM 28, SEM 27 y todas las semanas del año estén SIEMPRE disponibles en el selector
    for (let w = currentWeekNum; w >= 1; w--) {
      const sObj = getSemanaInfoForWeek(w, currentYear);
      if (sObj) map.set(sObj.key, sObj);
    }

    // 2. Agregar cualquier semana de años anteriores o extra presente en el historial
    (historial || []).forEach(req => {
      if (req.semanaInfo) map.set(req.semanaInfo.key, req.semanaInfo);
      if (req.semanaEmisionInfo) map.set(req.semanaEmisionInfo.key, req.semanaEmisionInfo);
      if (req.semanaAprobacionInfo) map.set(req.semanaAprobacionInfo.key, req.semanaAprobacionInfo);
    });

    return Array.from(map.values()).sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return b.weekNum - a.weekNum;
    });
  }, [historial, semanaActualObj]);

  const categoriasProveedores = useMemo(() => {
    const cats = new Set();
    proveedores.forEach(p => {
      if (p.categoria) {
        const pCats = String(p.categoria).split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
        pCats.forEach(c => cats.add(c));
      }
    });
    return Array.from(cats).sort();
  }, [proveedores]);

  const categoriasUnicas = useMemo(() => {
    const cats = new Set();
    (historial || []).forEach(req => {
      safeArray(req?.items).forEach(it => { if (it && it.categoria) cats.add(it.categoria); });
    });
    return ['Todos', ...Array.from(cats).sort()];
  }, [historial]);

  const centrosCostoUnicos = useMemo(() => {
    const ccs = new Set(historial.map(r => r.centro_costo).filter(Boolean));
    return ['Todos', ...Array.from(ccs).sort()];
  }, [historial]);

  const gerenciasUnicas = useMemo(() => {
    const gs = new Set(historial.map(r => r.gerencia).filter(Boolean));
    return ['Todos', ...Array.from(gs).sort()];
  }, [historial]);

  // --- ESTADOS DEL FORMULARIO (PARA PROCESAMIENTO) ---
  const [requisicionActiva, setRequisicionActiva] = useState(null);
  const [renglones, setRenglones] = useState([]);
  const [facturasUrls, setFacturasUrls] = useState([]);
  const [showJustificacionModal, setShowJustificacionModal] = useState(false);
  const [itemParaJustificar, setItemParaJustificar] = useState(null);
  const [motivoRetraso, setMotivoRetraso] = useState('');
  const [comentarioRetraso, setComentarioRetraso] = useState('');
  const [expandirSoportes, setExpandirSoportes] = useState(false);
  const [soportePreview, setSoportePreview] = useState(null);
  const [preciosReferencia, setPreciosReferencia] = useState({}); // { descripcion: ultimoPrecio }
  
  // --- ANULACIÓN DE FILA ---
  const [showAnulacionModal, setShowAnulacionModal] = useState(false);
  const [itemParaAnular, setItemParaAnular] = useState(null);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [comentarioAnulacion, setComentarioAnulacion] = useState('');

  // --- SLA & POSTERGACIÓN ---
  const [showPostergarModal, setShowPostergarModal] = useState(false);
  const [motivoPostergacion, setMotivoPostergacion] = useState('');
  const [motivoCategoria, setMotivoCategoria] = useState('');
  const [comentarioPostergacion, setComentarioPostergacion] = useState('');

  // --- ASIGNACIÓN DE COMPRAS ---
  const [analistas, setAnalistas] = useState([]);
  const [filtroAnalista, setFiltroAnalista] = useState('Todos');
  const [verSoloMisAsignadas, setVerSoloMisAsignadas] = useState(true);
  const [loadingAsignacion, setLoadingAsignacion] = useState(false);
  const [zuleikaPerfil, setZuleikaPerfil] = useState(null);

  // --- ESTADOS PARA ÓRDENES DE COMPRA (ODC) ---
  const [showOdcModal, setShowOdcModal] = useState(false);
  const [destinosDespacho, setDestinosDespacho] = useState([]);
  const [showNuevoDestinoModal, setShowNuevoDestinoModal] = useState(false);
  const [nuevoDestinoForm, setNuevoDestinoForm] = useState({ nombre: '', direccion: '', contacto_nombre: '', contacto_telefono: '' });
  const [guardandoOdc, setGuardandoOdc] = useState(false);
  const guardandoOdcRef = useRef(false);
  const [odcForm, setOdcForm] = useState({
    proveedor_id: '',
    tipo_pago: 'CONTADO',
    dias_credito: 0,
    cotizacion_ref: '',
    fecha_cotizacion: new Date().toISOString().split('T')[0],
    fecha_despacho: new Date().toISOString().split('T')[0],
    despachar_a_id: '',
    despachar_a_direccion: '',
    pasa_por_almacen: true,
    terminos_condiciones: 'Precios incluyen entrega en el sitio de destino especificado. Mercancía sujeta a inspección de calidad y conteo físico.',
    observaciones: '',
    moneda: '$/$',
    moneda_custom: '',
    tasa_bcv: 1,
    aplica_iva: true,
    items: []
  });

  const cargarDestinosDespacho = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('destinos_despacho_predeterminados')
        .select('*')
        .order('es_predeterminado', { ascending: false });
      if (!error && data) {
        setDestinosDespacho(data);
      }
    } catch (err) {
      console.warn("Tabla destinos_despacho_predeterminados no disponible:", err.message);
    }
  }, []);

  const abrirModalOdc = () => {
    const seleccionados = renglones.filter(r => r.selectedForOdc && !r.anulado);
    const aProcesar = seleccionados.length > 0
      ? seleccionados
      : renglones.filter(r => !r.anulado && (r.cantidad_pendiente > 0 || r.compra_actual_cant > 0));

    if (aProcesar.length === 0) {
      toast.error("Seleccione al menos un renglón pendiente para generar la Órden de Compra.");
      return;
    }

    const provIdItem = aProcesar.find(r => r.proveedor_seleccionado_id)?.proveedor_seleccionado_id;
    const provMatch = proveedores.find(p => p.id === provIdItem || String(p.id) === String(provIdItem));
    const defaultDestino = destinosDespacho.find(d => d.es_predeterminado) || destinosDespacho[0];

    const odcItemsInic = aProcesar.map(r => {
      const cantPedida = parseFloat(r.cantidad_pedida !== undefined ? r.cantidad_pedida : (r.cant_aprobada || r.cantidad || r.cant || 0));
      const cantPendiente = parseFloat(r.cantidad_pendiente !== undefined ? r.cantidad_pendiente : cantPedida);
      const cantMax = cantPendiente > 0 ? cantPendiente : (cantPedida > 0 ? cantPedida : 1);
      const cantInic = r.compra_actual_cant > 0 ? Math.min(parseFloat(r.compra_actual_cant), cantMax) : cantMax;

      return {
        id: r.id,
        descripcion: r.descripcion,
        uni: r.uni || r.unidad || 'UND',
        cant_pedida: cantPedida,
        cant_pendiente: cantPendiente,
        cant_max: cantMax,
        cant_odc: cantInic,
        pu_odc: r.compra_actual_pu > 0 ? r.compra_actual_pu : (r.pu || 0),
        total_odc: cantInic * (r.compra_actual_pu > 0 ? r.compra_actual_pu : (r.pu || 0)),
        incluido: true
      };
    });

    let defaultCtaStr = '';
    if (provMatch?.cuentas_bancarias) {
      let ctas = [];
      if (Array.isArray(provMatch.cuentas_bancarias)) ctas = provMatch.cuentas_bancarias;
      else if (typeof provMatch.cuentas_bancarias === 'string') {
        try { ctas = JSON.parse(provMatch.cuentas_bancarias); } catch { ctas = []; }
      }
      if (ctas.length > 0) {
        const c0 = ctas[0];
        defaultCtaStr = `${c0.banco || 'Banco'} (${c0.moneda || 'USD'}) - N° Cuenta: ${c0.nro_cuenta || 'N/A'} - Titular: ${c0.titular || 'N/A'} (${c0.rif || 'N/A'}) ${c0.tipo_cuenta ? `[${c0.tipo_cuenta}]` : ''}`;
      }
    }

    setOdcForm({
      requisicion_id: requisicionActiva?.id || null,
      requisicion_correlativo: requisicionActiva?.correlativo_req || requisicionActiva?.correlativo || null,
      proveedor_id: provMatch ? provMatch.id : '',
      cuenta_bancaria_proveedor: defaultCtaStr,
      tipo_pago: provMatch?.condicion_pago_defecto || 'CONTADO',
      dias_credito: provMatch?.dias_credito_habituales || provMatch?.dias_credito || 0,
      cotizacion_ref: '',
      fecha_cotizacion: new Date().toISOString().split('T')[0],
      fecha_despacho: new Date().toISOString().split('T')[0],
      despachar_a_id: defaultDestino ? defaultDestino.id : '',
      despachar_a_direccion: defaultDestino ? (defaultDestino.direccion && defaultDestino.direccion !== 'null' ? `${defaultDestino.nombre} - ${defaultDestino.direccion}` : defaultDestino.nombre) : '',
      pasa_por_almacen: true,
      terminos_condiciones: 'Precios incluyen entrega en el sitio de destino especificado. Mercancía sujeta a inspección de calidad y conteo físico.',
      observaciones: '',
      moneda: '$/$',
      moneda_custom: '',
      tasa_bcv: 1,
      aplica_iva: true,
      items: odcItemsInic
    });

    setShowOdcModal(true);
  };

  const guardarNuevoDestino = async () => {
    if (!nuevoDestinoForm.nombre || !nuevoDestinoForm.direccion) {
      return toast.error("Ingrese el nombre y la dirección del destino.");
    }
    try {
      const { data, error } = await supabase.from('destinos_despacho_predeterminados').insert([{
        nombre: nuevoDestinoForm.nombre.trim(),
        direccion: nuevoDestinoForm.direccion.trim(),
        contacto_nombre: nuevoDestinoForm.contacto_nombre?.trim() || null,
        contacto_telefono: nuevoDestinoForm.contacto_telefono?.trim() || null
      }]).select().single();
      if (error) throw error;
      toast.success("Nuevo destino guardado.");
      setDestinosDespacho(prev => [...prev, data]);
      setOdcForm(prev => ({
        ...prev,
        despachar_a_id: data.id,
        despachar_a_direccion: data.direccion && data.direccion !== 'null' ? `${data.nombre} - ${data.direccion}` : data.nombre
      }));
      setShowNuevoDestinoModal(false);
      setNuevoDestinoForm({ nombre: '', direccion: '', contacto_nombre: '', contacto_telefono: '' });
    } catch (err) {
      toast.error("Error al guardar destino: " + err.message);
    }
  };

  const eliminarDestino = async (destinoId) => {
    if (!destinoId) return;
    const dest = destinosDespacho.find(d => String(d.id) === String(destinoId));
    if (!dest) return;
    if (!window.confirm(`¿Está seguro de eliminar el destino de despacho "${dest.nombre}"?`)) return;

    try {
      const { error } = await supabase
        .from('destinos_despacho_predeterminados')
        .delete()
        .eq('id', destinoId);
      if (error) throw error;
      toast.success("Destino de despacho eliminado.");
      setDestinosDespacho(prev => prev.filter(d => String(d.id) !== String(destinoId)));
      if (String(odcForm.despachar_a_id) === String(destinoId)) {
        setOdcForm(prev => ({
          ...prev,
          despachar_a_id: '',
          despachar_a_direccion: ''
        }));
      }
    } catch (err) {
      toast.error("Error al eliminar destino: " + err.message);
    }
  };

  const guardarOrdenCompra = async () => {
    if (guardandoOdcRef.current || guardandoOdc) return;

    if (!odcForm.proveedor_id) {
      toast.error("Debe seleccionar un Proveedor para la Órden de Compra.");
      return;
    }
    if (!odcForm.fecha_cotizacion) {
      toast.error("Debe ingresar la Fecha de Cotización del Proveedor.");
      return;
    }
    if (!odcForm.fecha_despacho) {
      toast.error("Debe ingresar la Fecha Estimada de Despacho.");
      return;
    }
    if (odcForm.tipo_pago === 'CREDITO') {
      const dias = parseInt(odcForm.dias_credito, 10);
      if (isNaN(dias) || dias <= 0) {
        toast.error("Para compras a Crédito, debe ingresar los Días de Crédito (mayor a 0).");
        return;
      }
    }
    if (!odcForm.items || odcForm.items.length === 0) {
      toast.error("No hay renglones incluidos en la Órden de Compra.");
      return;
    }

    guardandoOdcRef.current = true;
    setGuardandoOdc(true);
    try {
      const currentYear = new Date().getFullYear();
      const prefix = `ODC-${currentYear}-`;
      const { data: odcExistentes } = await supabase
        .from('ordenes_compra')
        .select('numero_odc')
        .like('numero_odc', `${prefix}%`)
        .order('numero_odc', { ascending: false })
        .limit(1);

      let nextNum = 1;
      if (odcExistentes && odcExistentes.length > 0 && odcExistentes[0].numero_odc) {
        const parts = odcExistentes[0].numero_odc.split('-');
        if (parts.length === 3) {
          const lastNum = parseInt(parts[2], 10);
          if (!isNaN(lastNum)) nextNum = lastNum + 1;
        }
      }
      const numero_odc = `${prefix}${String(nextNum).padStart(6, '0')}`;

      const itemsIncluidos = odcForm.items.filter(it => it.incluido !== false && parseFloat(it.cant_odc) > 0);
      if (itemsIncluidos.length === 0) {
        toast.error("Debe seleccionar e incluir al menos un producto con cantidad mayor a 0.");
        setGuardandoOdc(false);
        return;
      }

      // Validar que la cantidad de ningún producto supere la solicitada en la requisición
      for (const it of itemsIncluidos) {
        const maxPermitida = parseFloat(it.cant_max || it.cant_pendiente || it.cant_pedida || 0);
        const cantIngresada = parseFloat(it.cant_odc || 0);
        if (maxPermitida > 0 && cantIngresada > maxPermitida) {
          toast.error(`La cantidad para "${it.descripcion}" (${cantIngresada}) no puede ser mayor a la solicitada (${maxPermitida} ${it.uni || 'UND'}).`);
          setGuardandoOdc(false);
          return;
        }
      }

      const subtotalVal = itemsIncluidos.reduce((acc, it) => acc + ((parseFloat(it.cant_odc) || 0) * (parseFloat(it.pu_odc) || 0)), 0);
      const ivaVal = odcForm.aplica_iva ? subtotalVal * 0.16 : 0;
      const totalVal = subtotalVal + ivaVal;

      let fechaVenc = null;
      if (odcForm.tipo_pago === 'CREDITO') {
        const d = new Date();
        d.setDate(d.getDate() + (parseInt(odcForm.dias_credito) || 0));
        fechaVenc = d.toISOString().split('T')[0];
      }

      const prov = proveedores.find(p => String(p.id) === String(odcForm.proveedor_id)) ||
                   proveedores.find(p => p.rif && odcForm.proveedor_rif && p.rif.trim().toUpperCase() === odcForm.proveedor_rif.trim().toUpperCase()) ||
                   { id: odcForm.proveedor_id, razon_social: odcForm.proveedor_nombre, rif: odcForm.proveedor_rif };
      const itemPasaAlmacen = odcForm.pasa_por_almacen !== false;

      // Garantizar clave foránea válida en la tabla proveedores de PostgreSQL
      const realProveedorDbId = await asegurarProveedorEnBaseDeDatos(prov);

      const baseOdcPayload = {
        numero_odc,
        requisicion_id: odcForm.requisicion_id || requisicionActiva?.id || null,
        proveedor_id: realProveedorDbId ? Number(realProveedorDbId) : null,
        proveedor_nombre: prov?.razon_social || prov?.nombre || odcForm.proveedor_nombre || null,
        proveedor_rif: prov?.rif || prov?.rif_nit || odcForm.proveedor_rif || null,
        proveedor_contacto: prov?.persona_contacto || prov?.contacto_nombre || null,
        proveedor_telefono: prov?.telefono || prov?.contacto_telefono || null,
        proveedor_ciudad: prov?.ciudad || prov?.localizacion || null,
        proveedor_direccion: prov?.direccion || null,
        cotizacion_ref: odcForm.cotizacion_ref || null,
        fecha_cotizacion: odcForm.fecha_cotizacion || null,
        fecha_despacho: odcForm.fecha_despacho || odcForm.fecha_cotizacion || new Date().toISOString().split('T')[0],
        tipo_pago: odcForm.tipo_pago,
        dias_credito: odcForm.tipo_pago === 'CREDITO' ? (parseInt(odcForm.dias_credito) || 0) : 0,
        fecha_vencimiento_credito: fechaVenc,
        despachar_a_id: odcForm.despachar_a_id || null,
        despachar_a_direccion: odcForm.despachar_a_direccion || 'Galpones Riese - Av. Los Haticos',
        destino_despacho: odcForm.despachar_a_direccion || 'Galpones Riese - Av. Los Haticos',
        pasa_por_almacen: itemPasaAlmacen,
        datos_bancarios: odcForm.cuenta_bancaria_proveedor || null,
        cuenta_bancaria: odcForm.cuenta_bancaria_proveedor || null,
        terminos_condiciones: odcForm.terminos_condiciones || 'Precios incluyen entrega en el sitio de destino especificado. Mercancía sujeta a inspección de calidad y conteo físico.',
        observaciones: odcForm.observaciones || null,
        subtotal: subtotalVal,
        iva_porcentaje: odcForm.aplica_iva ? 16 : 0,
        iva_monto: ivaVal,
        total: totalVal,
        total_general: totalVal,
        moneda: odcForm.moneda === 'OTRA' 
          ? (odcForm.moneda_custom?.trim().toUpperCase() || 'OTRA') 
          : (['USD', '$/$'].includes(odcForm.moneda) ? '$/$' : (['BS', 'VES', 'Bs/$', 'BS/$', '$ / BS'].includes(odcForm.moneda) ? 'Bs/$' : (odcForm.moneda || '$/$'))),
        tasa_bcv: 1,
        elaborado_por_id: currentUser?.id || null,
        elaborado_por_nombre: `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Comprador',
        revisado_por_nombre: 'Ricardo Herrera',
        aprobado_por_nombre: 'Carlos Vega',
        carlos_firma_digital_activa: false,
        status_pago: 'PENDIENTE',
        estado_aprobacion_precio: 'pendiente',
        prioridad_pago: null,
        motivo_rechazo_compras: null
      };

      const { data: odcInsertData, error: errOdc } = await safeSupabaseInsert(supabase, 'ordenes_compra', baseOdcPayload);
      const odcCreada = Array.isArray(odcInsertData) ? odcInsertData[0] : odcInsertData;

      if (errOdc || !odcCreada) throw (errOdc || new Error("No se pudo crear el registro de Orden de Compra."));

      if (odcCreada?.id) {
        localStorage.setItem(`odc_pasa_almacen_${odcCreada.id}`, itemPasaAlmacen ? 'true' : 'false');
      }
      if (numero_odc) {
        localStorage.setItem(`odc_pasa_almacen_${numero_odc}`, itemPasaAlmacen ? 'true' : 'false');
      }

      const itemsPayload = itemsIncluidos.map(it => {
        const montoFila = (parseFloat(it.cant_odc) || 0) * (parseFloat(it.pu_odc) || 0);
        return {
          orden_compra_id: odcCreada.id,
          requisicion_item_id: String(it.id),
          descripcion: it.descripcion,
          unidad: it.uni || 'UND',
          cantidad: parseFloat(it.cant_odc) || 0,
          precio_unitario: parseFloat(it.pu_odc) || 0,
          subtotal: montoFila,
          total_fila: montoFila
        };
      });

      const { error: errItems } = await supabase
        .from('ordenes_compra_items')
        .insert(itemsPayload);

      if (errItems) throw errItems;

      if (!Array.isArray(renglones) || renglones.length === 0) {
        throw new Error("No hay renglones cargados en la requisición activa.");
      }

      const renglonesActualizados = renglones.map(r => {
        const itemOdc = odcForm.items.find(it => String(it.id) === String(r.id));
        if (itemOdc) {
          const nuevaOdcTraza = {
            fecha: new Date().toISOString(),
            tipo: 'ODC',
            odc_numero: numero_odc,
            odc_id: odcCreada.id,
            proveedor_id: odcForm.proveedor_id,
            proveedor_nombre: prov?.razon_social || 'Proveedor',
            cant: itemOdc.cant_odc,
            pu: itemOdc.pu_odc,
            doc_tipo: 'ODC',
            doc_numero: numero_odc,
            metodo_pago: odcForm.tipo_pago,
            usuario_nombre: `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim(),
            pasa_por_almacen: itemPasaAlmacen,
            estatus_almacen: itemPasaAlmacen ? 'Por_Clasificar_Almacen' : 'no_aplica',
            ubicacion_almacen: itemPasaAlmacen ? null : 'ENTREGA DIRECTA (Sin paso por almacén)'
          };
          return {
            ...r,
            selectedForOdc: false,
            pasa_por_almacen: itemPasaAlmacen,
            estatus_almacen: itemPasaAlmacen ? (r.estatus_almacen || 'Por_Clasificar_Almacen') : 'no_aplica',
            historial_compras: [...(r.historial_compras || []), nuevaOdcTraza]
          };
        }
        return r;
      });

      if (!renglonesActualizados || renglonesActualizados.length === 0) {
        throw new Error("Error inesperado: los renglones procesados resultaron vacíos.");
      }

      const nuevoStatus = renglonesActualizados.every(r => (parseFloat(r.cantidad_pendiente) || 0) <= 0 || r.anulado) 
        ? 'COMPLETADA' 
        : 'EN_PROCESO';

      await supabase.from('requisiciones')
        .update({ 
          items: renglonesActualizados,
          status_compra: nuevoStatus
        })
        .eq('id', requisicionActiva.id);

      localStorage.setItem(`odc_pasa_almacen_${odcCreada.id}`, String(itemPasaAlmacen));
      localStorage.setItem(`odc_pasa_almacen_${numero_odc}`, String(itemPasaAlmacen));

      setRequisicionActiva(prev => prev ? { ...prev, items: renglonesActualizados, status_compra: nuevoStatus } : prev);
      setRenglones(renglonesActualizados);
      setHistorial(prev => prev.map(h => h.id === requisicionActiva.id ? {
        ...h,
        items: renglonesActualizados,
        detalles: renglonesActualizados,
        status_compra: nuevoStatus
      } : h));
      setShowOdcModal(false);

      toast.success(`🎉 Órden de Compra ${numero_odc} emitida con éxito.`);
    } catch (err) {
      console.error("Error al generar ODC:", err);
      toast.error("Error al guardar la Órden de Compra: " + err.message);
    } finally {
      guardandoOdcRef.current = false;
      setGuardandoOdc(false);
    }
  };

  const proveedoresFiltradosPorFila = (f) => {
    if (!f.categoria_proveedor) return proveedores;
    const catFiltro = f.categoria_proveedor.toUpperCase().trim();
    return proveedores.filter(p => {
      // Siempre incluir el proveedor actualmente seleccionado en la fila para que no se desmarque
      if (f.proveedor_seleccionado_id && String(p.id) === String(f.proveedor_seleccionado_id)) return true;
      if (!p.categoria) return false;
      const pCats = String(p.categoria).split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
      return pCats.some(c => c === catFiltro || c.includes(catFiltro) || catFiltro.includes(c));
    });
  };

  // --- ROLES & PERMISOS COMPUTADOS ---
  const rolUpperFinal = (currentUser?.rol || '').toUpperCase();
  const deptoUpperFinal = (currentUser?.departamento || '').toUpperCase();
  const emailLowerFinal = (currentUser?.correo || '').toLowerCase().trim();
  const esZuleika = emailLowerFinal === 'larazuleika9@gmail.com';

  const esDeCompras = deptoUpperFinal.includes('COMPRAS') ||
    deptoUpperFinal.includes('ADMINISTRACIÓN') ||
    !!currentUser?.esAdminReal ||
    rolUpperFinal === 'GERENTE GENERAL' ||
    rolUpperFinal === 'ADMIN' ||
    esZuleika;

  const esGerenteDeCompras = 
    (rolUpperFinal === 'GERENTE' && deptoUpperFinal.includes('COMPRAS')) ||
    (currentUser?.nombre === 'Ricardo' && currentUser?.apellido === 'Herrera') ||
    !!currentUser?.esAdminReal ||
    rolUpperFinal === 'GERENTE GENERAL' ||
    rolUpperFinal === 'ADMIN' ||
    esZuleika;

  const obtenerSesionUsuario = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.user?.email) {
      const email = session.user.email.toLowerCase();
      const { data: perfil } = await supabase
        .from('perfiles')
        .select('*')
        .eq('correo', session.user.email)
        .single();

      if (perfil) {
        const esAdminReal = email === 'jcontreras.totalclean@gmail.com' || 
          email === 'cvega.totalclean@gmail.com' || 
          email === 'cvega@totalclean.com' || 
          email === 'karincmm1@gmail.com';
        setCurrentUser({ ...perfil, correo: email, esAdminReal });
      }
    }
  }, []);

  const mapearRequisicionCompras = useCallback((db, zProfile) => {
    const itemsArr = safeArray(db.items);
    const facturasConsolidadas = consolidarSoportesRequisicion(db.facturas_url, itemsArr);
    const esCcTigre = (db.centro_costo || '').toLowerCase().includes('tigre');
    const fechaEmisionRef = db.fecha_emision || db.created_at;
    const fechaAprobRef = db.f_aprobacion_general || db.fecha_aprobacion_general || db.f_aprobacion_area;
    const semanaEmisionInfo = fechaEmisionRef ? getSemanaInfo(fechaEmisionRef) : null;
    const semanaAprobacionInfo = fechaAprobRef ? getSemanaInfo(fechaAprobRef) : null;
    const semanaInfo = semanaEmisionInfo || semanaAprobacionInfo || getSemanaInfo(fechaAprobRef || fechaEmisionRef);
    return {
      ...db,
      correlativo: db.correlativo_req || `REQ-${db.id}`,
      total: db.total_bs || 0,
      items: itemsArr,
      detalles: itemsArr,
      facturas_url: facturasConsolidadas,
      fecha: db.fecha_emision ? String(db.fecha_emision).split('T')[0] : '',
      semanaInfo,
      semanaEmisionInfo,
      semanaAprobacionInfo,
      ...(esCcTigre && zProfile ? {
        asignado_a: zProfile.id,
        asignado_nombre: `${zProfile.nombre} ${zProfile.apellido}`
      } : {})
    };
  }, []);

  const cargarRequisicionesAprobadas = useCallback(async () => {
    setLoading(true);
    try {
      let zProfile = zuleikaPerfil;
      if (!zProfile) {
        const { data: zData } = await supabase
          .from('perfiles')
          .select('id, nombre, apellido')
          .ilike('correo', 'larazuleika9@gmail.com')
          .single();
        if (zData) {
          zProfile = zData;
          setZuleikaPerfil(zData);
        }
      }

      const COMPRAS_LIST_COLUMNS = 'id, correlativo_req, origen, solicitante, centro_costo, status_compra, prioridad, total_bs, items, fecha_emision, created_at, justificacion, fecha_requerida, gerencia, estado_aprobacion, observaciones, observaciones_direccion, id_referencia_proyecto, user_id, f_aprobacion_proyecto, n_aprobacion_proyecto, f_aprobacion_area, n_aprobacion_area, f_aprobacion_general, fecha_aprobacion_general, n_aprobacion_general, f_culminacion_compras, f_inicio_compras, fecha_limite_compra, is_pausada, motivo_postergacion, con_iva, asignado_a, asignado_nombre, comprador_asignado, leido_compras_at';

      const { data: allData, error } = await supabase
        .from('requisiciones')
        .select(COMPRAS_LIST_COLUMNS)
        .neq('correlativo_req', 'SYS-PROVEEDORES-CENTRAL')
        .eq('estado_aprobacion', 'aprobado_final')
        .order('fecha_emision', { ascending: false })
        .range(0, 499);

      if (error) throw error;
      setHayMasAntiguas((allData || []).length === 500);
      setHistorial((allData || []).map(db => mapearRequisicionCompras(db, zProfile)));
    } catch (err) {
      console.error("Error cargando compras:", err.message);
    } finally {
      setLoading(false);
    }
  }, [zuleikaPerfil, mapearRequisicionCompras]);

  const cargarMasAntiguas = useCallback(async () => {
    if (cargandoMas) return;
    setCargandoMas(true);
    try {
      const COMPRAS_LIST_COLUMNS = 'id, correlativo_req, origen, solicitante, centro_costo, status_compra, prioridad, total_bs, items, fecha_emision, created_at, justificacion, fecha_requerida, gerencia, estado_aprobacion, observaciones, observaciones_direccion, id_referencia_proyecto, user_id, f_aprobacion_proyecto, n_aprobacion_proyecto, f_aprobacion_area, n_aprobacion_area, f_aprobacion_general, fecha_aprobacion_general, n_aprobacion_general, f_culminacion_compras, f_inicio_compras, fecha_limite_compra, is_pausada, motivo_postergacion, con_iva, asignado_a, asignado_nombre, comprador_asignado, leido_compras_at';
      const from = historial.length;
      const { data: batch, error } = await supabase
        .from('requisiciones')
        .select(COMPRAS_LIST_COLUMNS)
        .neq('correlativo_req', 'SYS-PROVEEDORES-CENTRAL')
        .eq('estado_aprobacion', 'aprobado_final')
        .order('fecha_emision', { ascending: false })
        .range(from, from + 499);

      if (error) throw error;
      const nuevas = (batch || []).map(db => mapearRequisicionCompras(db, zuleikaPerfil));
      setHayMasAntiguas((batch || []).length === 500);
      setHistorial(prev => {
        const idsExistentes = new Set(prev.map(r => r.id));
        return [...prev, ...nuevas.filter(n => !idsExistentes.has(n.id))];
      });
    } catch (err) {
      toast.error("Error cargando historial anterior: " + err.message);
    } finally {
      setCargandoMas(false);
    }
  }, [cargandoMas, historial.length, zuleikaPerfil, mapearRequisicionCompras]);

  const buscarAntiguasEnBD = useCallback(async (termino) => {
    const q = (termino || '').trim();
    if (q.length < 3 || buscandoEnBD) return;
    setBuscandoEnBD(true);
    try {
      const COMPRAS_LIST_COLUMNS = 'id, correlativo_req, origen, solicitante, centro_costo, status_compra, prioridad, total_bs, items, fecha_emision, created_at, justificacion, fecha_requerida, gerencia, estado_aprobacion, observaciones, observaciones_direccion, id_referencia_proyecto, user_id, f_aprobacion_proyecto, n_aprobacion_proyecto, f_aprobacion_area, n_aprobacion_area, f_aprobacion_general, fecha_aprobacion_general, n_aprobacion_general, f_culminacion_compras, f_inicio_compras, fecha_limite_compra, is_pausada, motivo_postergacion, con_iva, asignado_a, asignado_nombre, comprador_asignado, leido_compras_at';
      const { data: batch, error } = await supabase
        .from('requisiciones')
        .select(COMPRAS_LIST_COLUMNS)
        .neq('correlativo_req', 'SYS-PROVEEDORES-CENTRAL')
        .eq('estado_aprobacion', 'aprobado_final')
        .or(`correlativo_req.ilike.%${q}%,solicitante.ilike.%${q}%,justificacion.ilike.%${q}%,centro_costo.ilike.%${q}%`)
        .order('fecha_emision', { ascending: false })
        .limit(100);

      if (error) throw error;
      const encontradas = (batch || []).map(db => mapearRequisicionCompras(db, zuleikaPerfil));
      if (encontradas.length === 0) {
        toast('No se encontraron requisiciones aprobadas adicionales en el historial.', { icon: 'ℹ️' });
      } else {
        setHistorial(prev => {
          const ids = new Set(prev.map(r => r.id));
          const nuevas = encontradas.filter(n => !ids.has(n.id));
          if (nuevas.length > 0) {
            toast.success(`Se encontraron ${nuevas.length} requisición(es) adicional(es) del historial.`);
          } else {
            toast('Las coincidencias encontradas ya están en pantalla.', { icon: 'ℹ️' });
          }
          return nuevas.length > 0 ? [...prev, ...nuevas] : prev;
        });
      }
    } catch (err) {
      toast.error('Error buscando en historial: ' + err.message);
    } finally {
      setBuscandoEnBD(false);
    }
  }, [buscandoEnBD, zuleikaPerfil, mapearRequisicionCompras]);

  const cargarProveedores = useCallback(async (opts = {}) => {
    try {
      const todos = await obtenerTodosProveedores(opts);
      setProveedores(todos || []);
    } catch (err) {
      console.error("Error cargando proveedores en Compras:", err);
    }
  }, []);

  const cargarAnalistasCompras = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('perfiles')
        .select('id, nombre, apellido, rol, departamento, correo')
        .eq('activo', true)
        .or('departamento.eq.Compras,correo.ilike.larazuleika9@gmail.com');
      if (error) throw error;
      setAnalistas(data || []);
    } catch (err) {
      console.error("Error cargando analistas:", err.message);
    }
  }, []);

  const cargarPresupuesto = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('presupuesto_compras')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setHistorialPresupuesto(data);
        const total = data.reduce((acc, p) => acc + (parseFloat(p.monto_asignado) || 0), 0);
        setPresupuestoAsignado(total);
      }
    } catch (err) {
      console.warn("Tabla presupuesto_compras no disponible aún:", err.message);
    }
  }, []);

  const ejecutarAsignacion = async (reqId, analistaId, analistaNombre) => {
    setLoadingAsignacion(true);
    try {
      const timestampAsignacion = analistaId ? new Date().toISOString() : null;
      const { error } = await supabase
        .from('requisiciones')
        .update({
          asignado_a: analistaId || null,
          asignado_nombre: analistaNombre || null,
          f_inicio_compras: timestampAsignacion
        })
        .eq('id', reqId);

      if (error) throw error;

      // Registrar en logs de auditoría
      const nombreUsuario = `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Gerente';
      await supabase.from('requisicion_logs').insert({
        requisicion_id: reqId,
        usuario_id: currentUser?.id || null,
        usuario_nombre: nombreUsuario,
        accion: 'ASIGNACION',
        comentario: analistaNombre
          ? `Requisición asignada a ${analistaNombre} por ${nombreUsuario}`
          : `Requisición desasignada (devuelta a cola) por ${nombreUsuario}`
      });

      // Actualizar el historial localmente
      setHistorial(prev =>
        prev.map(r =>
          r.id === reqId
            ? { ...r, asignado_a: analistaId, asignado_nombre: analistaNombre, f_inicio_compras: timestampAsignacion }
            : r
        )
      );

      if (analistaId) {
        const req = historial.find(r => r.id === reqId);
        const correlativoStr = req?.correlativo || req?.correlativo_req || 'N/A';
        await enviarNotificacion(
          analistaId,
          `Se te ha asignado la Requisición ${correlativoStr} para realizar su compra.`,
          'Asignación Compra',
          reqId
        );
      }

      toast.success(
        analistaNombre
          ? `Requisición asignada a ${analistaNombre}`
          : "Requisición devuelta a la cola (sin asignar)"
      );
    } catch (err) {
      console.error("Error al asignar requisición:", err.message);
      toast.error("Error al asignar: " + err.message);
    } finally {
      setLoadingAsignacion(false);
    }
  };

  const toggleGestionHoy = async (req) => {
    const nuevoValor = !req.en_gestion_hoy;
    // Actualización optimista local
    setHistorial(prev => prev.map(r => r.id === req.id ? { ...r, en_gestion_hoy: nuevoValor } : r));
    try {
      const { error } = await supabase
        .from('requisiciones')
        .update({ en_gestion_hoy: nuevoValor })
        .eq('id', req.id);
      
      if (error) throw error;
      toast.success(nuevoValor ? "Agregado a gestión de hoy" : "Removido de gestión de hoy");
    } catch (err) {
      console.error("Error al actualizar gestión de hoy:", err.message);
      // Revertir en caso de error
      setHistorial(prev => prev.map(r => r.id === req.id ? { ...r, en_gestion_hoy: req.en_gestion_hoy } : r));
      toast.error("Error al actualizar: " + err.message);
    }
  };

  useEffect(() => { obtenerSesionUsuario(); }, [obtenerSesionUsuario]);
  useEffect(() => {
    cargarRequisicionesAprobadas();
    cargarProveedores();
    cargarAnalistasCompras();
    cargarPresupuesto();
    cargarDestinosDespacho();

    const channel = supabase
      .channel('compras_realtime')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'requisiciones' }, (payload) => {
        if (payload?.new?.correlativo_req === 'SYS-PROVEEDORES-CENTRAL') {
          invalidarCacheProveedores();
          cargarProveedores({ forceRefresh: true });
          return;
        }

        setHistorial(prev => (prev || []).map(req => {
          if (req.id === payload.new.id) {
            const itemsArr = safeArray(payload.new.items);
            const fechaEmisionRef = payload.new.fecha_emision || payload.new.created_at;
            const fechaAprobRef = payload.new.f_aprobacion_general || payload.new.fecha_aprobacion_general || payload.new.f_aprobacion_area;
            const semanaEmisionInfo = fechaEmisionRef ? getSemanaInfo(fechaEmisionRef) : null;
            const semanaAprobacionInfo = fechaAprobRef ? getSemanaInfo(fechaAprobRef) : null;
            const semanaInfo = semanaEmisionInfo || semanaAprobacionInfo || getSemanaInfo(fechaAprobRef || fechaEmisionRef);
            return {
              ...req,
              ...payload.new,
              correlativo: payload.new.correlativo_req || req.correlativo,
              total: payload.new.total_bs || req.total,
              items: itemsArr,
              detalles: itemsArr,
              fecha: payload.new.fecha_emision ? String(payload.new.fecha_emision).split('T')[0] : req.fecha,
              semanaInfo,
              semanaEmisionInfo,
              semanaAprobacionInfo,
              observaciones: payload.new.observaciones || '',
              observaciones_direccion: payload.new.observaciones_direccion || '',
              facturas_url: consolidarSoportesRequisicion(payload.new.facturas_url, itemsArr)
            };
          }
          return req;
        }));
      })
      .subscribe();

    const channelPresupuesto = supabase
      .channel('presupuesto_compras_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'presupuesto_compras' }, () => {
        cargarPresupuesto();
      })
      .subscribe();

    const handleProvActualizados = () => {
      cargarProveedores({ forceRefresh: true });
    };
    window.addEventListener('proveedores_actualizados', handleProvActualizados);

    const handleStorageChange = (e) => {
      if (e.key === 'local_proveedores_registrados' || e.key === 'historial_modificaciones_proveedores') {
        invalidarCacheProveedores();
        cargarProveedores({ forceRefresh: true });
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      supabase.removeChannel(channel);
      supabase.removeChannel(channelPresupuesto);
      window.removeEventListener('proveedores_actualizados', handleProvActualizados);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [cargarRequisicionesAprobadas, cargarProveedores, cargarAnalistasCompras, cargarPresupuesto]);

  const historialFiltrado = useMemo(() => {
    return (historial || []).filter(req => {
      if (!req) return false;
      const matchTexto =
        (req.solicitante || '').toLowerCase().includes((busqueda || '').toLowerCase()) ||
        (req.correlativo || '').toLowerCase().includes((busqueda || '').toLowerCase()) ||
        safeArray(req.items).some(it => (it && it.descripcion ? String(it.descripcion).toLowerCase() : '').includes((busqueda || '').toLowerCase()));
      const matchGerencia = filtroGerencia === 'Todos' || req.gerencia === filtroGerencia;
      
      const matchStatus =
        filtroStatusCompra === 'Todos' ||
        (filtroStatusCompra === 'EnCursoHoy'
          ? (req.en_gestion_hoy && req.asignado_a === currentUser?.id)
          : filtroStatusCompra === 'EN_PROCESO'
            ? ['EN_PROCESO', 'En Proceso', 'EN PROCESO'].includes(req.status_compra)
            : filtroStatusCompra === 'Completado'
              ? ['Completado', 'COMPLETADO', 'COMPLETADA'].includes(req.status_compra)
              : filtroStatusCompra === 'Parcial'
                ? req.status_compra === 'Parcial'
                : (req.status_compra || 'En espera') === filtroStatusCompra);

      const matchCC = filtroCentroCosto === 'Todos' || req.centro_costo === filtroCentroCosto;
      const matchCat = filtroCategoria === 'Todos' || safeArray(req.items).some(it => it && it.categoria === filtroCategoria);

      // Filtro por analista seleccionado en la barra
      const matchAnalista =
        filtroAnalista === 'Todos' ||
        (filtroAnalista === 'Sin Asignar' && !req.asignado_a) ||
        req.asignado_a === filtroAnalista;

      // Filtro para analistas: solo ver sus asignaciones si el toggle está activo
      const matchMisAsignadas =
        !verSoloMisAsignadas ||
        esGerenteDeCompras || // El gerente ve todo
        req.asignado_a === currentUser?.id;

      // Filtro por Semana Operativa / Rango Histórico
      const matchSemana = (() => {
        if (filtroSemana === 'RangoFechas') {
          const reqFecha = (req.fecha || (req.fecha_emision ? String(req.fecha_emision).split('T')[0] : '') || (req.created_at ? String(req.created_at).split('T')[0] : ''));
          if (!reqFecha) return true;
          if (fechaInicioHistorico && reqFecha < fechaInicioHistorico) return false;
          if (fechaFinHistorico && reqFecha > fechaFinHistorico) return false;
          return true;
        }
        if (filtroSemana === 'Todas') return true;
        if (filtroSemana === 'Actual') {
          if (!semanaActualObj) return false;
          return (
            (req.semanaInfo && req.semanaInfo.weekNum === semanaActualObj.weekNum && req.semanaInfo.year === semanaActualObj.year) ||
            (req.semanaEmisionInfo && req.semanaEmisionInfo.weekNum === semanaActualObj.weekNum && req.semanaEmisionInfo.year === semanaActualObj.year) ||
            (req.semanaAprobacionInfo && req.semanaAprobacionInfo.weekNum === semanaActualObj.weekNum && req.semanaAprobacionInfo.year === semanaActualObj.year)
          );
        }
        return (
          (req.semanaInfo && req.semanaInfo.key === filtroSemana) ||
          (req.semanaEmisionInfo && req.semanaEmisionInfo.key === filtroSemana) ||
          (req.semanaAprobacionInfo && req.semanaAprobacionInfo.key === filtroSemana)
        );
      })();

      return matchTexto && matchGerencia && matchStatus && matchCC && matchCat && matchAnalista && matchMisAsignadas && matchSemana;
    });
  }, [historial, busqueda, filtroGerencia, filtroStatusCompra, filtroCentroCosto, filtroCategoria, filtroAnalista, filtroSemana, fechaInicioHistorico, fechaFinHistorico, semanaActualObj, verSoloMisAsignadas, esGerenteDeCompras, currentUser]);

  // Requisiciones que cumplen los filtros generales (búsqueda, semana/rango, gerencia, centro de costo, analista)
  // pero sin filtrar por status de compra, para que las Stat Cards reflejen exactamente las cantidades del filtro activo
  const historialBaseFiltros = useMemo(() => {
    return (historial || []).filter(req => {
      if (!req) return false;
      const matchTexto =
        (req.solicitante || '').toLowerCase().includes((busqueda || '').toLowerCase()) ||
        (req.correlativo || '').toLowerCase().includes((busqueda || '').toLowerCase()) ||
        safeArray(req.items).some(it => (it && it.descripcion ? String(it.descripcion).toLowerCase() : '').includes((busqueda || '').toLowerCase()));
      const matchGerencia = filtroGerencia === 'Todos' || req.gerencia === filtroGerencia;
      const matchCC = filtroCentroCosto === 'Todos' || req.centro_costo === filtroCentroCosto;
      const matchCat = filtroCategoria === 'Todos' || safeArray(req.items).some(it => it && it.categoria === filtroCategoria);

      const matchAnalista =
        filtroAnalista === 'Todos' ||
        (filtroAnalista === 'Sin Asignar' && !req.asignado_a) ||
        req.asignado_a === filtroAnalista;

      const matchMisAsignadas =
        !verSoloMisAsignadas ||
        esGerenteDeCompras ||
        req.asignado_a === currentUser?.id;

      const matchSemana = (() => {
        if (filtroSemana === 'RangoFechas') {
          const reqFecha = (req.fecha || (req.fecha_emision ? String(req.fecha_emision).split('T')[0] : '') || (req.created_at ? String(req.created_at).split('T')[0] : ''));
          if (!reqFecha) return true;
          if (fechaInicioHistorico && reqFecha < fechaInicioHistorico) return false;
          if (fechaFinHistorico && reqFecha > fechaFinHistorico) return false;
          return true;
        }
        if (filtroSemana === 'Todas') return true;
        if (filtroSemana === 'Actual') {
          if (!semanaActualObj) return false;
          return (
            (req.semanaInfo && req.semanaInfo.weekNum === semanaActualObj.weekNum && req.semanaInfo.year === semanaActualObj.year) ||
            (req.semanaEmisionInfo && req.semanaEmisionInfo.weekNum === semanaActualObj.weekNum && req.semanaEmisionInfo.year === semanaActualObj.year) ||
            (req.semanaAprobacionInfo && req.semanaAprobacionInfo.weekNum === semanaActualObj.weekNum && req.semanaAprobacionInfo.year === semanaActualObj.year)
          );
        }
        return (
          (req.semanaInfo && req.semanaInfo.key === filtroSemana) ||
          (req.semanaEmisionInfo && req.semanaEmisionInfo.key === filtroSemana) ||
          (req.semanaAprobacionInfo && req.semanaAprobacionInfo.key === filtroSemana)
        );
      })();

      return matchTexto && matchGerencia && matchCC && matchCat && matchAnalista && matchMisAsignadas && matchSemana;
    });
  }, [historial, busqueda, filtroGerencia, filtroCentroCosto, filtroCategoria, filtroAnalista, filtroSemana, fechaInicioHistorico, fechaFinHistorico, semanaActualObj, verSoloMisAsignadas, esGerenteDeCompras, currentUser]);

  const abrirProcesamiento = async (req) => {
    setRequisicionActiva(req);
    setEditandoId(req.id);

    // Silenciosamente marcar como leído
    if (req.leido_compras_at === null) {
      await supabase
        .from('requisiciones')
        .update({ leido_compras_at: new Date().toISOString() })
        .eq('id', req.id)
        .select();

      // Update local state temporarily to reflect it instantly
      req.leido_compras_at = new Date().toISOString();
      setHistorial(prev => prev.map(h => h.id === req.id ? { ...h, leido_compras_at: req.leido_compras_at } : h));
    }

    const itemsList = (req.items && req.items.length > 0) ? req.items : (req.detalles || []);
    const renglonesIniciados = itemsList.map(item => {
      const cantidad_pedida = parseFloat(item.cant_aprobada || item.cantidad_pedida || item.cantidad || item.cant || 0);
      const historialSum = (Array.isArray(item.historial_compras) ? item.historial_compras : [])
        .filter(h => h.tipo !== 'JUSTIFICACION')
        .reduce((acc, h) => acc + (parseFloat(h.cantidad) || 0), 0);
      const cantidad_comprada = Math.max(parseFloat(item.cantidad_comprada || item.cant_comprada || 0), historialSum);
      const cantidad_pendiente = item.anulado ? 0 : Math.max(0, cantidad_pedida - cantidad_comprada);

      return {
        ...item,
        cantidad_pedida,
        cantidad_comprada,
        cantidad_pendiente,
        anulado: item.anulado || false,
        historial_compras: item.historial_compras || [],
        compra_actual_cant: 0,
        compra_actual_pu: item.pu || 0, // Iniciamos con el último PU sugerido
        doc_tipo_actual: item.doc_tipo || 'FAC',
        doc_numero_actual: '', // Siempre vacío por defecto para evitar errores
        proveedor_seleccionado_id: '', // Siempre vacío por defecto
        categoria_proveedor: ''
      };
    });

    setRenglones(renglonesIniciados);
    const fUrl = req.facturas_url || req.factura_url || [];
    const soportesConsolidados = consolidarSoportesRequisicion(fUrl, renglonesIniciados);
    setFacturasUrls(soportesConsolidados);
    setExpandirSoportes(soportesConsolidados.length > 0);
    setShowModal(true);
    setExpandirHistorial({});
    obtenerPreciosReferencia(renglonesIniciados);

    if (!req._soportesCargados && req.id) {
      supabase
        .from('requisiciones')
        .select('facturas_url')
        .eq('id', req.id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            const soportesCompletos = consolidarSoportesRequisicion(data.facturas_url, renglonesIniciados);
            setFacturasUrls(soportesCompletos);
            setExpandirSoportes(soportesCompletos.length > 0);
            setHistorial(prev => prev.map(h => h.id === req.id ? { ...h, facturas_url: soportesCompletos, _soportesCargados: true } : h));
          }
        })
        .catch(err => console.warn('Aviso cargando soportes bajo demanda en Compras:', err));
    }
  };

  const obtenerPreciosReferencia = async (itemsActuales) => {
    try {
      // Buscar en las últimas 50 requisiciones completadas/aprobadas
      const { data, error } = await supabase
        .from('requisiciones')
        .select('items')
        .eq('estado_aprobacion', 'aprobado_final')
        .order('fecha_emision', { ascending: false })
        .limit(50);

      if (error) throw error;

      const referencias = {};
      // Escanear de más vieja a más nueva para que la última (más reciente) prevalezca
      data.reverse().forEach(req => {
        (req.items || []).forEach(item => {
          if (item.historial_compras?.length > 0) {
            // Obtener el último precio real registrado en el historial de ese ítem
            const compras = item.historial_compras.filter(h => h.tipo !== 'JUSTIFICACION');
            if (compras.length > 0) {
              referencias[item.descripcion.trim().toUpperCase()] = compras[compras.length - 1].pu;
            }
          }
        });
      });

      setPreciosReferencia(referencias);
    } catch (err) {
      console.error("Error obteniendo precios de referencia:", err.message);
    }
  };

  const liquidarNC = async (idRenglon, indexHistorial) => {
    toast((t) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '500' }}>¿Confirmar el pago de esta Nota de Crédito? El documento pasará a estado PAGADO.</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { toast.dismiss(t.id); ejecutarLiquidacionNC(idRenglon, indexHistorial); }}
            style={{ padding: '4px 12px', backgroundColor: '#10b981', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            SÍ, PAGAR
          </button>
          <button
            onClick={() => toast.dismiss(t.id)}
            style={{ padding: '4px 12px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
          >
            NO
          </button>
        </div>
      </div>
    ), { duration: 5000, position: 'top-center' });
  };

  const manejarPostergacion = async (req) => {
    if (!req.is_pausada) {
      // Abrir modal para pedir comentario
      setShowPostergarModal(true);
    } else {
      // Reanudar directamente
      ejecutarCambioPausa(req, false, 'Reanudación de tiempos');
    }
  };

  const ejecutarCambioPausa = async (req, nuevaPausa, comentario) => {
    try {
      setLoading(true);
      const now = new Date().toISOString();
      const fullComentario = nuevaPausa ? `[${motivoCategoria}] ${comentario}` : comentario;
      
      const updatePayload = {
        is_pausada: nuevaPausa,
        motivo_postergacion: nuevaPausa ? fullComentario : req.motivo_postergacion
      };

      if (nuevaPausa) {
        updatePayload.paused_at = now;
      } else {
        // Manual resume - calculate SLA compensation
        updatePayload.resumed_at = now;
        if (req.paused_at) {
          const pausedAt = new Date(req.paused_at);
          const deltaMs = new Date(now).getTime() - pausedAt.getTime();
          
          let baseDeadline = req.fecha_limite_compra;
          if (!baseDeadline && req.fecha_emision) {
            const base = new Date(req.fecha_emision);
            const dias = req.prioridad === 'Emergencia' ? 2 : 5;
            baseDeadline = new Date(base.getTime() + (dias * 24 * 60 * 60 * 1000)).toISOString();
          }
          
          if (baseDeadline) {
            updatePayload.fecha_limite_compra = new Date(new Date(baseDeadline).getTime() + deltaMs).toISOString();
          }
        }
      }

      const { error } = await supabase
        .from('requisiciones')
        .update(updatePayload)
        .eq('id', req.id);

      if (error) throw error;

      // Registrar en logs de auditoría
      const nombreUsuario = `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Comprador';
      await supabase.from('requisicion_logs').insert({
        requisicion_id: req.id,
        usuario_id: currentUser?.id,
        usuario_nombre: nombreUsuario,
        accion: nuevaPausa ? 'PAUSA' : 'REANUDACIÓN',
        comentario: nuevaPausa ? fullComentario : `SLA reactivado manualmente. Comentario: ${comentario}`
      });

      toast.success(nuevaPausa ? 'Tiempos pausados correctamente' : 'Tiempos reanudados');
      
      const updatedReq = { 
        ...req, 
        is_pausada: nuevaPausa, 
        motivo_postergacion: nuevaPausa ? fullComentario : req.motivo_postergacion,
        ...(nuevaPausa ? { paused_at: now } : { resumed_at: now, fecha_limite_compra: updatePayload.fecha_limite_compra || req.fecha_limite_compra })
      };
      setRequisicionActiva(updatedReq);
      
      cargarRequisicionesAprobadas();
      setShowPostergarModal(false);
      setMotivoCategoria('');
      setComentarioPostergacion('');
    } catch (err) {
      toast.error("Error al cambiar estado de pausa: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const ejecutarLiquidacionNC = async (idRenglon, indexHistorial) => {
    setLoading(true);
    try {
      const renglonesActualizados = renglones.map(r => {
        if (r.id === idRenglon) {
          const nuevoHistorial = [...r.historial_compras];
          const entrada = { ...nuevoHistorial[indexHistorial] };
          entrada.metodo_pago = 'PAGADO (NC)';
          entrada.doc_tipo = 'FAC'; // Se convierte en factura al pagarse
          entrada.fecha_pago = new Date().toISOString();
          nuevoHistorial[indexHistorial] = entrada;

          const tieneCreditos = nuevoHistorial.some(h => h.doc_tipo === 'NC' || h.metodo_pago?.includes('CRÉDITO'));
          let nuevoStatus = r.status;
          if (!tieneCreditos && r.cantidad_pendiente === 0) nuevoStatus = 'Completado';

          return { ...r, historial_compras: nuevoHistorial, status: nuevoStatus };
        }
        return r;
      });

      const { error } = await supabase
        .from('requisiciones')
        .update({ items: renglonesActualizados })
        .eq('id', editandoId);

      if (error) throw error;
      setRenglones(renglonesActualizados);
      toast.success("NC Liquidada correctamente.");
    } catch (err) {
      toast.error("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const eliminarEntradaHistorial = async (idRenglon, indexHistorial) => {
    const r = renglones.find(x => x.id === idRenglon);
    const entrada = r ? r.historial_compras[indexHistorial] : null;
    const esAutorizado = 
      currentUser?.correo?.toLowerCase() === 'jcontreras.totalclean@gmail.com' ||
      (entrada && entrada.usuario_id === currentUser?.id);

    if (!esAutorizado) return toast.error("Solo el Administrador jcontreras.totalclean@gmail.com o el autor de esta transacción tienen permisos para eliminarla.");

    toast((t) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '0.9rem' }}>¿Está seguro de eliminar esta entrada? El saldo pendiente se restaurará automáticamente.</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { toast.dismiss(t.id); ejecutarEliminacionHistorial(idRenglon, indexHistorial); }}
            style={{ padding: '4px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            ELIMINAR
          </button>
          <button onClick={() => toast.dismiss(t.id)} style={{ padding: '4px 12px', background: '#f1f5f9', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>CANCELAR</button>
        </div>
      </div>
    ), { duration: 5000 });
  };

  const ejecutarEliminacionHistorial = async (idRenglon, indexHistorial) => {
    const r = renglones.find(x => x.id === idRenglon);
    const entrada = r ? r.historial_compras[indexHistorial] : null;
    const esAutorizado = 
      currentUser?.correo?.toLowerCase() === 'jcontreras.totalclean@gmail.com' ||
      (entrada && entrada.usuario_id === currentUser?.id);

    if (!esAutorizado) {
      toast.error("Solo el Administrador jcontreras.totalclean@gmail.com o el autor de esta transacción tienen permisos para eliminarla.");
      return;
    }
    setLoading(true);
    try {
      const renglonesActualizados = renglones.map(r => {
        if (r.id === idRenglon) {
          const entrada = r.historial_compras[indexHistorial];
          let nuevaCantComprada = r.cantidad_comprada;
          let nuevaCantPendiente = r.cantidad_pendiente;
          let esAnulado = r.anulado || false;

          if (entrada.tipo === 'ANULACION') {
            esAnulado = false;
            nuevaCantPendiente = Math.max(0, r.cantidad_pedida - nuevaCantComprada);
          } else if (entrada.tipo !== 'JUSTIFICACION') {
            nuevaCantComprada -= (entrada.cant || 0);
            if (!esAnulado) {
              nuevaCantPendiente = Math.max(0, r.cantidad_pedida - nuevaCantComprada);
            }
          }

          const nuevoHistorial = [...r.historial_compras];
          nuevoHistorial.splice(indexHistorial, 1);

          let nuevoStatus = r.status;
          if (esAnulado) {
            nuevoStatus = 'Completado';
          } else {
            nuevoStatus = nuevaCantComprada === 0 ? 'En Espera' : (nuevaCantPendiente === 0 ? 'Completado' : 'Parcial');
          }

          return {
            ...r,
            anulado: esAnulado,
            cantidad_comprada: Math.max(0, nuevaCantComprada),
            cantidad_pendiente: Math.max(0, nuevaCantPendiente),
            historial_compras: nuevoHistorial,
            status: nuevoStatus
          };
        }
        return r;
      });

      // Recalcular Totales de la Requisición
      const totalDinamicoReal = renglonesActualizados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        const estimadoPendiente = (Number(r.cantidad_pendiente) || 0) * Number(r.pu_estimado || r.pu || 0);
        return acc + ejecutadoItem + estimadoPendiente;
      }, 0);

      const totalEjecutadoReal = renglonesActualizados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        return acc + ejecutadoItem;
      }, 0);

      const totalConIVA = totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);
      const ejecutadoConIVA = totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);

      // Determinar si toda la requisición quedó completa después de esto
      const algunoComprado = renglonesActualizados.some(r => (r.cantidad_comprada || 0) > 0);
      const todasCompletas = renglonesActualizados.every(r => r.cantidad_pendiente === 0);

      let nuevoStatusCompra = requisicionActiva.status_compra || 'En espera';
      if (todasCompletas) nuevoStatusCompra = 'Completado';
      else if (algunoComprado) nuevoStatusCompra = 'Parcial';
      else nuevoStatusCompra = 'En espera';

      const updatePayload = {
        items: renglonesActualizados,
        total_bs: totalConIVA,
        total_ejecutado: ejecutadoConIVA,
        status_compra: nuevoStatusCompra
      };

      if (nuevoStatusCompra === 'Completado' || nuevoStatusCompra === 'COMPLETADO') {
        updatePayload.f_finalizado = new Date().toISOString();
      } else {
        updatePayload.f_finalizado = null; // Restaurar si se reabre
      }

      // Reintentar con breve espera si hay sobrecarga en PostgreSQL (statement timeout)
      let updateError = null;
      for (let intento = 1; intento <= 3; intento++) {
        const { error } = await supabase
          .from('requisiciones')
          .update(updatePayload)
          .eq('id', editandoId);

        if (!error) {
          updateError = null;
          break;
        }
        updateError = error;
        console.warn(`[Compras] Intento ${intento} al eliminar entrada falló:`, error.message);
        if (error.message && (error.message.includes('timeout') || error.code === '57014')) {
          await new Promise(r => setTimeout(r, 800));
        } else {
          break;
        }
      }

      if (updateError) throw updateError;

      setRenglones(renglonesActualizados);
      setRequisicionActiva(prev => ({ 
        ...prev, 
        items: renglonesActualizados,
        status_compra: nuevoStatusCompra,
        f_finalizado: nuevoStatusCompra === 'Completado' ? updatePayload.f_finalizado : null
      }));

      // Sincronizar con el historial en la lista principal
      setHistorial(prev => prev.map(h => h.id === editandoId ? {
        ...h,
        items: renglonesActualizados,
        detalles: renglonesActualizados,
        status_compra: nuevoStatusCompra,
        f_finalizado: nuevoStatusCompra === 'Completado' ? updatePayload.f_finalizado : null
      } : h));

      actualizarTotalesSolicitud(editandoId).catch(err => {
        console.warn("Aviso al sincronizar totales de solicitud:", err.message);
      });
      toast.success("Entrada eliminada y saldos restaurados.");
    } catch (err) {
      toast.error("Error al eliminar entrada del historial: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const generarMinutaPDF = () => {
    const doc = new jsPDF('p', 'pt', 'letter');
    const margins = 40;
    let y = 50;

    // --- HEADER ---
    doc.setFontSize(18);
    doc.setTextColor(30, 41, 59);
    doc.text("MINUTA DE GESTIÓN DE COMPRA", margins, y);
    y += 25;

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`REQUISICIÓN: ${requisicionActiva.correlativo}`, margins, y);
    doc.text(`FECHA REPORTE: ${new Date().toLocaleDateString()}`, doc.internal.pageSize.width - margins, y, { align: 'right' });
    y += 15;
    doc.text(`GERENCIA: ${requisicionActiva.gerencia}`, margins, y);
    y += 30;

    // --- TABLA DE SALDOS ---
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text("Resumen de Cantidades", margins, y);
    y += 15;

    const headersResumen = [["ITEM", "PEDIDA", "COMPRADA", "PENDIENTE"]];
    const dataResumen = renglones.map(r => [
      r.descripcion.substring(0, 40),
      `${r.cantidad_pedida} ${r.uni || r.unidad || ''}`,
      `${r.cantidad_comprada} ${r.uni || r.unidad || ''}`,
      `${r.cantidad_pendiente} ${r.uni || r.unidad || ''}`
    ]);

    autoTable(doc, {
      startY: y,
      head: headersResumen,
      body: dataResumen,
      theme: 'grid',
      headStyles: { fillOver: [14, 165, 233], textColor: 255 },
      styles: { fontSize: 8 }
    });
    y = doc.lastAutoTable.finalY + 30;

    // --- HISTORIAL DETALLADO ---
    doc.text("Historial Detallado de Transacciones", margins, y);
    y += 15;

    const headersHistorial = [["FECHA", "TIPO", "DETALLE", "CANT", "P.U.", "TOTAL", "PAGO", "USUARIO"]];
    const dataHistorial = [];
    renglones.forEach(r => {
      (r.historial_compras || []).forEach(h => {
        dataHistorial.push([
          new Date(h.fecha).toLocaleDateString(),
          h.tipo === 'JUSTIFICACION' ? 'JUSTIF.' : 'COMPRA',
          h.tipo === 'JUSTIFICACION' ? (h.motivo || '').substring(0, 20) : r.descripcion.substring(0, 20),
          h.cant || '-',
          h.pu ? `$ ${h.pu.toLocaleString()}` : '-',
          h.cant && h.pu ? `$ ${(h.cant * h.pu).toLocaleString()}` : '-',
          h.metodo_pago || '-',
          (h.usuario_nombre || '').split(' ')[0]
        ]);
      });
    });

    autoTable(doc, {
      startY: y,
      head: headersHistorial,
      body: dataHistorial,
      theme: 'striped',
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
      styles: { fontSize: 7 }
    });
    y = doc.lastAutoTable.finalY + 80;

    // --- FIRMAS ---
    const pageHeight = doc.internal.pageSize.height;
    if (y > pageHeight - 100) { doc.addPage(); y = 50; }

    doc.line(margins, y, margins + 180, y);
    doc.line(doc.internal.pageSize.width - margins - 180, y, doc.internal.pageSize.width - margins, y);
    y += 15;
    doc.setFontSize(9);
    doc.text("FIRMA COMPRAS", margins + 90, y, { align: 'center' });
    doc.text("FIRMA ADMINISTRACIÓN", doc.internal.pageSize.width - margins - 90, y, { align: 'center' });

    doc.save(`Minuta_Compra_${requisicionActiva.correlativo}.pdf`);
  };

  const obtenerTextoObservaciones = (obsRaw) => {
    if (!obsRaw) return "Sin observaciones.";
    const trimmed = obsRaw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const arr = JSON.parse(trimmed);
        if (Array.isArray(arr)) {
          return arr.map(c => `[${c.author || c.autor || 'Usuario'} (${c.rol || 'Rol'})]: ${c.text || c.texto || ''}`).join('\n');
        }
      } catch (e) {
        console.error("Error parsing observations JSON:", e);
      }
    }
    return obsRaw;
  };

  const parsearObservaciones = (obsRaw) => {
    if (!obsRaw) return [];
    const trimmed = obsRaw.trim();
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        console.error("Error al parsear observaciones:", e);
      }
    }
    return [{
      author: 'Sistema',
      rol: 'Histórico',
      text: obsRaw,
      date: new Date().toISOString()
    }];
  };

  const cargarImagenLogo = () => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = '/logo.png';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
    });
  };

  const generarRequisicionPDF = async () => {
    if (!requisicionActiva) {
      toast.error("No se encontraron datos para exportar.");
      return;
    }

    // Inicializar jsPDF (A4 en mm)
    const pdf = new jsPDF('p', 'mm', 'a4');
    const fontPrimary = 'helvetica';
    
    // --- CABECERA (DISEÑO CORPORATIVO REFORMADO) ---
    const correlativoStr = requisicionActiva.correlativo || `REQ-${String(requisicionActiva.id).padStart(3, '0')}`;
    const fechaEmision = requisicionActiva.fecha 
      ? format(new Date(requisicionActiva.fecha + 'T12:00:00'), 'dd/MM/yyyy hh:mm a') 
      : format(new Date(), 'dd/MM/yyyy hh:mm a');

    try {
      const logoImg = await cargarImagenLogo();
      if (logoImg) {
        // Logo en la esquina superior izquierda (tamaño ampliado)
        pdf.addImage(logoImg, 'PNG', 15, 11, 28, 21);
        
        // Información de la empresa (a la derecha del logo)
        pdf.setFont(fontPrimary, 'bold');
        pdf.setFontSize(12);
        pdf.setTextColor(15, 23, 42); // Slate-900
        pdf.text("TOTAL CLEAN C.A.", 46, 18);
        
        pdf.setFont(fontPrimary, 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 116, 139); // Slate-500
        pdf.text("J-303658587-0", 46, 23);
      } else {
        // Fallback si no hay logo
        pdf.setFont(fontPrimary, 'bold');
        pdf.setFontSize(12);
        pdf.setTextColor(15, 23, 42);
        pdf.text("TOTAL CLEAN C.A.", 15, 18);
        
        pdf.setFont(fontPrimary, 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text("J-303658587-0", 15, 23);
      }
    } catch (e) {
      console.error("Error cargando logo en PDF:", e);
      // Fallback
      pdf.setFont(fontPrimary, 'bold');
      pdf.setFontSize(12);
      pdf.setTextColor(15, 23, 42);
      pdf.text("TOTAL CLEAN C.A.", 15, 18);
      
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("J-303658587-0", 15, 23);
    }
    
    // Derecha: Título de documento y correlativo alineados a la derecha
    pdf.setFont(fontPrimary, 'bold');
    pdf.setFontSize(14);
    pdf.setTextColor(15, 23, 42); // Slate-900
    pdf.text("REQUISICIÓN DE RECURSOS", 195, 17, { align: 'right' });
    
    pdf.setFont(fontPrimary, 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(71, 85, 105); // Slate-600
    pdf.text(`No: ${correlativoStr}`, 195, 22, { align: 'right' });
    
    pdf.setFont(fontPrimary, 'normal');
    pdf.setFontSize(8.0);
    pdf.setTextColor(100, 116, 139); // Slate-500
    pdf.text(`Fecha: ${fechaEmision}`, 195, 26, { align: 'right' });
    
    // Línea horizontal divisora
    pdf.setDrawColor(226, 232, 240); // Slate-200
    pdf.setLineWidth(0.4);
    pdf.line(15, 31, 195, 31);
    
    // --- CUADRO DE METADATA (Gerencia, Responsable, etc.) ---
    const startY = 36;
    const metadataBoxHeight = 26;
    pdf.setDrawColor(226, 232, 240); // Borde gris claro
    pdf.setFillColor(248, 250, 252); // Fondo gris muy claro
    pdf.setLineWidth(0.3);
    pdf.roundedRect(15, startY, 180, metadataBoxHeight, 2, 2, 'FD');
    
    // Texto dentro de la Metadata
    pdf.setFontSize(9.5);
    pdf.setTextColor(15, 23, 42);
    
    // Columna Izquierda
    pdf.setFont(fontPrimary, 'bold');
    pdf.text("Gerencia: ", 20, startY + 7);
    pdf.setFont(fontPrimary, 'normal');
    pdf.setTextColor(51, 65, 85);
    pdf.text(requisicionActiva.gerencia || 'N/A', 38, startY + 7);
    
    pdf.setFont(fontPrimary, 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text("Responsable: ", 20, startY + 14);
    pdf.setFont(fontPrimary, 'normal');
    pdf.setTextColor(51, 65, 85);
    pdf.text(requisicionActiva.solicitante || 'N/A', 43, startY + 14);

    pdf.setFont(fontPrimary, 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text("Prioridad: ", 20, startY + 21);
    pdf.setFont(fontPrimary, 'normal');
    const prioridadTexto = requisicionActiva.prioridad || 'Normal';
    if (prioridadTexto === 'Emergencia' || prioridadTexto === 'Urgente') {
      pdf.setTextColor(220, 38, 38); // Rojo
    } else {
      pdf.setTextColor(51, 65, 85);
    }
    pdf.text(prioridadTexto, 38, startY + 21);
    
    // Columna Derecha
    const fechaEmisionMeta = requisicionActiva.fecha 
      ? format(new Date(requisicionActiva.fecha + 'T12:00:00'), 'dd/MM/yyyy') 
      : 'N/A';
      
    pdf.setFont(fontPrimary, 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text("Fecha Emisión: ", 125, startY + 7);
    pdf.setFont(fontPrimary, 'normal');
    pdf.setTextColor(51, 65, 85);
    pdf.text(fechaEmisionMeta, 151, startY + 7);

    // Estado de Aprobación
    let estadoTexto = 'PENDIENTE';
    if (requisicionActiva.estado_aprobacion === 'aprobado_final') {
      estadoTexto = 'APROBADA';
    } else if (requisicionActiva.estado_aprobacion === 'rechazada') {
      estadoTexto = 'RECHAZADA';
    } else if (requisicionActiva.estado_aprobacion === 'ANULADA') {
      estadoTexto = 'ANULADA';
    } else if (requisicionActiva.estado_aprobacion === 'pendiente_proyecto') {
      estadoTexto = 'PENDIENTE PROYECTO';
    } else if (requisicionActiva.estado_aprobacion === 'pendiente_area' || requisicionActiva.estado_aprobacion === 'enviada_area') {
      estadoTexto = 'PENDIENTE ÁREA';
    } else if (requisicionActiva.estado_aprobacion === 'enviada_general') {
      estadoTexto = 'PENDIENTE GENERAL';
    }

    pdf.setFont(fontPrimary, 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text("Estado: ", 125, startY + 14);
    
    if (estadoTexto === 'APROBADA') {
      pdf.setTextColor(22, 163, 74); // Verde
    } else if (estadoTexto === 'RECHAZADA' || estadoTexto === 'ANULADA') {
      pdf.setTextColor(220, 38, 38); // Rojo
    } else {
      pdf.setTextColor(217, 119, 6); // Naranja
    }
    pdf.text(estadoTexto, 140, startY + 14);
    
    // --- SECCIÓN DE OBSERVACIONES Y JUSTIFICACIÓN EN PARALELO ---
    let nextY = startY + metadataBoxHeight + 4; // ~76
    const textObs = obtenerTextoObservaciones(requisicionActiva.observaciones);
    const hasObs = textObs && textObs !== "Sin observaciones.";
    const hasJustif = requisicionActiva.justificacion && requisicionActiva.justificacion.trim();
    const textJustif = hasJustif ? requisicionActiva.justificacion.trim() : "";

    let upperContainerHeight = 0;

    if (hasObs && hasJustif) {
      const splitObs = pdf.splitTextToSize(textObs, 78);
      const splitJustif = pdf.splitTextToSize(textJustif, 78);
      
      const hObs = 11 + splitObs.length * 4;
      const hJustif = 11 + splitJustif.length * 4;
      upperContainerHeight = Math.max(hObs, hJustif);
      
      // Dibujar tarjeta izquierda: Observaciones (Ancho 86, x = 15)
      pdf.setDrawColor(226, 232, 240); // Slate-200
      pdf.setFillColor(248, 250, 252); // Slate-50
      pdf.setLineWidth(0.3);
      pdf.roundedRect(15, nextY, 86, upperContainerHeight, 1.5, 1.5, 'FD');
      
      pdf.setFont(fontPrimary, 'bold');
      pdf.setFontSize(8.0);
      pdf.setTextColor(15, 23, 42); // Slate-900
      pdf.text("OBSERVACIONES DE LA REQUISICIÓN:", 19, nextY + 5.5);
      
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8.0);
      pdf.setTextColor(51, 65, 85); // Slate-600
      pdf.text(splitObs, 19, nextY + 11);
      
      // Dibujar tarjeta derecha: Justificación (Ancho 86, x = 109)
      pdf.setDrawColor(226, 232, 240);
      pdf.setFillColor(248, 250, 252);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(109, nextY, 86, upperContainerHeight, 1.5, 1.5, 'FD');
      
      pdf.setFont(fontPrimary, 'bold');
      pdf.setFontSize(8.0);
      pdf.setTextColor(15, 23, 42);
      pdf.text("JUSTIFICACIÓN OPERATIVA:", 113, nextY + 5.5);
      
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8.0);
      pdf.setTextColor(51, 65, 85);
      pdf.text(splitJustif, 113, nextY + 11);
      
      nextY += upperContainerHeight + 4;
    } else if (hasObs) {
      // Solo observaciones, a ancho completo
      const splitObs = pdf.splitTextToSize(textObs, 170);
      upperContainerHeight = 11 + splitObs.length * 4;
      
      pdf.setDrawColor(226, 232, 240);
      pdf.setFillColor(248, 250, 252);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(15, nextY, 180, upperContainerHeight, 1.5, 1.5, 'FD');
      
      pdf.setFont(fontPrimary, 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("OBSERVACIONES DE LA REQUISICIÓN:", 20, nextY + 5.5);
      
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(51, 65, 85);
      pdf.text(splitObs, 20, nextY + 11.5);
      
      nextY += upperContainerHeight + 4;
    } else if (hasJustif) {
      // Solo justificación, a ancho completo
      const splitJustif = pdf.splitTextToSize(textJustif, 170);
      upperContainerHeight = 11 + splitJustif.length * 4;
      
      pdf.setDrawColor(226, 232, 240);
      pdf.setFillColor(248, 250, 252);
      pdf.setLineWidth(0.3);
      pdf.roundedRect(15, nextY, 180, upperContainerHeight, 1.5, 1.5, 'FD');
      
      pdf.setFont(fontPrimary, 'bold');
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("JUSTIFICACIÓN OPERATIVA:", 20, nextY + 5.5);
      
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      pdf.text(splitJustif, 20, nextY + 11.5);
      
      nextY += upperContainerHeight + 4;
    }

    // --- TABLA DE ITEMS ---
    const tableY = nextY;
    
    // Cabecera de la tabla
    pdf.setFont(fontPrimary, 'bold');
    pdf.setFontSize(9.5);
    pdf.setTextColor(15, 23, 42);
    
    // Dibujar líneas superior e inferior de la cabecera de la tabla
    pdf.setDrawColor(15, 23, 42);
    pdf.setLineWidth(0.5);
    pdf.line(15, tableY, 195, tableY);
    
    pdf.text("C.COSTO", 16, tableY + 5);
    pdf.text("CLASIF.", 46, tableY + 5);
    pdf.text("DESCRIPCIÓN", 76, tableY + 5);
    pdf.text("CANT.", 145, tableY + 5, { align: 'right' });
    pdf.text("PAGO Bs ($)", 170, tableY + 5, { align: 'right' });
    pdf.text("PAGO USD ($)", 194, tableY + 5, { align: 'right' });
    
    pdf.line(15, tableY + 8, 195, tableY + 8);
    
    // Renglones de la tabla
    pdf.setFont(fontPrimary, 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(51, 65, 85);
    
    let currentY = tableY + 13;
    const items = renglones || [];
    
    items.forEach((item) => {
      // Ajuste de descripción si es muy larga
      const descText = item.descripcion || 'N/A';
      const descLines = pdf.splitTextToSize(descText, 60);
      
      // Mostrar Centro de Costo de la req
      const ccText = requisicionActiva.centro_costo || requisicionActiva.centroCosto || 'N/A';
      const ccLines = pdf.splitTextToSize(ccText, 28);
      
      // Mostrar Clasificación del renglón
      const clasifText = item.clasificacion || 'N/A';
      const clasifLines = pdf.splitTextToSize(clasifText, 28);
      
      // Altura requerida para este renglón
      const linesCount = Math.max(descLines.length, ccLines.length, clasifLines.length);
      const rowHeight = linesCount * 4 + 7;
      
      // Control de salto de página antes de dibujar el renglón
      if (currentY + rowHeight > 280) {
        pdf.addPage();
        // Encabezado de página
        pdf.setFont(fontPrimary, 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(100, 116, 139);
        pdf.text(`REQUISICIÓN DE RECURSOS: ${correlativoStr}`, 15, 12);
        pdf.line(15, 14, 195, 14);
        
        currentY = 22;
        
        pdf.setFont(fontPrimary, 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(15, 23, 42);
        pdf.line(15, currentY, 195, currentY);
        
        pdf.text("C.COSTO", 16, currentY + 5);
        pdf.text("CLASIF.", 46, currentY + 5);
        pdf.text("DESCRIPCIÓN", 76, currentY + 5);
        pdf.text("CANT.", 145, currentY + 5, { align: 'right' });
        pdf.text("PAGO Bs ($)", 170, currentY + 5, { align: 'right' });
        pdf.text("PAGO USD ($)", 194, currentY + 5, { align: 'right' });
        
        pdf.line(15, currentY + 8, 195, currentY + 8);
        currentY += 13;
      }
      
      // Renderizar columnas de texto multilínea
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(51, 65, 85);
      pdf.text(ccLines, 16, currentY);
      pdf.text(clasifLines, 46, currentY);
      pdf.text(descLines, 76, currentY);
      
      // Renderizar columnas simples
      pdf.text(`${item.cantidad_pedida || item.cant || 1} ${item.uni || item.unidad || ''}`, 145, currentY, { align: 'right' });
      
      // Calcular valores acumulados de pago (Bs o USD) para el ítem
      const hCompras = Array.isArray(item.historial_compras) ? item.historial_compras : [];
      const tieneCompras = hCompras.some(h => h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
      
      let totalPaidBs = 0;
      let totalPaidUsd = 0;
      
      if (tieneCompras) {
        hCompras.forEach(h => {
          if (h.tipo === 'JUSTIFICACION' || h.tipo === 'ANULACION') return;
          const monto = (Number(h.cant) || 0) * (Number(h.pu) || 0);
          const esBs = h.metodo_pago && (h.metodo_pago.toUpperCase().includes('BS') || h.metodo_pago.toUpperCase().includes('B/S'));
          if (esBs) {
            totalPaidBs += monto;
          } else {
            totalPaidUsd += monto;
          }
        });
      } else {
        const cantOri = Number(item.cantidad_pedida ?? item.cant) || 1;
        const puEst = Number(item.pu_estimado ?? item.precio_unitario ?? item.pu) || 0;
        totalPaidUsd = cantOri * puEst;
      }
      
      if (totalPaidBs > 0) {
        pdf.text(`$ ${totalPaidBs.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 170, currentY, { align: 'right' });
      } else {
        pdf.text("-", 170, currentY, { align: 'right' });
      }
      
      if (totalPaidUsd > 0) {
        pdf.text(`$ ${totalPaidUsd.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 194, currentY, { align: 'right' });
      } else {
        pdf.text("-", 194, currentY, { align: 'right' });
      }
      
      // Estado de Almacén/Entrega del ítem
      const statusAlmacen = item.estatus_almacen || (item.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras');
      const ubicacionVal = item.ubicacion_almacen || item.almacen_destino;
      let statusTextText = 'Pendiente';
      if (statusAlmacen === 'Ubicado' || statusAlmacen === 'asignado') {
        statusTextText = `En Almacén${ubicacionVal ? ` (${ubicacionVal})` : ''}`;
      } else if (statusAlmacen === 'entregado' || item.is_entregado === true || item.estado === 'entregado') {
        statusTextText = 'Entregado';
      }

      // Combinar Beneficiario y Estado de Almacén
      let metaLineParts = [];
      if (item.beneficiario) {
        metaLineParts.push(`Benef: ${item.beneficiario}`);
      }
      metaLineParts.push(`Entrega: ${statusTextText}`);
      const metaLineText = metaLineParts.join(' | ');

      pdf.setFont(fontPrimary, 'italic');
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139); // Slate-500
      pdf.text(metaLineText, 76, currentY + (descLines.length * 4));
      
      currentY += rowHeight;
      
      // Dibujar una sutil línea divisoria
      pdf.setDrawColor(241, 245, 249);
      pdf.setLineWidth(0.2);
      pdf.line(15, currentY - 1, 195, currentY - 1);
    });
    
    // --- CUADRO DE TOTALES (ALINEADO A LA DERECHA) ---
    let totalPagoBs = 0;
    let totalPagoUsd = 0;
    
    items.forEach(item => {
      const hCompras = Array.isArray(item.historial_compras) ? item.historial_compras : [];
      const tieneCompras = hCompras.some(h => h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
      
      let itemBs = 0;
      let itemUsd = 0;
      
      if (tieneCompras) {
        hCompras.forEach(h => {
          if (h.tipo === 'JUSTIFICACION' || h.tipo === 'ANULACION') return;
          const monto = (Number(h.cant) || 0) * (Number(h.pu) || 0);
          const esBs = h.metodo_pago && (h.metodo_pago.toUpperCase().includes('BS') || h.metodo_pago.toUpperCase().includes('B/S'));
          if (esBs) {
            itemBs += monto;
          } else {
            itemUsd += monto;
          }
        });
      } else {
        const cantOri = Number(item.cantidad_pedida ?? item.cant) || 1;
        const puEst = Number(item.pu_estimado ?? item.precio_unitario ?? item.pu) || 0;
        itemUsd = cantOri * puEst;
      }
      
      totalPagoBs += itemBs;
      totalPagoUsd += itemUsd;
    });

    const aplicaIva = requisicionActiva.con_iva !== false;
    const labelIva = aplicaIva ? "(Con IVA)" : "(Sin IVA)";
    const totalPagoBsConIva = totalPagoBs * (aplicaIva ? 1.16 : 1.00);
    const totalPagoUsdConIva = totalPagoUsd * (aplicaIva ? 1.16 : 1.00);
    
    let finalPagoBs = totalPagoBsConIva;
    let finalPagoUsd = totalPagoUsdConIva;
    
    if (totalPagoBs > 0 && totalPagoUsd === 0) {
      finalPagoBs = Number(requisicionActiva.total) || totalPagoBsConIva;
      finalPagoUsd = 0;
    } else if (totalPagoUsd > 0 && totalPagoBs === 0) {
      finalPagoUsd = Number(requisicionActiva.total) || totalPagoUsdConIva;
      finalPagoBs = 0;
    }
    
    const finalTotal = finalPagoBs + finalPagoUsd;

    // Asegurarse de que haya espacio para el cuadro de totales (altura 20)
    if (currentY + 25 > 280) {
      pdf.addPage();
      currentY = 20;
    }

    currentY += 5;
    const boxWidth = 70;
    const boxHeight = 20;
    const boxX = 195 - boxWidth;
    
    // Relleno Slate-100 para destacar la fila de TOTAL
    pdf.setFillColor(241, 245, 249); // Slate-100
    pdf.rect(boxX, currentY + 13, boxWidth, 7, 'F');
    
    // Línea divisora Slate-300
    pdf.setDrawColor(203, 213, 225); // Slate-300
    pdf.setLineWidth(0.2);
    pdf.line(boxX, currentY + 13, 195, currentY + 13);
    
    // Borde exterior
    pdf.setDrawColor(15, 23, 42); // Slate-900
    pdf.setLineWidth(0.4);
    pdf.rect(boxX, currentY, boxWidth, boxHeight);
    
    pdf.setFont(fontPrimary, 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(15, 23, 42);
    
    // Fila 1: Pago Bs
    pdf.text(`Pago Bs ${labelIva}`, boxX + 3, currentY + 4.5);
    pdf.text(`$ ${finalPagoBs.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 192, currentY + 4.5, { align: 'right' });
    
    // Fila 2: Pago USD
    pdf.text(`Pago USD ${labelIva}`, boxX + 3, currentY + 9.5);
    pdf.text(`$ ${finalPagoUsd.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 192, currentY + 9.5, { align: 'right' });
    
    // Fila 3: Total General (Destacado)
    pdf.setFont(fontPrimary, 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`TOTAL ${labelIva}`, boxX + 3, currentY + 17.5);
    pdf.text(`$ ${finalTotal.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 192, currentY + 17.5, { align: 'right' });
    


    // --- ENCABEZADOS Y NUMERACIÓN DE PÁGINAS ---
    const totalPages = pdf.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.setFont(fontPrimary, 'normal');
      pdf.setFontSize(8);
      pdf.setTextColor(148, 163, 184); // Slate-400
      pdf.text(`Página ${i} de ${totalPages}`, 195, 287, { align: 'right' });
    }

    // Guardar el PDF
    pdf.save(`REQ_${correlativoStr}.pdf`);
  };

  const generarGuiaChoferPDF = () => {
    if (!requisicionActiva) return;
    const doc = new jsPDF('p', 'pt', 'letter');
    const margins = 40;
    const pageWidth = doc.internal.pageSize.width;
    let y = 50;

    // --- LOGO / NOMBRE EMPRESA ---
    doc.setFontSize(14);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("TOTAL CLEAN C.A.", margins, y);
    doc.setFontSize(9);
    doc.setFont("Helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    y += 12;
    doc.text("J-303658587-0", margins, y);

    // FECHA AL LADO DERECHO
    doc.setFontSize(9);
    doc.setFont("Helvetica", "normal");
    doc.text(`Fecha: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, pageWidth - margins, 50, { align: 'right' });
    y += 35;

    // --- TÍTULO PRINCIPAL CENTRADO ---
    doc.setFontSize(16);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("GUÍA DE COMPRA PARA CHOFER", pageWidth / 2, y, { align: 'center' });
    y += 22;

    // --- NÚMERO DE REQUISICIÓN CENTRADO Y DESTAQUED ---
    doc.setFontSize(20);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(14, 165, 233); // Azul sky
    doc.text(requisicionActiva.correlativo || '', pageWidth / 2, y, { align: 'center' });
    y += 22;

    // --- PRIORIDAD DESTACADA Y CENTRADA ---
    const esEmergencia = requisicionActiva.prioridad === 'Emergencia';
    if (esEmergencia) {
      doc.setFontSize(11);
      doc.setTextColor(239, 68, 68); // Rojo
      doc.setFont("Helvetica", "bold");
      doc.text("🚨 COMPRA DE EMERGENCIA (ATENCIÓN INMEDIATA) 🚨", pageWidth / 2, y, { align: 'center' });
    } else {
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139); // Gris
      doc.setFont("Helvetica", "normal");
      doc.text("Prioridad: Normal", pageWidth / 2, y, { align: 'center' });
    }

    y += 15;
    doc.setDrawColor(226, 232, 240);
    doc.line(margins, y, pageWidth - margins, y);
    y += 20;

    // --- RECUADRO DE DATOS ---
    doc.setFillColor(248, 250, 252);
    doc.rect(margins, y, pageWidth - (margins * 2), 65, "F");
    doc.setDrawColor(226, 232, 240);
    doc.rect(margins, y, pageWidth - (margins * 2), 65, "S");

    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.setFont("Helvetica", "bold");
    
    // Fila 1 del recuadro
    doc.text("GERENCIA / DEPTO:", margins + 15, y + 20);
    doc.text("SOLICITANTE:", margins + 280, y + 20);
    
    // Fila 2 del recuadro
    doc.text("RESPONSABLE COMPRA:", margins + 15, y + 45);
    doc.text("CENTRO DE COSTO:", margins + 280, y + 45);

    doc.setFont("Helvetica", "normal");
    doc.setTextColor(15, 23, 42);
    doc.text(requisicionActiva.gerencia || 'Compras', margins + 130, y + 20);
    doc.text(requisicionActiva.solicitante || '---', margins + 380, y + 20);
    doc.text(requisicionActiva.asignado_nombre || 'Sin asignar', margins + 150, y + 45);
    doc.text(requisicionActiva.centro_costo || '---', margins + 395, y + 45);

    y += 95;

    // --- TABLA DE ITEMS ---
    doc.setFontSize(11);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("Listado de Materiales por Comprar", margins, y);
    y += 15;

    const headers = [["C.COSTO", "CATEGORÍA", "DESCRIPCIÓN", "SOLICITADA", "COMPRADA", "PENDIENTE"]];
    const data = renglones.map(r => [
      requisicionActiva.centro_costo || '---',
      r.categoria || 'Generales',
      r.descripcion || '',
      `${r.cantidad_pedida} ${r.uni || r.unidad || ''}`,
      `${r.cantidad_comprada || 0} ${r.uni || r.unidad || ''}`,
      `${r.cantidad_pendiente || 0} ${r.uni || r.unidad || ''}`
    ]);

    autoTable(doc, {
      startY: y,
      head: headers,
      body: data,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 100 },
        1: { cellWidth: 100 },
        2: { cellWidth: 200 },
        3: { cellWidth: 60, halign: 'center' },
        4: { cellWidth: 60, halign: 'center' },
        5: { cellWidth: 60, halign: 'center', fontStyle: 'bold' }
      }
    });

    y = doc.lastAutoTable.finalY + 30;

    // --- SECCIÓN DE OBSERVACIONES ---
    const textObs = obtenerTextoObservaciones(requisicionActiva.observaciones);
    doc.setFontSize(10);
    doc.setFont("Helvetica", "bold");
    doc.setTextColor(15, 23, 42);
    doc.text("Observaciones de la Requisición:", margins, y);
    y += 15;
    
    doc.setFontSize(8);
    doc.setFont("Helvetica", "normal");
    doc.setTextColor(51, 65, 85);
    
    // Ajustar texto multilínea al ancho de página
    const splitObs = doc.splitTextToSize(textObs, pageWidth - (margins * 2));
    doc.text(splitObs, margins, y);
    
    // Ajustar altura dinámica según cantidad de líneas de observaciones
    y += splitObs.length * 11 + 45;

    // --- SECCIÓN DE FIRMAS ---
    doc.setDrawColor(203, 213, 225);
    doc.line(margins + 50, y, margins + 200, y);
    doc.line(pageWidth - margins - 200, y, pageWidth - margins - 50, y);
    y += 15;
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("ENTREGADO POR (COMPRAS)", margins + 125, y, { align: 'center' });
    doc.text("RECIBIDO POR (CHOFER)", pageWidth - margins - 125, y, { align: 'center' });

    doc.save(`Guia_Chofer_${requisicionActiva.correlativo}.pdf`);
  };

  const liberarPartidasFondos = async (requisicionId) => {
    try {
      let correlativo = null;
      if (requisicionId) {
        const { data: req } = await supabase.from('requisiciones').select('correlativo_req').eq('id', requisicionId).single();
        correlativo = req?.correlativo_req;
      }

      let query = supabase.from('partidas_fondos').update({
        status: 'Disponible',
        requisicion_id: null,
        codigo_ticket: null,
        emisor_nombre: null
      });

      if (requisicionId && correlativo) {
        query = query.or(`requisicion_id.eq.${requisicionId},codigo_ticket.eq.${correlativo}`);
      } else if (requisicionId) {
        query = query.eq('requisicion_id', requisicionId);
      } else if (correlativo) {
        query = query.eq('codigo_ticket', correlativo);
      } else {
        return;
      }

      const { error } = await query;
      if (error) throw error;
    } catch (err) {
      console.error("Error al liberar partidas:", err.message);
    }
  };

  const actualizarTotalesSolicitud = async (requisicionId) => {
    try {
      // 1. Buscar la solicitud vinculada a esta requisición
      const { data: partidasRel } = await supabase
        .from('partidas_fondos')
        .select('solicitud_id')
        .eq('requisicion_id', requisicionId)
        .limit(1);

      if (!partidasRel || partidasRel.length === 0) return;
      const solicitudId = partidasRel[0].solicitud_id;

      // 2. Obtener todas las partidas de esa solicitud con su data de compra
      const { data: todasLasPartidas } = await supabase
        .from('partidas_fondos')
        .select('*, requisiciones(items)')
        .eq('solicitud_id', solicitudId);

      if (!todasLasPartidas) return;

      let montoEstimado = 0;
      let montoEjecutado = 0;
      let montoPendiente = 0;

      todasLasPartidas.forEach(p => {
        const estRow = (parseFloat(p.pu_bs) || parseFloat(p.pu_usd) || 0) * (parseFloat(p.cantidad) || 1);
        montoEstimado += estRow;

        let ejecutadoRow = 0;
        let pendienteRow = estRow;

        if (p.requisiciones && p.requisiciones.items) {
          const itemReq = p.requisiciones.items.find(item =>
            item.descripcion === p.descripcion &&
            (item.cantidad_pedida === p.cantidad || item.cant === p.cantidad)
          );

          if (itemReq) {
            ejecutadoRow = (itemReq.historial_compras || []).reduce((sum, h) => {
              if (h.tipo === 'JUSTIFICACION') return sum;
              return sum + ((parseFloat(h.cant) || 0) * (parseFloat(h.pu) || 0));
            }, 0);

            const cantPend = parseFloat(itemReq.cantidad_pendiente ?? itemReq.cant) || 0;
            const puEst = parseFloat(itemReq.pu_estimado ?? itemReq.pu) || 0;
            pendienteRow = cantPend * puEst;
          }
        }

        montoEjecutado += ejecutadoRow;
        montoPendiente += pendienteRow;
      });

      // 3. Persistir en la tabla solicitudes_fondos
      const payload = {
        monto_estimado: montoEstimado,
        monto_ejecutado: montoEjecutado,
        monto_pendiente: montoPendiente,
        diferencia_final: montoEstimado - montoEjecutado,
        status: montoPendiente === 0 ? 'FINALIZADA' : 'ACTIVA'
      };

      await supabase.from('solicitudes_fondos').update(payload).eq('id', solicitudId);

    } catch (err) {
      console.error("Error sincronizando totales de solicitud:", err.message);
    }
  };

  const anularRequisicion = async (id) => {
    toast((t) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '0.9rem' }}>¿Estás seguro de ANULAR esta requisición? Los renglones asociados en Fondos quedarán disponibles nuevamente.</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { toast.dismiss(t.id); ejecutarAnulacion(id); }}
            style={{ padding: '4px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            ANULAR
          </button>
          <button onClick={() => toast.dismiss(t.id)} style={{ padding: '4px 12px', background: '#f1f5f9', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>CANCELAR</button>
        </div>
      </div>
    ), { duration: 6000 });
  };

  const ejecutarAnulacion = async (id) => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('requisiciones')
        .update({ estado_aprobacion: 'ANULADA', aprobacion_nombre: 'REQ. ANULADA' })
        .eq('id', id);
      if (error) throw error;

      await liberarPartidasFondos(id);

      // NOTIFICAR AL SOLICITANTE
      const reqAnulada = historial.find(h => h.id === id);
      if (reqAnulada?.user_id) {
        await enviarNotificacion(reqAnulada.user_id, `Tu Requisición ${reqAnulada.correlativo} ha sido ANULADA.`, 'Anulación');
      }

      setHistorial(prev => prev.filter(req => req.id !== id));
      toast.success('Requisición ANULADA correctamente.');
    } catch (err) { toast.error(err.message); } finally { setLoading(false); }
  };

  const actualizarFila = (id, campo, valor) => {
    setRenglones(prev => prev.map(f => {
      if (f.id === id) {
        let v = valor;
        if (campo === 'compra_actual_pu' || campo === 'compra_actual_cant') {
          if (valor === '') v = '';
          else v = Math.max(0, Number(valor) || 0);
        }

        const act = { ...f, [campo]: v };

        // CÁLCULO EN TIEMPO REAL: TOTAL $
        const c = campo === 'compra_actual_cant' ? v : (act.compra_actual_cant || 0);
        const p = campo === 'compra_actual_pu' ? v : (act.compra_actual_pu || 0);
        act.total = Number(c) * Number(p);

        // Alerta de precio si existe referencia
        const descKey = (f.descripcion || '').trim().toUpperCase();
        const ref = descKey ? preciosReferencia[descKey] : null;
        if (campo === 'compra_actual_pu' && v > 0 && ref) {
          const variacion = ((v - ref) / ref) * 100;
          act.variacion_precio = variacion;
          act.precio_ref_encontrado = ref;
        }

        return { ...act, hasChanges: true };
      }
      return f;
    }));
  };

  const toggleAlmacen = async (id, currentStatus) => {
    const nuevoEstado = currentStatus === 'Por_Clasificar_Almacen' || currentStatus === 'Ubicado' 
      ? 'Pendiente_Compras' 
      : 'Por_Clasificar_Almacen';
      
    const nuevosRenglones = renglones.map(r => {
      if (r.id === id) {
        const nuevoHistorial = Array.isArray(r.historial_compras)
          ? r.historial_compras.map(h => {
              if (h.tipo === 'JUSTIFICACION' || h.tipo === 'ANULACION' || h.tipo === 'DIRECTRIZ') return h;
              const currentSubStatus = h.estatus_almacen || (h.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras');
              if (currentSubStatus !== 'Ubicado') {
                return {
                  ...h,
                  estatus_almacen: nuevoEstado,
                  ubicacion_almacen: nuevoEstado === 'Pendiente_Compras' ? null : h.ubicacion_almacen
                };
              }
              return h;
            })
          : r.historial_compras;

        return { 
          ...r, 
          estatus_almacen: nuevoEstado,
          ubicacion_almacen: nuevoEstado === 'Pendiente_Compras' ? null : r.ubicacion_almacen,
          historial_compras: nuevoHistorial
        };
      }
      return r;
    });
    setRenglones(nuevosRenglones);

    try {
      const { error } = await supabase
        .from('requisiciones')
        .update({ items: nuevosRenglones })
        .eq('id', editandoId);
      if (error) throw error;
      toast.success(nuevoEstado === 'Por_Clasificar_Almacen' ? "Enviado a Clasificación de Almacén" : "Devuelto a Pendiente en Compras");
    } catch (err) {
      toast.error("Error al actualizar estado de almacén: " + err.message);
    }
  };

  const toggleAlmacenSubRow = async (renglonId, historyIndex, currentStatus) => {
    const nuevoEstado = currentStatus === 'Por_Clasificar_Almacen' || currentStatus === 'Ubicado' 
      ? 'Pendiente_Compras' 
      : 'Por_Clasificar_Almacen';

    const nuevosRenglones = renglones.map(r => {
      if (r.id === renglonId) {
        const nuevoHistorial = [...(r.historial_compras || [])];
        if (nuevoHistorial[historyIndex]) {
          nuevoHistorial[historyIndex] = { 
            ...nuevoHistorial[historyIndex], 
            estatus_almacen: nuevoEstado,
            ubicacion_almacen: nuevoEstado === 'Pendiente_Compras' ? null : nuevoHistorial[historyIndex].ubicacion_almacen
          };
        }
        return { ...r, historial_compras: nuevoHistorial };
      }
      return r;
    });
    setRenglones(nuevosRenglones);

    try {
      const { error } = await supabase
        .from('requisiciones')
        .update({ items: nuevosRenglones })
        .eq('id', editandoId);
      if (error) throw error;
      toast.success(nuevoEstado === 'Por_Clasificar_Almacen' ? "Enviado a Clasificación de Almacén" : "Devuelto a Pendiente en Compras");
    } catch (err) {
      toast.error("Error al actualizar sub-fila: " + err.message);
    }
  };

  const handleKeyDown = (e, id, currentField) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const sequence = ['doc_numero', 'proveedor', 'cant', 'pu', 'save'];
      const nextIdx = sequence.indexOf(currentField) + 1;

      if (nextIdx < sequence.length) {
        const nextField = sequence[nextIdx];
        inputRefs.current[id]?.[nextField]?.focus();
      } else if (currentField === 'save') {
        guardarUnicoRenglon(id);
      }
    }
  };

  const guardarUnicoRenglon = async (id, overrideValues = null) => {
    if (loading) return;
    const item = renglones.find(r => r.id === id);
    if (!item) return;
    if (!overrideValues && !item.hasChanges) return;

    // VALIDACIÓN DE DATOS OBLIGATORIOS (CANTIDAD, NÚMERO Y PROVEEDOR)
    const cantProcesar = Number(item.compra_actual_cant || 0);
    if (cantProcesar <= 0) {
      toast.error("Error: Debe ingresar una CANTIDAD REAL mayor a 0 para procesar la compra.");
      return;
    }
    if (cantProcesar > item.cantidad_pendiente) {
      toast.error(`No puede comprar más de la cantidad pendiente (${item.cantidad_pendiente})`, { id: 'error-cantidad' });
      return;
    }
    if (!item.proveedor_seleccionado_id) {
      toast.error("Error: Debe seleccionar un PROVEEDOR para procesar la compra.");
      return;
    }

    if (overrideValues) {
      if (!overrideValues.docNumero || !overrideValues.docNumero.trim()) {
        toast.error("Error: El número de documento es obligatorio para procesar la compra.");
        return;
      }
    }

    // Si no tenemos el soporte adjunto ni su nombre/etiqueta, lo pedimos con un toast interactivo
    if (!overrideValues) {
      toast((t) => (
        <FormularioAdjuntoToast
          t={t}
          item={item}
          cantProcesar={cantProcesar}
          renglones={renglones}
          requisicionActiva={requisicionActiva}
          proveedores={proveedores}
          historial={historial}
          onPreviewSoporte={(previewData) => setSoportePreview(previewData)}
          onConfirm={(values) => {
            toast.dismiss(t.id);
            guardarUnicoRenglon(id, values);
          }}
          onCancel={() => toast.dismiss(t.id)}
        />
      ), { duration: 60000 });
      return;
    }

    setLoading(true);
    try {
      // SUBIR SOPORTE AL STORAGE BUCKET facturas o vincular duplicado
      let uploadedFileObj = null;
      if (overrideValues?.duplicateUrl) {
        uploadedFileObj = {
          url: overrideValues.duplicateUrl,
          etiqueta: overrideValues.fileName || 'Soporte Factura Existente'
        };
      } else if (overrideValues?.file) {
        const file = overrideValues.file;
        const customName = overrideValues.fileName || file.name.split('.')[0] || 'Soporte';
        const fileExt = file.name.split('.').pop();
        
        // Subida a VPS Linux con nomenclatura sanitaria: id_requisicion_NroFactura_nombreArticulo.ext
        const cleanCorrelativo = requisicionActiva?.correlativo || 'REQ';
        const cleanDoc = overrideValues.docNumero || 'SINDOC';
        const cleanDesc = item.descripcion || 'Articulo';

        let publicUrl = null;
        try {
          const uploadRes = await subirArchivoAVps(file, {
            requisicionId: cleanCorrelativo,
            nroFactura: cleanDoc,
            nombreArticulo: cleanDesc
          });
          publicUrl = uploadRes.url;
        } catch (errStorage) {
          console.warn("Aviso upload VPS Compras:", errStorage);
          try {
            publicUrl = await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            });
          } catch {
            // ignore
          }
        }

        uploadedFileObj = {
          url: publicUrl,
          etiqueta: customName,
          name: file.name
        };
      }

      // Preparar la nueva transacción
      const uuidTransaccion = (typeof self !== 'undefined' && self.crypto && typeof self.crypto.randomUUID === 'function')
        ? self.crypto.randomUUID()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });
      const nuevaTransaccion = {
        id: uuidTransaccion,
        fecha: new Date().toISOString(),
        cant: cantProcesar,
        pu: item.compra_actual_pu,
        metodo_pago: item.metodo_pago_actual || '$ / BS',
        proveedor_id: item.proveedor_seleccionado_id || null,
        proveedor_nombre: proveedores.find(p => String(p.id) === String(item.proveedor_seleccionado_id))?.razon_social || 'Desconocido',
        usuario_id: currentUser?.id,
        usuario_nombre: `${currentUser?.nombre} ${currentUser?.apellido}`,
        doc_tipo: overrideValues?.docTipo || item.doc_tipo_actual || 'FAC',
        doc_numero: overrideValues?.docNumero || item.doc_numero_actual || '',
        estatus_almacen: 'Pendiente_Compras',
        ubicacion_almacen: null,
        factura_url: uploadedFileObj?.url || overrideValues?.duplicateUrl || null
      };

      const nuevaCantComprada = (item.cantidad_comprada || 0) + cantProcesar;
      const nuevaCantPendiente = Math.max(0, item.cantidad_pedida - nuevaCantComprada);

      // LÓGICA DE STATUS CON CRÉDITO (NC)
      let nuevoStatus = item.status;
      const esCredito = (overrideValues?.docTipo || item.doc_tipo_actual) === 'NC';

      if (esCredito) {
        nuevoStatus = 'POR PAGAR (NC)';
      } else {
        const tieneCreditosPrevios = (item.historial_compras || []).some(h => h.doc_tipo === 'NC' || h.metodo_pago?.includes('CRÉDITO'));
        if (nuevaCantPendiente === 0) {
          nuevoStatus = tieneCreditosPrevios ? 'POR PAGAR (NC)' : 'Completado';
        } else if (nuevaCantComprada > 0) {
          nuevoStatus = 'Parcial';
        }
      }

      if (esCredito) {
        nuevaTransaccion.metodo_pago = 'CRÉDITO (NC)';
      }

      const renglonProcesado = {
        ...item,
        cantidad_comprada: nuevaCantComprada,
        cantidad_pendiente: nuevaCantPendiente,
        historial_compras: [...(item.historial_compras || []), nuevaTransaccion],
        status: nuevoStatus,
        pu: item.compra_actual_pu || item.pu,
        compra_actual_cant: 0,
        doc_tipo: overrideValues?.docTipo || item.doc_tipo_actual || 'FAC',
        doc_numero: overrideValues?.docNumero || item.doc_numero_actual || '',
        doc_numero_actual: '', // LIMPIAR DESPUÉS DE GUARDAR
        proveedor_seleccionado_id: '', // LIMPIAR DESPUÉS DE GUARDAR
        hasChanges: false,
        estado_item: 'comprado',
        proveedor: nuevaTransaccion.proveedor_nombre,
        factura_num: nuevaTransaccion.doc_numero,
        monto_real: (Number(cantProcesar) || 0) * (Number(item.compra_actual_pu) || Number(item.pu) || 0),
        fecha_compra: nuevaTransaccion.fecha
      };

      // Actualizar en el estado local todos los renglones
      const nuevosRenglones = renglones.map(r => r.id === id ? renglonProcesado : r);

      // Recalcular Totales de la Requisición (para la DB)
      const totalDinamicoReal = nuevosRenglones.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0)), 0);
        const estimadoPendiente = (Number(r.cantidad_pendiente) || 0) * Number(r.pu_estimado || 0);
        return acc + ejecutadoItem + estimadoPendiente;
      }, 0);

      const totalEjecutadoReal = nuevosRenglones.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        return acc + ejecutadoItem;
      }, 0);

      // Obtener facturas existentes y sincronizar facturas_url sin duplicar
      let nuevasUrls = [...facturasUrls];
      if (uploadedFileObj?.url) {
        const { data: currentReq } = await supabase.from('requisiciones').select('facturas_url').eq('id', editandoId).single();
        const urlsActuales = currentReq?.facturas_url || facturasUrls || [];
        const cleanTargetUrl = extraerUrlLimpia(uploadedFileObj.url);

        const yaExisteEnFacturas = urlsActuales.some(existing => {
          const u = extraerUrlLimpia(existing);
          if (!u || !cleanTargetUrl) return false;
          if (u === cleanTargetUrl) return true;
          if (u.startsWith('data:') && cleanTargetUrl.startsWith('data:')) {
            return u.length === cleanTargetUrl.length && u.slice(0, 80) === cleanTargetUrl.slice(0, 80);
          }
          return u.split('?')[0].toLowerCase() === cleanTargetUrl.split('?')[0].toLowerCase();
        });

        if (!yaExisteEnFacturas) {
          // Solo se agrega si no existía previamente en la cabecera
          nuevasUrls = [...urlsActuales, uploadedFileObj];
        } else {
          // Ya existe en facturas_url: conservar la lista sin duplicar tarjeta
          nuevasUrls = [...urlsActuales];
        }

        // Deduplicación preventiva de toda la lista
        const mapUnicas = new Map();
        for (const it of nuevasUrls) {
          const u = extraerUrlLimpia(it);
          if (u) {
            const key = u.startsWith('data:') ? `b64_${u.length}_${u.slice(0, 80)}` : u.split('?')[0].toLowerCase();
            if (!mapUnicas.has(key)) {
              mapUnicas.set(key, it);
            }
          } else {
            mapUnicas.set(Math.random().toString(), it);
          }
        }
        nuevasUrls = Array.from(mapUnicas.values());
        setFacturasUrls(nuevasUrls);
      }

      const updatePayload = {
        items: nuevosRenglones,
        total_bs: totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00),
        total_ejecutado: totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00),
        facturas_url: nuevasUrls
      };

      const { error } = await supabase
        .from('requisiciones')
        .update(updatePayload)
        .eq('id', editandoId);

      if (error) throw error;

      setRenglones(nuevosRenglones);

      // Sincronizar en historial y requisicionActiva
      setHistorial(prev => prev.map(req => {
        if (req.id === editandoId) {
          return {
            ...req,
            items: nuevosRenglones,
            facturas_url: nuevasUrls,
            total_bs: totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00),
            total_ejecutado: totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00)
          };
        }
        return req;
      }));

      if (requisicionActiva) {
        setRequisicionActiva(prev => prev ? {
          ...prev,
          items: nuevosRenglones,
          facturas_url: nuevasUrls,
          total_bs: totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00),
          total_ejecutado: totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00)
        } : null);
      }

      await actualizarTotalesSolicitud(editandoId);
      toast.success("Ítem guardado con éxito.");
    } catch (err) {
      toast.error("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const renombrarAdjunto = async (idx, nuevoNombre) => {
    const nuevasUrls = [...facturasUrls];
    const item = nuevasUrls[idx];

    // Si es un string (viejo formato), convertir a objeto
    if (typeof item === 'string') {
      nuevasUrls[idx] = { url: item, etiqueta: nuevoNombre };
    } else {
      nuevasUrls[idx] = { ...item, etiqueta: nuevoNombre };
    }

    setFacturasUrls(nuevasUrls);
    try {
      await supabase.from('requisiciones').update({ facturas_url: nuevasUrls }).eq('id', editandoId);
      setHistorial(prev => prev.map(req => {
        if (req.id === editandoId) {
          return {
            ...req,
            facturas_url: nuevasUrls
          };
        }
        return req;
      }));
      setRequisicionActiva(prev => prev ? {
        ...prev,
        facturas_url: nuevasUrls
      } : null);
    } catch (err) { console.error(err); }
  };

  const eliminarSoporteReal = async (idx, url) => {
    toast((t) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '0.9rem' }}>¿Está seguro de eliminar permanentemente este soporte? Se borrará tanto del registro como del servidor.</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { toast.dismiss(t.id); ejecutarEliminacionSoporte(idx, url); }}
            style={{ padding: '4px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            ELIMINAR
          </button>
          <button onClick={() => toast.dismiss(t.id)} style={{ padding: '4px 12px', background: '#f1f5f9', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>CANCELAR</button>
        </div>
      </div>
    ), { duration: 5000 });
  };

  const ejecutarEliminacionSoporte = async (idx, url) => {
    try {
      setUploading(true);
      const cleanUrl = extraerUrlLimpia(url) || (typeof url === 'string' ? url : '');
      let bucketName = '';
      if (cleanUrl.includes('comprobantes')) bucketName = 'comprobantes';
      else if (cleanUrl.includes('facturas')) bucketName = 'facturas';
      else if (cleanUrl.includes('requisiciones_soporte')) bucketName = 'requisiciones_soporte';

      let filePath = '';
      if (bucketName && cleanUrl) {
        const searchStr = bucketName + '/';
        const bIndex = cleanUrl.indexOf(searchStr);
        if (bIndex !== -1) {
          filePath = cleanUrl.substring(bIndex + searchStr.length).split('?')[0];
        } else {
          filePath = cleanUrl.split('?')[0];
        }
      }

      if (bucketName && filePath && !cleanUrl.startsWith('data:')) {
        const { error: storageError } = await supabase.storage
          .from(bucketName)
          .remove([filePath]);

        if (storageError) console.warn("Aviso: El archivo físico no se pudo borrar (puede que no exista):", storageError.message);
      }

      const nuevasUrls = facturasUrls.filter((_, i) => i !== idx);
      let dbError = null;
      for (let intento = 1; intento <= 3; intento++) {
        const { error } = await supabase
          .from('requisiciones')
          .update({ facturas_url: nuevasUrls })
          .eq('id', editandoId);

        if (!error) {
          dbError = null;
          break;
        }
        dbError = error;
        if (error.message && (error.message.includes('timeout') || error.code === '57014')) {
          await new Promise(r => setTimeout(r, 600));
        } else {
          break;
        }
      }

      if (dbError) throw dbError;

      setFacturasUrls(nuevasUrls);
      setHistorial(prev => prev.map(req => {
        if (req.id === editandoId) {
          return {
            ...req,
            facturas_url: nuevasUrls
          };
        }
        return req;
      }));
      setRequisicionActiva(prev => prev ? {
        ...prev,
        facturas_url: nuevasUrls
      } : null);
      toast.success("Soporte eliminado físicamente.");
    } catch (err) {
      toast.error("Error al eliminar soporte: " + err.message);
    } finally {
      setUploading(false);
    }
  };

  const subirFactura = async (event) => {
    try {
      setUploading(true);
      const files = Array.from(event.target.files);
      if (!files || files.length === 0) return;

      for (const file of files) {
        if (file.size > 5 * 1024 * 1024) {
          toast.error(`El archivo "${file.name}" supera el límite de 5MB. Por favor, redúzcalo antes de subirlo.`);
          setUploading(false);
          event.target.value = '';
          return;
        }
      }

      const uploadPromises = files.map(async (file, index) => {
        const cleanCorrelativo = requisicionActiva?.correlativo || 'REQ';
        const firstItem = renglones.find(r => r.compra_actual_cant > 0) || renglones[0] || {};
        const cleanDoc = firstItem.doc_numero_actual || 'SOPORTE';
        const cleanDesc = firstItem.descripcion || `Articulo_${index + 1}`;

        let publicUrl = null;
        try {
          // Subida a VPS Linux con nomenclatura sanitaria: id_requisicion_NroFactura_nombreArticulo.ext
          const uploadRes = await subirArchivoAVps(file, {
            requisicionId: cleanCorrelativo,
            nroFactura: cleanDoc,
            nombreArticulo: cleanDesc
          });
          publicUrl = uploadRes.url;
        } catch (err) {
          console.warn("Aviso upload VPS Compras:", err);
          try {
            publicUrl = await new Promise((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(reader.result);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(file);
            });
          } catch {
            // ignore
          }
        }

        const cleanLabel = file.name ? file.name.replace(/\.[^/.]+$/, "") : (cleanDoc !== 'SOPORTE' ? cleanDoc : `Soporte ${index + 1}`);
        return {
          url: publicUrl || '',
          etiqueta: cleanLabel,
          name: file.name
        };
      });

      const nuevasDescargas = await Promise.all(uploadPromises);

      // RECARGAR DATA ACTUAL PARA EVITAR SOBREESCRIBIR
      const { data: currentReq } = await supabase.from('requisiciones').select('facturas_url').eq('id', editandoId).single();
      const urlsActuales = currentReq?.facturas_url || [];
      const nuevasUrls = [...urlsActuales, ...nuevasDescargas.filter(d => d.url && d.url.length > 5)];

      setFacturasUrls(nuevasUrls);

      // Actualizar inmediatamente en la BD
      const { error: updateError } = await supabase
        .from('requisiciones')
        .update({ facturas_url: nuevasUrls })
        .eq('id', editandoId);

      if (updateError) throw updateError;

      setHistorial(prev => prev.map(req => {
        if (req.id === editandoId) {
          return {
            ...req,
            facturas_url: nuevasUrls
          };
        }
        return req;
      }));
      setRequisicionActiva(prev => prev ? {
        ...prev,
        facturas_url: nuevasUrls
      } : null);

      toast.success("Facturas/Soportes cargados y guardados correctamente.");
      event.target.value = ''; // Limpiar el input
    } catch (error) {
      toast.error("Error al subir facturas: " + error.message);
    } finally {
      setUploading(false);
    }
  };

  const enviarNotificacion = async (usuario_id, mensaje, tipo = 'Sistema', requisicion_id = null) => {
    if (!usuario_id || usuario_id === currentUser?.id) return;
    try {
      await supabase.from('notificaciones').insert([{
        usuario_id,
        mensaje,
        tipo,
        leido: false,
        requisicion_id
      }]);
    } catch (err) {
      console.error("Error enviando notificación:", err);
    }
  };

  const guardarObservacionesDirecto = async () => {
    if (!editandoId) return;
    setLoading(true);
    try {
      const { error } = await supabase
        .from('requisiciones')
        .update({ observaciones: obsTemporal, leido_compras_at: new Date().toISOString() })
        .eq('id', editandoId)
        .select();
      if (error) throw error;

      // Registrar en logs de auditoría
      const nombreUsuario = `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Compras';
      await supabase.from('requisicion_logs').insert({
        requisicion_id: editandoId,
        usuario_id: currentUser?.id || null,
        usuario_nombre: nombreUsuario,
        accion: 'OBSERVACION',
        comentario: `Observación registrada: "${obsTemporal}"`
      });

      // NOTIFICAR AL SOLICITANTE
      if (requisicionActiva?.user_id) {
        await enviarNotificacion(requisicionActiva.user_id, `Compras dejó una observación en tu REQ ${requisicionActiva.correlativo}`, 'Observación');
      }

      setRequisicionActiva(prev => ({ ...prev, observaciones: obsTemporal }));
      setHistorial(prev => prev.map(req => req.id === editandoId ? { ...req, observaciones: obsTemporal } : req));
      setEditandoObs(false);
      toast.success('Observaciones actualizadas correctamente.');
    } catch (err) {
      toast.error("Error al actualizar observaciones: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const guardarJustificacion = async () => {
    if (!motivoRetraso || !comentarioRetraso) return toast.error("Por favor complete el motivo y el comentario.");

    setLoading(true);
    try {
      const nuevaJustificacion = {
        fecha: new Date().toISOString(),
        tipo: 'JUSTIFICACION',
        motivo: motivoRetraso,
        comentario: comentarioRetraso,
        usuario_id: currentUser?.id,
        usuario_nombre: `${currentUser?.nombre} ${currentUser?.apellido}`
      };

      const renglonesActualizados = renglones.map(r => {
        if (r.id === itemParaJustificar.id) {
          return {
            ...r,
            historial_compras: [...(r.historial_compras || []), nuevaJustificacion]
          };
        }
        return r;
      });

      // Guardar inmediatamente en la base de datos para que sea visible en tiempo real
      console.log("Intentando guardar justificación para ID:", editandoId, "Items:", renglonesActualizados);

      const { data, error } = await supabase
        .from('requisiciones')
        .update({ items: renglonesActualizados })
        .eq('id', editandoId)
        .select();

      if (error) {
        console.error("Error de Supabase:", error);
        throw error;
      }

      console.log("Respuesta de guardado:", data);

      setRenglones(renglonesActualizados);
      setShowJustificacionModal(false);
      setMotivoRetraso('');
      setComentarioRetraso('');
      toast.success("Justificación guardada correctamente.");
    } catch (err) {
      toast.error("Error guardando justificación: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const ejecutarAnulacionFila = async () => {
    if (!motivoAnulacion || !comentarioAnulacion) return toast.error("Por favor complete el motivo y el comentario de la anulación.");

    setLoading(true);
    try {
      const nuevaAnulacion = {
        fecha: new Date().toISOString(),
        tipo: 'ANULACION',
        motivo: motivoAnulacion,
        comentario: comentarioAnulacion,
        cant: itemParaAnular.cantidad_pendiente,
        usuario_id: currentUser?.id,
        usuario_nombre: `${currentUser?.nombre} ${currentUser?.apellido}`
      };

      const renglonesActualizados = renglones.map(r => {
        if (r.id === itemParaAnular.id) {
          return {
            ...r,
            anulado: true,
            cantidad_pendiente: 0,
            status: 'Completado',
            historial_compras: [...(r.historial_compras || []), nuevaAnulacion]
          };
        }
        return r;
      });

      // Recalcular Totales de la Requisición
      const totalDinamicoReal = renglonesActualizados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        const estimadoPendiente = (Number(r.cantidad_pendiente) || 0) * Number(r.pu_estimado || r.pu || 0);
        return acc + ejecutadoItem + estimadoPendiente;
      }, 0);

      const totalEjecutadoReal = renglonesActualizados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        return acc + ejecutadoItem;
      }, 0);

      const totalConIVA = totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);
      const ejecutadoConIVA = totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);

      // Determinar si toda la requisición quedó completa después de esto
      const algunoComprado = renglonesActualizados.some(r => (r.cantidad_comprada || 0) > 0);
      const todasCompletas = renglonesActualizados.every(r => r.cantidad_pendiente === 0);

      let nuevoStatusCompra = requisicionActiva.status_compra || 'En espera';
      if (todasCompletas) nuevoStatusCompra = 'Completado';
      else if (algunoComprado) nuevoStatusCompra = 'Parcial';

      const updatePayload = {
        items: renglonesActualizados,
        total_bs: totalConIVA,
        total_ejecutado: ejecutadoConIVA,
        status_compra: nuevoStatusCompra
      };

      if (nuevoStatusCompra === 'Completado' || nuevoStatusCompra === 'COMPLETADO') {
        updatePayload.f_finalizado = new Date().toISOString();
      }

      const { error } = await supabase
        .from('requisiciones')
        .update(updatePayload)
        .eq('id', editandoId);

      if (error) throw error;

      setRenglones(renglonesActualizados);
      setRequisicionActiva(prev => ({ 
        ...prev, 
        items: renglonesActualizados,
        status_compra: nuevoStatusCompra,
        f_finalizado: nuevoStatusCompra === 'Completado' ? updatePayload.f_finalizado : prev.f_finalizado
      }));

      // Sincronizar con el historial en la lista principal
      setHistorial(prev => prev.map(h => h.id === editandoId ? {
        ...h,
        items: renglonesActualizados,
        detalles: renglonesActualizados,
        status_compra: nuevoStatusCompra,
        f_finalizado: nuevoStatusCompra === 'Completado' ? updatePayload.f_finalizado : h.f_finalizado
      } : h));

      await actualizarTotalesSolicitud(editandoId);

      setShowAnulacionModal(false);
      setMotivoAnulacion('');
      setComentarioAnulacion('');
      toast.success("Renglón anulado / dejado sin efecto.");

      if (todasCompletas && requisicionActiva?.user_id) {
        await enviarNotificacion(requisicionActiva.user_id, `¡Tu Requisición ${requisicionActiva.correlativo} ha sido COMPLETADA! Todos los ítems fueron procesados o anulados.`, 'Compra Lista');
      }
    } catch (err) {
      toast.error("Error al anular renglón: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const intentarCerrarModal = () => {
    const hayCambios = renglones.some(r => r.hasChanges);
    if (hayCambios) {
      toast((t) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: 'bold', color: '#1e293b' }}>
            ⚠️ Tienes cambios sin guardar
          </p>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
            Si sales ahora, perderás los datos ingresados en la tabla. ¿Deseas salir de todos modos?
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '5px' }}>
            <button
              onClick={() => { toast.dismiss(t.id); setShowModal(false); }}
              style={{ padding: '6px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem', fontWeight: 'bold' }}
            >
              SALIR SIN GUARDAR
            </button>
            <button
              onClick={() => toast.dismiss(t.id)}
              style={{ padding: '6px 12px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75rem' }}
            >
              CONTINUAR EDITANDO
            </button>
          </div>
        </div>
      ), { duration: 6000, position: 'top-center' });
    } else {
      setShowModal(false);
    }
  };

  const guardarCambiosProcesamiento = async (esBorrador = false) => {
    if (loading) return;

    // Validación de seguridad adicional si no es borrador
    if (!esBorrador) {
      const excedeCant = renglones.find(r => r.compra_actual_cant > r.cantidad_pendiente);
      if (excedeCant) {
        toast.error(`El ítem ${excedeCant.descripcion} excede la cantidad pendiente.`, { id: 'error-cantidad' });
        return;
      }
      const faltanDatos = renglones.some(r => r.compra_actual_cant > 0 && (!r.doc_numero_actual?.trim() || !r.proveedor_seleccionado_id));
      if (faltanDatos) {
        toast.error("Debe completar Factura y Proveedor en todos los ítems que está comprando.", { id: 'error-campos' });
        return;
      }
    }

    setLoading(true);
    try {
      const renglonesProcesados = renglones.map(r => {
        // Combinar datos temporales si hay compra actual o si estamos guardando Doc/N° Doc
        if (r.compra_actual_cant > 0 || esBorrador) {
          const nuevaTransaccion = r.compra_actual_cant > 0 ? {
            fecha: new Date().toISOString(),
            cant: r.compra_actual_cant,
            pu: r.compra_actual_pu,
            metodo_pago: r.metodo_pago_actual || '$ / BS',
            proveedor_id: r.proveedor_seleccionado_id || null,
            proveedor_nombre: proveedores.find(p => String(p.id) === String(r.proveedor_seleccionado_id))?.razon_social || 'Desconocido',
            usuario_id: currentUser?.id,
            usuario_nombre: `${currentUser?.nombre} ${currentUser?.apellido}`,
            doc_tipo: r.doc_tipo_actual,
            doc_numero: r.doc_numero_actual,
            enviado_almacen: false
          } : null;

          const nuevaCantComprada = (r.cantidad_comprada || 0) + (r.compra_actual_cant || 0);
          const nuevaCantPendiente = r.anulado ? 0 : Math.max(0, r.cantidad_pedida - nuevaCantComprada);

          let nuevoStatus = r.status;
          if (r.anulado) nuevoStatus = 'Completado';
          else if (nuevaCantPendiente === 0) nuevoStatus = 'Completado';
          else if (nuevaCantComprada > 0) nuevoStatus = 'Parcial';

          return {
            ...r,
            anulado: r.anulado || false,
            cantidad_comprada: nuevaCantComprada,
            cantidad_pendiente: nuevaCantPendiente,
            historial_compras: nuevaTransaccion ? [...(r.historial_compras || []), nuevaTransaccion] : (r.historial_compras || []),
            status: nuevoStatus,
            pu_estimado: Number(r.pu_estimado || r.pu || 0),
            pu: r.compra_actual_pu || r.pu,
            compra_actual_cant: 0,
            doc_tipo: r.doc_tipo_actual,
            doc_numero: r.doc_numero_actual
          };
        }
        return r;
      });

      const algunoComprado = renglonesProcesados.some(r => (r.cantidad_comprada || 0) > 0);
      const todasCompletas = renglonesProcesados.every(r => r.cantidad_pendiente === 0);

      let nuevoStatusCompra = requisicionActiva.status_compra || 'En espera';
      if (!esBorrador) {
        if (todasCompletas) nuevoStatusCompra = 'Completado';
        else if (algunoComprado) nuevoStatusCompra = 'Parcial';
      }

      const totalDinamicoReal = renglonesProcesados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        const estimadoPendiente = (Number(r.cantidad_pendiente ?? r.cant) || 0) * Number(r.pu_estimado || r.pu || 0);
        return acc + ejecutadoItem + estimadoPendiente;
      }, 0);

      const totalEjecutadoReal = renglonesProcesados.reduce((acc, r) => {
        const ejecutadoItem = (r.historial_compras || []).reduce((sum, t) => {
          if (t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION') return sum;
          return sum + ((Number(t.cant) || 0) * (Number(t.pu) || 0));
        }, 0);
        return acc + ejecutadoItem;
      }, 0);

      const totalConIVA = totalDinamicoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);
      const ejecutadoConIVA = totalEjecutadoReal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00);

      const updatePayload = {
        items: renglonesProcesados,
        total_bs: totalConIVA,
        total_ejecutado: ejecutadoConIVA,
        status_compra: nuevoStatusCompra
      };

      if (nuevoStatusCompra === 'Completado' || nuevoStatusCompra === 'COMPLETADO') {
        updatePayload.f_finalizado = new Date().toISOString();
      }

      // SLA Reactivation / Compensation logic
      let resumedAt = null;
      let newDeadline = requisicionActiva?.fecha_limite_compra;
      const isPurchasedNow = !esBorrador && renglones.some(r => r.compra_actual_cant > 0);
      
      if (isPurchasedNow && requisicionActiva?.is_pausada) {
        resumedAt = new Date().toISOString();
        const pausedAt = requisicionActiva.paused_at ? new Date(requisicionActiva.paused_at) : new Date(requisicionActiva.fecha_emision);
        const deltaMs = new Date(resumedAt).getTime() - pausedAt.getTime();
        
        let baseDeadline = requisicionActiva.fecha_limite_compra;
        if (!baseDeadline && requisicionActiva.fecha_emision) {
          const base = new Date(requisicionActiva.fecha_emision);
          const dias = requisicionActiva.prioridad === 'Emergencia' ? 2 : 5;
          baseDeadline = new Date(base.getTime() + (dias * 24 * 60 * 60 * 1000)).toISOString();
        }
        
        if (baseDeadline) {
          newDeadline = new Date(new Date(baseDeadline).getTime() + deltaMs).toISOString();
        }
        
        updatePayload.is_pausada = false;
        updatePayload.resumed_at = resumedAt;
        updatePayload.fecha_limite_compra = newDeadline;
        
        // Log reactivation in background
        supabase.from('requisicion_logs').insert({
          requisicion_id: editandoId,
          usuario_id: currentUser?.id,
          usuario_nombre: `${currentUser?.nombre} ${currentUser?.apellido}`.trim(),
          accion: 'REANUDACIÓN',
          comentario: `SLA reactivado por COMPRADO. Compensación de ${Math.round(deltaMs / (1000 * 60 * 60))} horas aplicada.`
        }).then();
      }

      const { error } = await supabase
        .from('requisiciones')
        .update(updatePayload)
        .eq('id', editandoId);

      if (error) throw error;

      await actualizarTotalesSolicitud(editandoId);

      if (esBorrador) {
        toast.success("Borrador guardado correctamente.");
        setRequisicionActiva(prev => ({ 
          ...prev, 
          items: renglonesProcesados,
          ...(resumedAt ? {
            is_pausada: false,
            resumed_at: resumedAt,
            fecha_limite_compra: newDeadline
          } : {})
        }));
      } else {
        toast.success(todasCompletas ? "Requisición Finalizada / Comprada al 100%." : "Compra parcial registrada con éxito.");

        // NOTIFICAR AL SOLICITANTE SI SE COMPLETÓ
        if (todasCompletas && requisicionActiva?.user_id) {
          await enviarNotificacion(requisicionActiva.user_id, `¡Tu Requisición ${requisicionActiva.correlativo} ha sido COMPLETADA! Todos los ítems fueron procesados.`, 'Compra Lista');
        }

        await cargarRequisicionesAprobadas();
        setShowModal(false);
      }
    } catch (err) {
      toast.error("Error guardando cambios: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const { subTotalCalculado, totalCalculado, montoPagadoF, montoPendienteNE } = useMemo(() => {
    const totals = (renglones || []).reduce((acc, r) => {
      const yaComprado = (r.historial_compras || []).reduce((sum, t) => {
        if (!t || t.tipo === 'JUSTIFICACION' || t.tipo === 'ANULACION' || t.tipo === 'DIRECTRIZ') return sum;
        const val = (Number(t.cant) || 0) * (Number(t.pu) || 0);
        if (t.doc_tipo === 'NC') acc.totalNE += val;
        else if (t.tipo !== 'ODC' && t.doc_tipo !== 'ODC') acc.totalF += val; // Solo FAC directas (ODC se gestiona en CxP)
        return sum + val;
      }, 0);

      const comprandoAhora = (Number(r.compra_actual_cant) || 0) * (Number(r.compra_actual_pu) || 0);
      if ((r.compra_actual_cant || 0) > 0) {
        if (r.doc_tipo_actual === 'NC') acc.totalNE += comprandoAhora;
        else acc.totalF += comprandoAhora;
      }

      const cantPendientePre = Number(r.cantidad_pendiente ?? r.cant) || 0;
      const cantPendienteRemanente = Math.max(0, cantPendientePre - (Number(r.compra_actual_cant) || 0));
      const estimadoRemanente = cantPendienteRemanente * Number(r.pu_estimado || r.pu || 0);

      acc.subTotal += yaComprado + comprandoAhora + estimadoRemanente;
      return acc;
    }, { subTotal: 0, totalF: 0, totalNE: 0 });

    return {
      subTotalCalculado: totals.subTotal,
      totalCalculado: totals.subTotal * (requisicionActiva?.con_iva !== false ? 1.16 : 1.00),
      montoPagadoF: totals.totalF,
      montoPendienteNE: totals.totalNE
    };
  }, [renglones, requisicionActiva]);

  const getInitials = (nombre, apellido) => {
    return `${nombre?.charAt(0) || ''}${apellido?.charAt(0) || ''}`.toUpperCase();
  };

  // --- CÁLCULO DE MONTO TOTAL EJECUTADO Y SALDO DISPONIBLE DEL FONDO ---
  const totalEjecutadoCompras = useMemo(() => {
    let total = 0;
    (historial || []).forEach(req => {
      const items = safeArray(req.items);
      items.forEach(it => {
        const compras = safeArray(it?.historial_compras);
        compras.forEach(c => {
          if (c && c.tipo !== 'JUSTIFICACION') {
            const cant = parseFloat(c.cant) || 0;
            const pu = parseFloat(c.pu) || 0;
            total += (cant * pu);
          }
        });
      });
    });
    return total;
  }, [historial]);

  const saldoDisponibleFondo = useMemo(() => {
    return presupuestoAsignado - totalEjecutadoCompras;
  }, [presupuestoAsignado, totalEjecutadoCompras]);

  const porcentajeDisponible = useMemo(() => {
    if (presupuestoAsignado <= 0) return 0;
    return (saldoDisponibleFondo / presupuestoAsignado) * 100;
  }, [presupuestoAsignado, saldoDisponibleFondo]);

  // --- CONFIGURACIÓN DE ALERTA VISUAL (SEMAFORIZACIÓN) ---
  const semaforoConfig = useMemo(() => {
    if (presupuestoAsignado <= 0) {
      return {
        bg: '#f8fafc',
        borderColor: '#cbd5e1',
        color: '#64748b',
        badgeBg: '#f1f5f9',
        badgeText: '#475569',
        estadoText: 'SIN FONDO ASIGNADO',
        icon: '💵'
      };
    }
    if (porcentajeDisponible > 30) {
      return {
        bg: '#f0fdf4',
        borderColor: '#86efac',
        color: '#166534',
        badgeBg: '#dcfce7',
        badgeText: '#15803d',
        estadoText: 'FONDOS DISPONIBLES',
        icon: '🟢'
      };
    }
    if (porcentajeDisponible >= 10) {
      return {
        bg: '#fffbeb',
        borderColor: '#fde68a',
        color: '#92400e',
        badgeBg: '#fef3c7',
        badgeText: '#b45309',
        estadoText: 'FONDOS POR AGOTARSE',
        icon: '⚠️'
      };
    }
    return {
      bg: '#fef2f2',
      borderColor: '#ef4444',
      color: '#991b1b',
      badgeBg: '#fee2e2',
      badgeText: '#dc2626',
      estadoText: '¡ALERTA DE FONDOS!',
      icon: '🚨'
    };
  }, [presupuestoAsignado, porcentajeDisponible]);

  // --- ALERTA VISUAL / TOAST CUANDO EL SALDO ES MENOR AL 10% ---
  useEffect(() => {
    if (presupuestoAsignado > 0 && porcentajeDisponible < 10) {
      toast.error(
        "🚨 ATENCIÓN: El fondo de compras está por agotarse (< 10% disponible). Requiere recarga de Administración.",
        { id: 'alerta-fondo-bajo', duration: 7000 }
      );
    }
  }, [porcentajeDisponible, presupuestoAsignado]);

  const guardarAporteFondo = async (e) => {
    e?.preventDefault();
    const monto = parseFloat(nuevoMontoFondo);
    if (isNaN(monto) || monto <= 0) {
      return toast.error("Ingrese un monto válido mayor a $0.");
    }

    setGuardandoFondo(true);
    try {
      const payload = {
        monto_asignado: monto,
        monto_usado: 0,
        observaciones: conceptoFondo || 'Asignación de Fondo a Compras',
        usuario_id: currentUser?.id || null,
        usuario_nombre: `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Finanzas'
      };

      let currentPayload = { ...payload };
      let resError = null;
      for (let i = 0; i < 5; i++) {
        const res = await supabase.from('presupuesto_compras').insert([currentPayload]);
        if (!res.error) {
          resError = null;
          break;
        }
        resError = res.error;
        console.warn(`Intento ${i + 1} de guardar fondo falló:`, res.error.message);
        const matchCol = res.error.message.match(/column ["']?(.*?)["']?/i);
        if (matchCol && matchCol[1] && currentPayload[matchCol[1]] !== undefined) {
          delete currentPayload[matchCol[1]];
        } else {
          break;
        }
      }
      if (resError) throw resError;

      toast.success(`Fondo de $ ${monto.toLocaleString('de-DE', { minimumFractionDigits: 2 })} asignado con éxito.`);
      setNuevoMontoFondo('');
      setConceptoFondo('');
      setShowModalPresupuesto(false);
      await cargarPresupuesto();
    } catch (err) {
      console.error("Error al asignar fondo:", err.message);
      toast.error("Error al registrar fondo: " + err.message);
    } finally {
      setGuardandoFondo(false);
    }
  };

  const tieneHistorialPrecios = (descripcion) => {
    const descTarget = (descripcion || '').trim().toLowerCase();
    if (!descTarget) return false;

    return (historial || []).some(req => {
      const items = safeArray(req.items);
      return items.some(it => {
        const desc = (it.descripcion || '').trim().toLowerCase();
        if (desc.includes(descTarget) || descTarget.includes(desc)) {
          const hist = safeArray(it.historial_compras);
          return hist.some(h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
        }
        return false;
      });
    });
  };

  const abrirComparativaPrecio = (item) => {
    setItemParaComparar(item);
    setShowComparativaModal(true);

    const descTarget = (item.descripcion || '').trim().toLowerCase();
    if (!descTarget) {
      setHistorialPreciosProducto([]);
      return;
    }

    const comparativa = [];
    (historial || []).forEach(req => {
      const items = safeArray(req.items);
      items.forEach(it => {
        const hist = safeArray(it.historial_compras);
        hist.forEach(h => {
          if (h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION') {
            const desc = (it.descripcion || '').trim().toLowerCase();
            if (desc.includes(descTarget) || descTarget.includes(desc)) {
              const provId = h.proveedor_id;
              const provMatch = proveedores.find(p => p.id === provId || (p.razon_social || '').trim().toLowerCase() === (h.proveedor_nombre || '').trim().toLowerCase());

              comparativa.push({
                proveedor_id: provId,
                proveedor_nombre: h.proveedor_nombre || 'Desconocido',
                descripcion: it.descripcion,
                cant: Number(h.cant) || 0,
                pu: Number(h.pu) || 0,
                total: (Number(h.cant) || 0) * (Number(h.pu) || 0),
                fecha: h.fecha ? h.fecha.split('T')[0] : (req.fecha_emision ? req.fecha_emision.split('T')[0] : '—'),
                requisicion: req.correlativo || `REQ-${req.id}`,
                calificacion_precio: provMatch?.calificacion_precio || 5,
                calificacion_cumplimiento: provMatch?.calificacion_cumplimiento || 5,
                proveedor_preferencial: Boolean(provMatch?.proveedor_preferencial),
                dias_credito: provMatch?.dias_credito || 0,
                monto_limite_credito: provMatch?.monto_limite_credito || 0
              });
            }
          }
        });
      });
    });

    comparativa.sort((a, b) => a.pu - b.pu);
    setHistorialPreciosProducto(comparativa);
  };

  // --- RESTRICCIÓN DE ACCESO (VISTA) ---

  if (!esDeCompras && currentUser) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>No tiene permisos para acceder al módulo de Compras.</div>;
  }

  return (
    <motion.div
      className="animate-main"
      style={{ padding: '25px', backgroundColor: '#f1f5f9', minHeight: '100vh', boxSizing: 'border-box' }}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* --- ENCABECERA UNIFICADA PREMIUM CON CONTROL DE FONDOS --- */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '25px',
        flexWrap: 'wrap',
        gap: '15px'
      }}>
        <div style={{ borderLeft: '6px solid #0ea5e9', paddingLeft: '16px' }}>
          <h1 style={{ margin: 0, color: '#0f172a', fontSize: '1.8rem', fontWeight: '900', fontFamily: 'Inter, sans-serif', letterSpacing: '-0.5px' }}>
            Gestión de Compras
          </h1>
          <p style={{ margin: '4px 0 0 0', color: '#64748b', fontSize: '0.9rem', fontWeight: '500', fontFamily: 'Inter, sans-serif' }}>
            Procesamiento de requisiciones con aprobación de Gerencia General
          </p>
        </div>

        {/* TARJETA / BADGE DE CONTROL DE FONDOS EN TIEMPO REAL */}
        <div style={{
          backgroundColor: semaforoConfig.bg,
          border: `2px solid ${semaforoConfig.borderColor}`,
          borderRadius: '16px',
          padding: '12px 20px',
          display: 'flex',
          alignItems: 'center',
          gap: '16px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.04)',
          transition: 'all 0.3s ease'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            backgroundColor: semaforoConfig.badgeBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '20px'
          }}>
            {semaforoConfig.icon}
          </div>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '10px', fontWeight: '900', letterSpacing: '0.05em', color: semaforoConfig.color, textTransform: 'uppercase' }}>
                {semaforoConfig.estadoText}
              </span>
              {presupuestoAsignado > 0 && (
                <span style={{
                  fontSize: '9px',
                  fontWeight: '800',
                  backgroundColor: semaforoConfig.badgeBg,
                  color: semaforoConfig.badgeText,
                  padding: '2px 6px',
                  borderRadius: '4px'
                }}>
                  {porcentajeDisponible.toFixed(1)}% DISP.
                </span>
              )}
            </div>

            <div style={{ fontSize: '1.25rem', fontWeight: '950', color: '#0f172a', margin: '2px 0' }}>
              $ {saldoDisponibleFondo.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '700', marginLeft: '6px' }}>
                disponibles
              </span>
            </div>

            <div style={{ fontSize: '0.7rem', color: '#475569', fontWeight: '600' }}>
              Asignados: <strong style={{ color: '#0f172a' }}>$ {presupuestoAsignado.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> | Ejecutado: <strong>$ {totalEjecutadoCompras.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '15px', marginBottom: '25px' }}>
        {[
          { label: 'REQUISICIONES EN ESPERA', val: `${historialBaseFiltros.filter(r => (r.status_compra || 'En espera') === 'En espera').length} No leídas`, col: '#030712', filter: 'En espera' },
          { label: 'EN PROCESO', val: `${historialBaseFiltros.filter(r => ['EN_PROCESO', 'En Proceso', 'EN PROCESO'].includes(r.status_compra)).length} En Proceso`, col: '#f59e0b', filter: 'EN_PROCESO' },
          { label: 'COMPRAS PARCIALES', val: `${historialBaseFiltros.filter(r => r.status_compra === 'Parcial').length} Parciales`, col: '#ea580c', filter: 'Parcial' },
          { label: 'EN CURSO (HOY) 📌', val: `${historialBaseFiltros.filter(r => r.en_gestion_hoy && r.asignado_a === currentUser?.id).length} Marcadas`, col: '#3b82f6', filter: 'EnCursoHoy' },
          { label: 'COMPRAS FINALIZADAS', val: `${historialBaseFiltros.filter(r => ['Completado', 'COMPLETADO', 'COMPLETADA'].includes(r.status_compra)).length} Completas`, col: '#10b981', filter: 'Completado' },
        ].map((x, i) => (
          <div
            key={i}
            className="stat-card"
            onClick={() => setFiltroStatusCompra(x.filter)}
            style={{
              cursor: 'pointer',
              backgroundColor: filtroStatusCompra === x.filter ? '#f8fafc' : 'white',
              padding: '18px',
              borderRadius: '12px',
              boxShadow: filtroStatusCompra === x.filter ? '0 4px 12px rgba(0,0,0,0.08)' : '0 2px 4px rgba(0,0,0,0.05)',
              transition: 'all 0.2s ease',
              border: filtroStatusCompra === x.filter ? `2px solid ${x.col}` : '1px solid #e2e8f0',
              borderLeft: `6px solid ${x.col}`
            }}
          >
            <div style={{ fontSize: '0.65rem', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>{x.label}</div>
            <div style={{ fontSize: '1.4rem', fontWeight: '900', color: '#1e293b', marginTop: '5px' }}>{x.val}</div>
          </div>
        ))}
      </div>

      <div className="table-container" style={{ marginBottom: '10px', padding: '15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '700', color: '#1e293b' }}>Procesamiento de Compras</h2>
            <p style={{ color: '#64748b', fontSize: '0.85rem' }}>Gestión de requisiciones con aprobación de Gerencia General</p>
          </div>
          {filtroStatusCompra !== 'Todos' && (
            <button
              onClick={() => setFiltroStatusCompra('Todos')}
              style={{ fontSize: '0.7rem', fontWeight: 'bold', color: '#0ea5e9', border: '1px solid #0ea5e9', padding: '4px 10px', borderRadius: '8px', background: 'white' }}
            >
              Ver Todas
            </button>
          )}
        </div>

        <div style={{ marginTop: '15px', display: 'flex', gap: '15px', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #e2e8f0', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 300px', position: 'relative', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ flex: 1, position: 'relative' }}>
              <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>🔍</span>
              <input
                className="input-tc"
                style={{ width: '100%', paddingLeft: '35px', margin: 0, backgroundColor: 'white', boxSizing: 'border-box' }}
                placeholder="Filtrar por solicitante, folio o descripción..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            {busqueda.trim().length >= 3 && (
              <button
                type="button"
                onClick={() => buscarAntiguasEnBD(busqueda)}
                disabled={buscandoEnBD}
                title="Buscar directamente en todo el historial de la base de datos"
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #0284c7',
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontWeight: '700',
                  fontSize: '0.78rem',
                  whiteSpace: 'nowrap',
                  cursor: buscandoEnBD ? 'wait' : 'pointer'
                }}
              >
                {buscandoEnBD ? 'Buscando...' : '🔎 Buscar en BD'}
              </button>
            )}
          </div>

          {/* SELECTOR DE SEMANA OPERATIVA / RANGO HISTÓRICO */}
          <select
            className="input-tc"
            style={{
              width: '230px',
              margin: 0,
              backgroundColor: filtroSemana === 'Actual' ? '#eff6ff' : (filtroSemana === 'RangoFechas' ? '#fef3c7' : 'white'),
              color: filtroSemana === 'Actual' ? '#1d4ed8' : (filtroSemana === 'RangoFechas' ? '#92400e' : '#1e293b'),
              borderColor: filtroSemana === 'Actual' ? '#93c5fd' : (filtroSemana === 'RangoFechas' ? '#fcd34d' : '#cbd5e1'),
              fontWeight: '800'
            }}
            value={filtroSemana}
            onChange={(e) => setFiltroSemana(e.target.value)}
          >
            <option value="Actual">
              📅 Semana Actual ({semanaActualObj?.label || 'Activa'})
            </option>
            <option value="Todas">🗓️ Todas las Semanas</option>
            <option value="RangoFechas">📆 Rango Histórico Personalizado</option>

            {semanasDisponibles.length > 0 && (
              <optgroup label="Semanas Anteriores / Histórico">
                {semanasDisponibles.map(s => (
                  <option key={s.key} value={s.key}>
                    {s.fullLabel} {s.weekNum === semanaActualObj?.weekNum && s.year === semanaActualObj?.year ? ' (Actual)' : ''}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {filtroSemana === 'RangoFechas' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '4px 10px', borderRadius: '8px' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#b45309' }}>Desde:</span>
              <input
                type="date"
                className="input-tc"
                style={{ width: '135px', margin: 0, padding: '4px 8px', fontSize: '0.8rem', backgroundColor: 'white' }}
                value={fechaInicioHistorico}
                onChange={(e) => setFechaInicioHistorico(e.target.value)}
              />
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#b45309' }}>Hasta:</span>
              <input
                type="date"
                className="input-tc"
                style={{ width: '135px', margin: 0, padding: '4px 8px', fontSize: '0.8rem', backgroundColor: 'white' }}
                value={fechaFinHistorico}
                onChange={(e) => setFechaFinHistorico(e.target.value)}
              />
              {(fechaInicioHistorico || fechaFinHistorico) && (
                <button
                  type="button"
                  onClick={() => { setFechaInicioHistorico(''); setFechaFinHistorico(''); }}
                  style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
                  title="Limpiar fechas"
                >
                  ✕
                </button>
              )}
            </div>
          )}

          <select
            className="input-tc"
            style={{ width: '180px', margin: 0 }}
            value={filtroCategoria}
            onChange={(e) => setFiltroCategoria(e.target.value)}
          >
            <option value="Todos">Todas las Categorías</option>
            {categoriasUnicas.filter(c => c !== 'Todos').map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <select
            className="input-tc"
            style={{ width: '180px', margin: 0 }}
            value={filtroCentroCosto}
            onChange={(e) => setFiltroCentroCosto(e.target.value)}
          >
            <option value="Todos">Centro de Costo</option>
            {centrosCostoUnicos.filter(c => c !== 'Todos').map(c => <option key={c} value={c}>{c}</option>)}
          </select>

          <select
            className="input-tc"
            style={{ width: '180px', margin: 0 }}
            value={filtroGerencia}
            onChange={(e) => setFiltroGerencia(e.target.value)}
          >
            <option value="Todos">Gerencia</option>
            {gerenciasUnicas.filter(g => g !== 'Todos').map(g => <option key={g} value={g}>{g}</option>)}
          </select>

          {esGerenteDeCompras && (
            <select
              className="input-tc"
              style={{ width: '180px', margin: 0, backgroundColor: '#f0fdf4', color: '#15803d', fontWeight: 'bold' }}
              value={filtroAnalista}
              onChange={(e) => setFiltroAnalista(e.target.value)}
            >
              <option value="Todos">👤 Todos los Analistas</option>
              <option value="Sin Asignar">⚠️ Sin Asignar</option>
              {analistas.map(a => (
                <option key={a.id} value={a.id}>
                  👤 {a.nombre} {a.apellido}
                </option>
              ))}
            </select>
          )}

          {!esGerenteDeCompras && esDeCompras && (
            <button
              onClick={() => setVerSoloMisAsignadas(prev => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: verSoloMisAsignadas ? '#e0f2fe' : 'white',
                color: verSoloMisAsignadas ? '#0369a1' : '#475569',
                fontSize: '0.8rem',
                fontWeight: 'bold',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                boxShadow: verSoloMisAsignadas ? '0 1px 2px rgba(14, 165, 233, 0.15)' : 'none'
              }}
            >
              {verSoloMisAsignadas ? '👤 Ver Solo Mis Asignaciones' : '👥 Ver Todas'}
            </button>
          )}
        </div>
      </div>

      <div className="table-container" style={{ padding: 0, overflow: 'hidden', borderRadius: '15px', border: '1px solid #e2e8f0' }}>
        <table className="tc-table" style={{ borderCollapse: 'collapse', width: '100%' }}>
          <thead>
            <tr>
              <th style={{ width: '45px', textAlign: 'center', padding: '12px 5px' }}>📌</th>
              <th style={{ width: '180px', padding: '12px 15px' }}>ID REQ</th>
              <th style={{ width: '110px', textAlign: 'center', padding: '12px 10px' }}>SEMANA</th>
              <th style={{ padding: '12px 15px' }}>CATEGORÍA</th>
              <th style={{ padding: '12px 15px' }}>SOLICITANTE / GERENCIA</th>
              <th style={{ padding: '12px 15px' }}>C. COSTOS</th>
              <th style={{ textAlign: 'center', width: '120px', padding: '12px 15px' }}>PRIORIDAD</th>
              <th style={{ textAlign: 'center', width: '130px', padding: '12px 15px' }}>SLA / TIEMPO</th>
              <th style={{ textAlign: 'right', padding: '12px 15px' }}>TOTAL $</th>
              <th style={{ textAlign: 'center', width: '160px', padding: '12px 15px' }}>RESPONSABLE</th>
              <th style={{ textAlign: 'center', width: '140px', padding: '12px 15px' }}>ESTATUS</th>
            </tr>
          </thead>
          <tbody>
            {(loading && historial.length === 0) ? (
              <tr><td colSpan="11" style={{ textAlign: 'center', padding: '30px' }}><Loader2 className="animate-spin" /> Cargando...</td></tr>
            ) : historialFiltrado.length === 0 ? (
              <tr>
                <td colSpan="11" style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                  <div style={{ fontSize: '1.5rem', marginBottom: '8px' }}>📭</div>
                  <div style={{ fontWeight: '700', fontSize: '0.95rem', color: '#334155' }}>
                    {filtroSemana === 'Actual'
                      ? `No se encontraron requisiciones para la Semana Actual (${semanaActualObj?.label || 'Activa'})`
                      : 'No hay requisiciones que coincidan con los filtros aplicados'}
                  </div>
                  {filtroSemana === 'Actual' && (
                    <button
                      onClick={() => setFiltroSemana('Todas')}
                      style={{ marginTop: '12px', padding: '6px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0ea5e9', fontWeight: '800', cursor: 'pointer', fontSize: '0.8rem' }}
                    >
                      🗓️ Ver Todas las Semanas
                    </button>
                  )}
                </td>
              </tr>
            ) : historialFiltrado.map(req => (
              <tr key={req.id} className="hover:bg-slate-50 transition-colors" style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ width: '45px', textAlign: 'center', padding: '8px 5px' }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleGestionHoy(req);
                    }}
                    disabled={req.asignado_a !== currentUser?.id}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: req.asignado_a === currentUser?.id ? 'pointer' : 'not-allowed',
                      fontSize: '16px',
                      opacity: req.en_gestion_hoy ? 1 : 0.25,
                      transition: 'all 0.2s ease',
                      transform: req.en_gestion_hoy ? 'scale(1.2)' : 'scale(1)',
                    }}
                    title={
                      req.asignado_a !== currentUser?.id
                        ? "Solo el analista asignado puede fijar esta requisición"
                        : req.en_gestion_hoy
                        ? "Remover de la gestión de hoy"
                        : "Agregar a la gestión de hoy"
                    }
                  >
                    📌
                  </button>
                </td>
                <td
                  style={{ padding: '8px 15px' }}
                  onClick={() => abrirProcesamiento(req)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <motion.span
                      whileHover={{
                        scale: 1.1,
                        x: 5,
                        color: '#2563eb',
                        textShadow: '0 0 8px rgba(37, 99, 235, 0.2)'
                      }}
                      whileTap={{ scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 400, damping: 10 }}
                      style={{
                        fontSize: '12px',
                        fontWeight: '900',
                        color: '#1e40af',
                        textDecoration: 'underline',
                        textUnderlineOffset: '3px',
                        textDecorationColor: 'rgba(30, 64, 175, 0.4)',
                        cursor: 'pointer',
                        display: 'inline-block'
                      }}
                    >
                      {req.correlativo}
                    </motion.span>
                    {req.observaciones && (
                      <MessageSquare
                        size={14}
                        style={{
                          color: req.leido_compras_at === null ? '#f59e0b' : '#16a34a',
                          fill: req.leido_compras_at === null ? '#fef3c7' : '#dcfce7'
                        }}
                      />
                    )}
                    {(req.facturas_url || req.factura_url || []).length > 0 && (
                      <Paperclip size={14} style={{ color: '#0ea5e9' }} />
                    )}
                  </div>
                </td>

                {/* COLUMNA SEMANA OPERATIVA (CHIP INFORMATIVO) */}
                <td style={{ textAlign: 'center', padding: '8px 10px' }}>
                  {req.semanaInfo ? (
                    <span
                      style={{
                        fontSize: '10px',
                        fontWeight: '800',
                        backgroundColor: (req.semanaInfo.weekNum === semanaActualObj?.weekNum && req.semanaInfo.year === semanaActualObj?.year) ? '#dcfce7' : '#f1f5f9',
                        color: (req.semanaInfo.weekNum === semanaActualObj?.weekNum && req.semanaInfo.year === semanaActualObj?.year) ? '#15803d' : '#475569',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: (req.semanaInfo.weekNum === semanaActualObj?.weekNum && req.semanaInfo.year === semanaActualObj?.year) ? '1px solid #86efac' : '1px solid #cbd5e1',
                        display: 'inline-block',
                        whiteSpace: 'nowrap'
                      }}
                      title={`Rango: ${req.semanaInfo.rango}`}
                    >
                      {req.semanaInfo.label}
                    </span>
                  ) : (
                    <span style={{ fontSize: '10px', color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                  )}
                </td>

                <td style={{ padding: '8px 15px' }}>
                  {(() => {
                    const itemsArr = safeArray(req.items);
                    const primerItem = itemsArr[0];
                    return (
                      <>
                        <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#1e293b', maxWidth: '250px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={primerItem?.descripcion}>
                          {primerItem?.descripcion || 'Sin descripción'}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '500' }}>
                          {primerItem?.categoria || 'N/A'} {itemsArr.length > 1 ? (
                            <span
                              style={{ color: '#0ea5e9', cursor: 'help', fontWeight: '800' }}
                              title={itemsArr.slice(1).map(it => `- ${it?.descripcion || ''}`).join('\n')}
                            >
                              (+{itemsArr.length - 1} más)
                            </span>
                          ) : ''}
                        </div>
                      </>
                    );
                  })()}
                </td>
                <td style={{ padding: '8px 15px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#1e293b', lineHeight: '1.2' }}>{req.solicitante}</div>
                  <div style={{ fontSize: '0.7rem', fontWeight: '500', color: '#64748b', marginTop: '1px', lineHeight: '1.2' }}>{req.gerencia}</div>
                </td>
                <td style={{ padding: '8px 15px', color: '#475569', fontSize: '0.85rem', fontWeight: '500' }}>{req.centro_costo}</td>
                <td style={{ textAlign: 'center', padding: '8px 15px' }}>
                  {req.prioridad === 'Emergencia' ? (
                    <span style={{ color: '#ef4444', fontSize: '0.65rem', fontWeight: '900' }}>🔥 EMERGENCIA</span>
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '0.65rem', fontWeight: '700' }}>NORMAL</span>
                  )}
                </td>
                <td style={{ textAlign: 'center', padding: '8px 15px' }}>
                  {(() => {
                    // Si la compra NO ha sido asignada a ningún comprador/analista, el SLA no arranca
                    if (!req.asignado_a) {
                      return (
                        <div style={{
                          fontSize: '0.75rem',
                          fontWeight: '800',
                          backgroundColor: '#f1f5f9',
                          color: '#64748b',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          display: 'inline-block',
                          whiteSpace: 'nowrap'
                        }} title="El tiempo SLA comenzará a contar una vez que la compra sea asignada a un analista.">
                          NO DESIGNADO
                        </div>
                      );
                    }

                    const itemsArr = safeArray(req.items);
                    const isJustificada = itemsArr.some(it => 
                      safeArray(it?.historial_compras).some(h => h && h.tipo === 'JUSTIFICACION')
                    );

                    let deadline = req.fecha_limite_compra;
                    if (!deadline) {
                      const fechaBaseStr = req.f_inicio_compras || req.fecha_emision;
                      if (fechaBaseStr) {
                        const base = new Date(fechaBaseStr);
                        const dias = req.prioridad === 'Emergencia' ? 2 : 5;
                        deadline = new Date(base.getTime() + (dias * 24 * 60 * 60 * 1000)).toISOString();
                      }
                    }

                    if (deadline && req.status_compra !== 'Completado') {
                      const limite = new Date(deadline);
                      const hoy = new Date();
                      const diff = limite.getTime() - hoy.getTime();
                      const isPausada = req.is_pausada;

                      if (isJustificada) return (
                        <div style={{
                          fontSize: '0.65rem',
                          fontWeight: '800',
                          backgroundColor: '#f1f5f9',
                          color: '#475569',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          display: 'inline-block',
                          whiteSpace: 'nowrap'
                        }}>
                          ⏸️ SLA Pausado - Justificado
                        </div>
                      );

                      if (isPausada) return (
                        <div style={{
                          fontSize: '0.65rem',
                          fontWeight: '800',
                          backgroundColor: '#fef3c7',
                          color: '#d97706',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid #fde68a',
                          display: 'inline-block',
                          whiteSpace: 'nowrap'
                        }}>
                          ⏸️ SLA Pausado - Espera de Precios
                        </div>
                      );

                      const horasTotales = Math.floor(diff / (1000 * 60 * 60));
                      const color = horasTotales < 0 ? '#ef4444' : (horasTotales < 24 ? '#f59e0b' : '#16a34a');

                      const dias = Math.floor(horasTotales / 24);
                      const horasRestantes = horasTotales % 24;
                      const label = horasTotales < 0 ? 'VENCIDO' : (dias > 0 ? `${dias}d ${horasRestantes}h` : `${horasRestantes}h`);

                      const fechaBaseAtencion = req.f_inicio_compras || req.fecha_emision;
                      const msCreationDiff = hoy.getTime() - new Date(fechaBaseAtencion).getTime();
                      const hoursSinceCreation = msCreationDiff / (1000 * 60 * 60);
                      const isUnattendedNormal = req.prioridad !== 'Emergencia' && hoursSinceCreation >= 72 && (req.status_compra === 'En espera' || !req.status_compra) && !isJustificada;
                      const isUnattendedEmergencia = req.prioridad === 'Emergencia' && hoursSinceCreation >= 24 && (req.status_compra === 'En espera' || !req.status_compra) && !isJustificada;

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
                          <div style={{
                            fontSize: '0.75rem',
                            fontWeight: '800',
                            backgroundColor: `${color}15`,
                            color: color,
                            padding: '4px 8px',
                            borderRadius: '6px',
                            display: 'inline-block'
                          }}>
                            {label}
                          </div>
                          {isUnattendedNormal && (
                            <span className="animate-pulse" style={{
                              fontSize: '0.65rem',
                              fontWeight: '900',
                              backgroundColor: '#fee2e2',
                              color: '#ef4444',
                              border: '1px solid #fca5a5',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              cursor: 'help'
                            }} title="Esta requisición de prioridad Normal lleva más de 72 horas asignada sin compras ni justificaciones registradas. Requiere acción inmediata.">
                              {"⚠️ SIN ATENDER (>72h)"}
                            </span>
                          )}
                          {isUnattendedEmergencia && (
                            <span className="animate-pulse" style={{
                              fontSize: '0.65rem',
                              fontWeight: '900',
                              backgroundColor: '#fee2e2',
                              color: '#ef4444',
                              border: '1px solid #fca5a5',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px',
                              cursor: 'help'
                            }} title="Esta requisición de prioridad Emergencia lleva más de 24 horas asignada sin compras ni justificaciones registradas. Requiere acción inmediata.">
                              {"⚠️ SIN ATENDER (>24h)"}
                            </span>
                          )}
                        </div>
                      );
                    }

                    return <span style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: '700' }}>—</span>;
                  })()}
                </td>
                <td style={{ textAlign: 'right', fontWeight: 'bold', color: '#1e293b', padding: '8px 15px' }}>
                  $ {(req.total || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                </td>
                <td style={{ textAlign: 'center', padding: '8px 15px' }}>
                  {esGerenteDeCompras ? (
                    <select
                      className="input-tc"
                      disabled={loadingAsignacion}
                      style={{
                        width: '100%',
                        margin: 0,
                        padding: '4px 8px',
                        fontSize: '0.8rem',
                        fontWeight: '700',
                        borderRadius: '8px',
                        border: '1px solid #cbd5e1',
                        backgroundColor: req.asignado_a ? '#f0fdf4' : '#fffbeb',
                        color: req.asignado_a ? '#15803d' : '#b45309',
                        cursor: 'pointer',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.02)'
                      }}
                      value={req.asignado_a || ''}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const selectedAnalista = analistas.find(a => a.id === selectedId);
                        const selectedName = selectedAnalista ? `${selectedAnalista.nombre} ${selectedAnalista.apellido}` : '';
                        ejecutarAsignacion(req.id, selectedId || null, selectedName || null);
                      }}
                    >
                      <option value="" style={{ color: '#ef4444', fontWeight: 'bold' }}>⚠️ Sin Asignar</option>
                      {analistas.map(a => {
                        const workload = historial.filter(r => r.asignado_a === a.id && r.status_compra !== 'Completado').length;
                        const isSuggested = (req.items || []).some(it => {
                          const cat = it.categoria?.toLowerCase() || '';
                          const name = a.nombre.toLowerCase();
                          if (name.includes('marilyn') && cat.includes('almacen')) return true;
                          if (name.includes('ricardo') && (cat.includes('compras') || cat.includes('tecnologia') || cat.includes('ferreteria'))) return true;
                          return false;
                        });

                        return (
                          <option key={a.id} value={a.id} style={{ color: '#1e293b' }}>
                            👤 {a.nombre} {a.apellido} ({workload} act) {isSuggested ? '💡' : ''}
                          </option>
                        );
                      })}
                    </select>
                  ) : (
                    <div>
                      {req.asignado_a ? (
                        <span style={{
                          backgroundColor: req.asignado_a === currentUser?.id ? '#dcfce7' : '#f1f5f9',
                          color: req.asignado_a === currentUser?.id ? '#15803d' : '#475569',
                          padding: '4px 10px',
                          borderRadius: '20px',
                          fontSize: '0.75rem',
                          fontWeight: '800',
                          display: 'inline-block',
                          border: req.asignado_a === currentUser?.id ? '1px solid #bbf7d0' : '1px solid #e2e8f0'
                        }}>
                          👤 {req.asignado_a === currentUser?.id ? 'Mi Asignación' : (req.asignado_nombre || 'Asignado')}
                        </span>
                      ) : (
                        <span style={{
                          backgroundColor: '#fffbeb',
                          color: '#b45309',
                          padding: '4px 10px',
                          borderRadius: '20px',
                          fontSize: '0.7rem',
                          fontWeight: '900',
                          display: 'inline-block',
                          border: '1px solid #fef3c7'
                        }}>
                          ⚠️ SIN ASIGNAR
                        </span>
                      )}
                    </div>
                  )}
                </td>
                <td style={{ textAlign: 'center', padding: '8px 15px' }}>
                  {(() => {
                    const status = req.status_compra || 'En espera';
                    let bg = '#f1f5f9';
                    let color = '#475569';
                    let textoStatus = status;

                    if (status === 'Completado' || status === 'COMPLETADA') { 
                      bg = '#dcfce7'; 
                      color = '#15803d'; 
                      textoStatus = 'COMPLETADO';
                    } else if (['EN_PROCESO', 'En Proceso', 'EN PROCESO'].includes(status)) { 
                      bg = '#fef3c7'; 
                      color = '#b45309'; 
                      textoStatus = 'EN PROCESO';
                    } else if (status === 'Parcial') { 
                      bg = '#ffedd5'; 
                      color = '#c2410c'; 
                      textoStatus = 'PARCIAL';
                    } else if (status === 'En espera') { 
                      bg = '#fef9c3'; 
                      color = '#a16207'; 
                      textoStatus = 'EN ESPERA';
                    }

                    return (
                      <span style={{
                        backgroundColor: bg,
                        color: color,
                        padding: '4px 10px',
                        borderRadius: '20px',
                        fontSize: '0.65rem',
                        fontWeight: '900',
                        textTransform: 'uppercase',
                        display: 'inline-block',
                        minWidth: '85px',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.04)'
                      }}>
                        {textoStatus}
                      </span>
                    );
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {historialFiltrado.length === 0 && !loading && (
          <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>No hay requisiciones pendientes por comprar.</div>
        )}
        {hayMasAntiguas && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px', padding: '16px', borderTop: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
            <span style={{ fontSize: '0.82rem', color: '#64748b', fontWeight: '600' }}>
              Mostrando {historial.length} requisiciones más recientes
            </span>
            <button
              type="button"
              onClick={cargarMasAntiguas}
              disabled={cargandoMas}
              style={{
                padding: '8px 18px',
                borderRadius: '8px',
                border: '1px solid #0284c7',
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                fontWeight: '700',
                fontSize: '0.84rem',
                cursor: cargandoMas ? 'wait' : 'pointer'
              }}
            >
              {cargandoMas ? 'Cargando anteriores...' : '📂 Cargar 500 requisiciones más antiguas'}
            </button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal-card animate-modal" style={{ maxWidth: '1450px', height: '95vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>
            
            {/* CABECERA FIJA */}
            <div style={{ padding: '25px 35px 15px 35px', flexShrink: 0, borderBottom: '1px solid #e2e8f0', backgroundColor: 'white', position: 'relative' }}>
              <button 
                onClick={intentarCerrarModal}
                style={{ position: 'absolute', top: '20px', right: '20px', border: 'none', background: '#f1f5f9', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: '#64748b', transition: 'all 0.2s', zIndex: 100 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#e2e8f0'; e.currentTarget.style.color = '#0f172a'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#64748b'; }}
              >
                <X size={20} />
              </button>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <div style={{
                      backgroundColor: 'var(--primary)',
                      color: 'white',
                      padding: '5px 12px',
                      borderRadius: '8px',
                      fontSize: '0.7rem',
                      fontWeight: '900',
                      letterSpacing: '0.05em',
                      boxShadow: '0 4px 12px rgba(14, 165, 233, 0.2)'
                    }}>
                      GESTIÓN DE COMPRA
                    </div>
                    <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: '950', color: '#0f172a', letterSpacing: '-0.5px' }}>
                      {requisicionActiva?.correlativo}
                    </h1>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginTop: '15px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{
                        width: '38px', height: '38px', borderRadius: '12px',
                        backgroundColor: '#f1f5f9', color: '#1e293b',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.9rem', fontWeight: 'bold', border: '1px solid #e2e8f0'
                      }}>
                        {getInitials(requisicionActiva?.solicitante?.split(' ')[0], requisicionActiva?.solicitante?.split(' ')[1])}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' }}>
                        <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase' }}>SOLICITANTE</span>
                        <span style={{ fontSize: '1rem', fontWeight: '700', color: '#1e293b' }}>{requisicionActiva?.solicitante}</span>
                      </div>
                    </div>

                    <div style={{ width: '1px', height: '30px', backgroundColor: '#e2e8f0' }}></div>

                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase' }}>CENTRO DE COSTO</span>
                      <span style={{ fontSize: '1rem', fontWeight: '700', color: '#0ea5e9' }}>{requisicionActiva?.centro_costo}</span>
                    </div>

                    {requisicionActiva?.observaciones && (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        backgroundColor: '#fffbeb',
                        color: '#d97706',
                        padding: '6px 14px',
                        borderRadius: '10px',
                        fontSize: '0.75rem',
                        fontWeight: 'bold',
                        border: '1px solid #fef3c7',
                        marginLeft: '10px'
                      }}>
                        <MessageSquare size={16} fill="#fef3c7" />
                        POSEE OBSERVACIONES
                      </div>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '20px', marginRight: '50px' }}>
                  {/* SLA TIMER PANEL */}
                  {(() => {
                    if (!requisicionActiva || requisicionActiva.status_compra === 'Completado') return null;

                    const isJustificada = requisicionActiva.items?.some(it => 
                      it.historial_compras?.some(h => h.tipo === 'JUSTIFICACION')
                    );

                    let limiteDate = requisicionActiva.fecha_limite_compra;
                    if (!limiteDate && requisicionActiva.fecha_emision) {
                      const base = new Date(requisicionActiva.fecha_emision);
                      const dias = requisicionActiva.prioridad === 'Emergencia' ? 2 : 5;
                      limiteDate = new Date(base.getTime() + (dias * 24 * 60 * 60 * 1000));
                    } else if (limiteDate) {
                      limiteDate = new Date(limiteDate);
                    }

                    if (!limiteDate) return null;

                    const hoy = new Date();
                    const diff = limiteDate.getTime() - hoy.getTime();
                    const isPausada = requisicionActiva.is_pausada;

                    if (isJustificada) return (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        backgroundColor: '#f1f5f9',
                        padding: '8px 15px',
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: '#cbd5e1'
                      }}>
                        <Clock size={16} color="#475569" />
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase' }}>
                            SLA Pausado
                          </span>
                          <span style={{
                            fontSize: '0.9rem',
                            fontWeight: '1000',
                            color: '#475569'
                          }}>
                            Justificación Registrada
                          </span>
                        </div>
                      </div>
                    );

                    return (
                      <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        backgroundColor: isPausada ? '#fffbeb' : '#f8fafc',
                        padding: '8px 15px',
                        borderRadius: '10px',
                        border: '1px solid',
                        borderColor: isPausada ? '#fde68a' : '#e2e8f0'
                      }}>
                        {isPausada ? <AlertCircle size={16} color="#d97706" /> : <Clock size={16} color="#64748b" />}
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#64748b', textTransform: 'uppercase' }}>
                            {isPausada ? 'SLA Pausado - Espera de Precios' : 'Tiempo Límite'}
                          </span>
                          <span style={{
                            fontSize: '0.9rem',
                            fontWeight: '1000',
                            color: (() => {
                              if (isPausada) return '#d97706';
                              return diff < 0 ? '#ef4444' : (diff < 86400000 ? '#f59e0b' : '#16a34a');
                            })()
                          }}>
                            {(() => {
                              if (diff < 0 && !isPausada) return 'PLAZO VENCIDO';
                              if (isPausada) return 'Espera de Precios';
                              const d = Math.floor(diff / (1000 * 60 * 60 * 24));
                              const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                              return `${d}d ${h}h restantes`;
                            })()}
                          </span>
                        </div>

                        <button
                          onClick={() => manejarPostergacion(requisicionActiva)}
                          style={{
                            marginLeft: '10px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: isPausada ? '#fef3c7' : 'white',
                            color: isPausada ? '#d97706' : '#64748b',
                            fontSize: '0.7rem',
                            fontWeight: 'bold',
                            cursor: 'pointer'
                          }}
                        >
                          {isPausada ? '▶️ REANUDAR' : '⏸️ POSTERGAR'}
                        </button>
                      </div>
                    );
                  })()}



                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.65rem', fontWeight: 'bold', color: '#94a3b8', textTransform: 'uppercase' }}>Status de Compra</div>
                    <div style={{ 
                      fontSize: '1.1rem', 
                      fontWeight: '900', 
                      color: (requisicionActiva?.status_compra === 'Completado' || requisicionActiva?.status_compra === 'COMPLETADA')
                        ? '#15803d' 
                        : (['EN_PROCESO', 'En Proceso', 'EN PROCESO'].includes(requisicionActiva?.status_compra) ? '#b45309' : '#854d0e') 
                    }}>
                      {['EN_PROCESO', 'En Proceso', 'EN PROCESO'].includes(requisicionActiva?.status_compra) ? 'EN PROCESO' : (requisicionActiva?.status_compra || 'EN ESPERA')}
                    </div>
                    {requisicionActiva?.f_inicio_compras && (
                      <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '6px', fontWeight: 'bold' }}>
                        Asignado el: {(() => {
                          try {
                            return format(new Date(requisicionActiva.f_inicio_compras), 'dd/MM/yyyy HH:mm');
                          } catch {
                            return requisicionActiva.f_inicio_compras;
                          }
                        })()}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="req-header-line" style={{ margin: '15px 0' }}></div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                {(() => {
                  const isJustificada = requisicionActiva?.items?.some(it => 
                    it.historial_compras?.some(h => h.tipo === 'JUSTIFICACION')
                  );
                  const hoy = new Date();
                  const hoursSinceCreation = requisicionActiva?.fecha_emision 
                    ? (hoy.getTime() - new Date(requisicionActiva.fecha_emision).getTime()) / (1000 * 60 * 60)
                    : 0;
                  const isUnattendedOverDay = hoursSinceCreation >= 24 && (requisicionActiva?.status_compra === 'En espera' || !requisicionActiva?.status_compra) && !isJustificada;

                  if (!isUnattendedOverDay) return null;

                  return (
                    <div className="animate-pulse" style={{
                      backgroundColor: '#fee2e2',
                      padding: '12px 18px',
                      borderRadius: '10px',
                      borderLeft: '4px solid #ef4444',
                      gridColumn: '1 / -1',
                      marginBottom: '5px'
                    }}>
                      <label style={{ fontSize: '0.65rem', fontWeight: '900', color: '#b91c1c', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, marginBottom: '4px' }}>
                        ⚠️ ALERTA DE INACTIVIDAD
                      </label>
                      <p style={{ margin: 0, color: '#7f1d1d', fontSize: '0.9rem', fontWeight: '700', lineHeight: '1.4' }}>
                        Esta requisición lleva más de 24 horas sin compras ni justificaciones registradas. Por favor, proceda a realizar compras o registre una justificación de retraso de inmediato.
                      </p>
                    </div>
                  );
                })()}
                {requisicionActiva?.observaciones_direccion && (
                  <div style={{
                    backgroundColor: '#faf5ff',
                    padding: '12px 18px',
                    borderRadius: '10px',
                    borderLeft: '4px solid #7c3aed',
                    gridColumn: '1 / -1',
                    marginBottom: '5px'
                  }}>
                    <label style={{ fontSize: '0.65rem', fontWeight: '900', color: '#6d28d9', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px', margin: 0, marginBottom: '4px' }}>
                      🏛️ Directrices de la Dirección
                    </label>
                    <p style={{ margin: 0, color: '#4c1d95', fontSize: '0.9rem', fontWeight: '600', lineHeight: '1.4' }}>
                      {requisicionActiva.observaciones_direccion}
                    </p>
                  </div>
                )}

                <div style={{
                  backgroundColor: '#f1f5f9',
                  padding: '12px 18px',
                  borderRadius: '10px',
                  borderLeft: '4px solid #94a3b8'
                }}>
                  <label style={{ fontSize: '0.65rem', fontWeight: '900', color: '#475569', textTransform: 'uppercase', display: 'block', marginBottom: '4px' }}>
                    Justificación Operativa
                  </label>
                  <p style={{ margin: 0, color: '#1e293b', fontSize: '0.9rem', fontWeight: '500', lineHeight: '1.4' }}>
                    {requisicionActiva?.justificacion || 'Sin justificación registrada'}
                  </p>
                </div>

                <div style={{
                  backgroundColor: '#fffbeb',
                  padding: '12px 18px',
                  borderRadius: '10px',
                  borderLeft: '4px solid #f59e0b'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
                    <label style={{ fontSize: '0.65rem', fontWeight: '900', color: '#92400e', textTransform: 'uppercase', display: 'block', margin: 0 }}>
                      Observaciones
                    </label>
                    {!editandoObs && (
                      <button
                        onClick={() => {
                          setObsTemporal(requisicionActiva?.observaciones || '');
                          setEditandoObs(true);
                        }}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1rem', padding: 0 }}
                        title="Editar Observaciones"
                      >
                        ✏️
                      </button>
                    )}
                  </div>
                  {editandoObs ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <textarea
                        className="input-tc"
                        style={{ minHeight: '60px', paddingTop: '10px', fontSize: '0.8rem' }}
                        value={obsTemporal}
                        onChange={(e) => setObsTemporal(e.target.value)}
                        placeholder="Actualice las observaciones aquí..."
                      />
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button className="btn-tc btn-tc-success" style={{ padding: '4px 12px', fontSize: '0.65rem' }} onClick={guardarObservacionesDirecto}>✓ GUARDAR</button>
                        <button className="btn-tc btn-tc-secondary" style={{ padding: '4px 12px', fontSize: '0.65rem' }} onClick={() => setEditandoObs(false)}>CANCELAR</button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                      {parsearObservaciones(requisicionActiva?.observaciones).length === 0 ? (
                        <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontStyle: 'italic' }}>Sin observaciones registradas</span>
                      ) : (
                        parsearObservaciones(requisicionActiva?.observaciones).map((c, idx) => (
                          <div
                            key={idx}
                            style={{
                              backgroundColor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                              padding: '8px 12px',
                              borderRadius: '8px',
                              fontSize: '0.8rem'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px', gap: '15px' }}>
                              <span style={{ fontWeight: 'bold', color: '#1e293b', fontSize: '0.75rem' }}>
                                {c.author || c.autor || 'Usuario'} {c.rol ? `(${c.rol})` : ''}
                              </span>
                              {c.date && (
                                <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>
                                  {(() => {
                                    try {
                                      const d = new Date(c.date);
                                      return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) + ' - ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: true });
                                    } catch (_e) {
                                      return '';
                                    }
                                  })()}
                                </span>
                              )}
                            </div>
                            <p style={{ margin: 0, color: '#334155', fontSize: '0.8rem', whiteSpace: 'pre-wrap', lineHeight: '1.4' }}>
                              {c.text || c.texto || ''}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* CUERPO DESPLAZABLE */}
            <div style={{ flexGrow: 1, overflowY: 'auto', padding: '20px 35px' }}>
              <table className="tc-table" style={{ fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc' }}>
                    <th style={{ width: '35px', textAlign: 'center' }} title="Seleccionar para Órden de Compra">ODC</th>
                    <th style={{ width: '40px' }}>N°</th>
                    <th style={{ width: '120px' }}>PRODUCTO</th>
                    <th style={{ textAlign: 'center', width: '60px' }}>PED.</th>
                    <th style={{ textAlign: 'center', width: '60px' }}>COMP.</th>
                    <th style={{ textAlign: 'center', width: '60px' }}>PEND.</th>
                    <th style={{ textAlign: 'center', width: '260px' }}>DETALLE PAGO / PROVEEDOR</th>
                    <th style={{ textAlign: 'right', width: '100px' }}>CANT. REAL</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>P.U. REAL</th>
                    <th style={{ textAlign: 'right', width: '100px' }}>TOTAL $</th>
                    <th style={{ textAlign: 'center', width: '80px' }}>ALMACÉN</th>
                    <th style={{ textAlign: 'center', width: '130px' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {renglones.map((f, i) => (
                    <React.Fragment key={f.id}>
                      <tr style={{
                        backgroundColor: f.anulado ? '#f8fafc' : ((Number(f.cantidad_comprada || 0) + Number(f.compra_actual_cant || 0)) >= Number(f.cantidad_pedida) ? '#f0fdf4' : 'transparent'),
                        borderLeft: f.anulado ? '4px solid #ef4444' : ((Number(f.cantidad_comprada || 0) + Number(f.compra_actual_cant || 0)) >= Number(f.cantidad_pedida) ? '4px solid #16a34a' : 'none'),
                        opacity: f.anulado ? 0.75 : 1,
                        transition: 'all 0.3s ease'
                      }}>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={f.selectedForOdc || false}
                            disabled={f.anulado}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setRenglones(prev => prev.map(r => r.id === f.id ? { ...r, selectedForOdc: checked } : r));
                            }}
                            style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#0ea5e9' }}
                            title="Seleccionar para Órden de Compra (ODC)"
                          />
                        </td>
                        <td style={{ fontWeight: 'bold' }}>{i + 1}</td>
                        <td style={{ verticalAlign: 'middle' }}>
                          <div style={{ fontWeight: 'bold', color: '#1e293b', fontSize: '0.9rem', textDecoration: f.anulado ? 'line-through' : 'none' }}>{f.descripcion}</div>
                          <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '600' }}>{f.categoria}</div>
                          {tieneHistorialPrecios(f.descripcion) && (
                            <button
                              type="button"
                              onClick={() => abrirComparativaPrecio(f)}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 8px',
                                backgroundColor: '#fef3c7',
                                color: '#92400e',
                                border: '1px solid #fde68a',
                                borderRadius: '6px',
                                fontSize: '10px',
                                fontWeight: '900',
                                cursor: 'pointer',
                                marginTop: '4px'
                              }}
                              title="Consultar mejor precio histórico y sugerencia SRM"
                            >
                              💡 Mejor Precio Histórico
                            </button>
                          )}
                          {f.beneficiario && (
                            <div style={{ 
                              fontSize: '10px', 
                              color: '#0369a1', 
                              backgroundColor: '#e0f2fe', 
                              padding: '2px 6px', 
                              borderRadius: '4px', 
                              display: 'inline-block',
                              marginTop: '4px',
                              fontWeight: 'bold' 
                            }}>
                              👤 Benef: {f.beneficiario}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', fontWeight: '650', color: '#64748b' }}>{f.cantidad_pedida} {f.uni || f.unidad || ''}</td>
                        <td style={{ textAlign: 'center', color: '#16a34a', fontWeight: '800' }}>{f.cantidad_comprada} {f.uni || f.unidad || ''}</td>
                        <td style={{
                          textAlign: 'center',
                          fontWeight: '800',
                          color: f.cantidad_pendiente > 0 ? '#f97316' : '#94a3b8'
                        }}>{f.cantidad_pendiente} {f.uni || f.unidad || ''}</td>

                        {/* CELDA COMPACTA PAGO / PROVEEDOR */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', width: '100%' }}>
                            <span style={{ fontSize: '9px', fontWeight: '900', color: '#94a3b8', textTransform: 'uppercase' }}>Categoría, Proveedor y Moneda</span>
                            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', width: '100%' }}>
                              <select
                                className="input-tc focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                style={{ flex: 1, minWidth: '80px', fontSize: '11px', padding: '4px', fontWeight: 'bold', border: '1px solid #cbd5e1', height: '32px' }}
                                value={f.categoria_proveedor || ''}
                                onChange={(e) => {
                                  actualizarFila(f.id, 'categoria_proveedor', e.target.value);
                                  actualizarFila(f.id, 'proveedor_seleccionado_id', '');
                                }}
                                disabled={f.cantidad_pendiente === 0 || f.anulado}
                              >
                                <option value="">Categoría</option>
                                {categoriasProveedores.map(cat => (
                                  <option key={cat} value={cat}>{cat}</option>
                                ))}
                              </select>
                              <select
                                className="input-tc focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                style={{ flex: 1.2, minWidth: '90px', fontSize: '11px', padding: '4px', fontWeight: 'bold', border: '1px solid #cbd5e1', height: '32px' }}
                                value={f.proveedor_seleccionado_id || ''}
                                onChange={(e) => actualizarFila(f.id, 'proveedor_seleccionado_id', e.target.value)}
                                onKeyDown={(e) => handleKeyDown(e, f.id, 'proveedor')}
                                ref={el => { if (!inputRefs.current[f.id]) inputRefs.current[f.id] = {}; inputRefs.current[f.id].proveedor = el; }}
                                disabled={f.cantidad_pendiente === 0 || f.anulado}
                              >
                                <option value="">Proveedor</option>
                                {(() => {
                                  const filtrados = proveedoresFiltradosPorFila(f);
                                  const filtradosIds = new Set(filtrados.map(p => String(p.id)));
                                  const otros = proveedores.filter(p => !filtradosIds.has(String(p.id)));

                                  if (!f.categoria_proveedor || otros.length === 0) {
                                    return proveedores.map(p => (
                                      <option key={p.id} value={p.id}>{p.razon_social}</option>
                                    ));
                                  }

                                  return (
                                    <>
                                      {filtrados.length > 0 && (
                                        <optgroup label={`Sugeridos (${filtrados.length})`}>
                                          {filtrados.map(p => (
                                            <option key={p.id} value={p.id}>{p.razon_social}</option>
                                          ))}
                                        </optgroup>
                                      )}
                                      {otros.length > 0 && (
                                        <optgroup label={`Todos los Proveedores (${otros.length})`}>
                                          {otros.map(p => (
                                            <option key={p.id} value={p.id}>{p.razon_social}</option>
                                          ))}
                                        </optgroup>
                                      )}
                                    </>
                                  );
                                })()}
                              </select>
                              <select
                                className="input-tc focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                style={{ width: '65px', fontSize: '10px', padding: '2px', height: '32px', border: '1px solid #cbd5e1', fontWeight: '800' }}
                                value={f.metodo_pago_actual || '$ / BS'}
                                onChange={(e) => actualizarFila(f.id, 'metodo_pago_actual', e.target.value)}
                                disabled={f.cantidad_pendiente === 0 || f.anulado}
                              >
                                <option value="$ / BS">$ / BS</option>
                                <option value="$ / $">$ / $</option>
                              </select>
                            </div>
                          </div>
                        </td>

                        <td style={{ verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '9px', fontWeight: '900', color: '#64748b', textAlign: 'right' }}>COMPRAR ({f.uni || f.unidad || ''})</span>
                            <input
                              className="input-tc focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                              type="number"
                              value={f.compra_actual_cant === 0 && f.compra_actual_cant !== '' ? '' : f.compra_actual_cant}
                              disabled={f.cantidad_pendiente === 0 || f.anulado}
                              style={{
                                textAlign: 'right',
                                fontWeight: '900',
                                fontSize: '13px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: '#ffffff',
                                boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
                              }}
                              onChange={(e) => actualizarFila(f.id, 'compra_actual_cant', e.target.value)}
                              onFocus={(e) => e.target.select()}
                              onKeyDown={(e) => handleKeyDown(e, f.id, 'cant')}
                              ref={el => { if (!inputRefs.current[f.id]) inputRefs.current[f.id] = {}; inputRefs.current[f.id].cant = el; }}
                            />
                          </div>
                        </td>

                        <td style={{ verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span style={{ fontSize: '9px', fontWeight: '900', color: '#64748b', textAlign: 'right' }}>P.U. REAL</span>
                            <div style={{ position: 'relative' }}>
                              <input
                                className="input-tc focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                type="number"
                                value={f.compra_actual_pu === 0 && f.compra_actual_pu !== '' ? '' : f.compra_actual_pu}
                                disabled={f.cantidad_pendiente === 0 || f.anulado}
                                style={{
                                  textAlign: 'right',
                                  fontWeight: '900',
                                  fontSize: '13px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: '#ffffff',
                                  boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.05)'
                                }}
                                onChange={(e) => actualizarFila(f.id, 'compra_actual_pu', e.target.value)}
                                onFocus={(e) => e.target.select()}
                                onKeyDown={(e) => handleKeyDown(e, f.id, 'pu')}
                                ref={el => { if (!inputRefs.current[f.id]) inputRefs.current[f.id] = {}; inputRefs.current[f.id].pu = el; }}
                              />
                              {f.variacion_precio >= 15 && (
                                <div style={{ position: 'absolute', top: '-15px', right: 0, fontSize: '8px', color: '#ef4444', fontWeight: '900' }}>
                                  ▲ {f.variacion_precio.toFixed(0)}%
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td style={{ textAlign: 'right', fontWeight: '900', color: '#0f172a', fontSize: '1rem' }}>
                          $ {f.total?.toLocaleString('de-DE')}
                          {f.anulado ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px', marginTop: '4px' }}>
                              {f.cantidad_comprada > 0 ? (
                                <span style={{ fontSize: '9px', color: '#0891b2', fontWeight: '900', backgroundColor: '#ecfeff', padding: '2px 6px', borderRadius: '4px' }}>SATISFECHO PARCIAL</span>
                              ) : (
                                <span style={{ fontSize: '9px', color: '#ef4444', fontWeight: '900', backgroundColor: '#fee2e2', padding: '2px 6px', borderRadius: '4px' }}>🚫 SIN EFECTO</span>
                              )}
                            </div>
                          ) : (Number(f.cantidad_comprada || 0) + Number(f.compra_actual_cant || 0)) >= Number(f.cantidad_pedida) ? (
                            <div style={{ fontSize: '9px', color: '#14532d', fontWeight: '900' }}>COMPLETO ✓</div>
                          ) : (Number(f.cantidad_comprada || 0) + Number(f.compra_actual_cant || 0)) > 0 ? (
                            <div style={{ fontSize: '9px', color: '#f97316', fontWeight: '900' }}>PARCIAL</div>
                          ) : null}
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          {(() => {
                            let statusAlmacen = f.estatus_almacen || (f.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras');
                            if (f.historial_compras?.length > 0) {
                              const trans = f.historial_compras.filter(h => h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION');
                              if (trans.length > 0) {
                                const allUbicados = trans.every(h => (h.estatus_almacen || (h.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras')) === 'Ubicado');
                                const anyPorClasificar = trans.some(h => (h.estatus_almacen || (h.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras')) === 'Por_Clasificar_Almacen');
                                if (allUbicados) {
                                  statusAlmacen = 'Ubicado';
                                } else if (anyPorClasificar) {
                                  statusAlmacen = 'Por_Clasificar_Almacen';
                                } else {
                                  statusAlmacen = 'Pendiente_Compras';
                                }
                              }
                            }
                            const disableAlmacen = f.anulado && (f.cantidad_comprada || 0) === 0;
                            let bg = '#f1f5f9';
                            let borderCol = '#e2e8f0';
                            let textCol = '#94a3b8';
                            let titleStr = 'Pendiente en Compras';
                            let icon = '📥';

                            if (statusAlmacen === 'Por_Clasificar_Almacen') {
                              bg = '#e0f2fe';
                              borderCol = '#0ea5e9';
                              textCol = '#0369a1';
                              titleStr = 'Enviado a Clasificación de Almacén';
                              icon = '📦';
                            } else if (statusAlmacen === 'Ubicado') {
                              bg = '#dcfce7';
                              borderCol = '#22c55e';
                              textCol = '#15803d';
                              titleStr = 'Ubicado físicamente en Almacén';
                              icon = '📦';
                            }

                            return (
                              <div
                                onClick={() => { if (!disableAlmacen) toggleAlmacen(f.id, statusAlmacen); }}
                                style={{
                                  cursor: disableAlmacen ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '32px',
                                  height: '32px',
                                  borderRadius: '8px',
                                  backgroundColor: bg,
                                  border: '1px solid',
                                  borderColor: borderCol,
                                  color: textCol,
                                  transition: 'all 0.2s',
                                  fontSize: '1.1rem',
                                  opacity: disableAlmacen ? 0.3 : 1
                                }}
                                title={disableAlmacen ? 'Renglón sin efecto' : titleStr}
                              >
                                {icon}
                              </div>
                            );
                          })()}
                        </td>

                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                            {f.hasChanges && !loading && (
                              <button
                                onClick={() => guardarUnicoRenglon(f.id)}
                                onKeyDown={(e) => handleKeyDown(e, f.id, 'save')}
                                ref={el => { if (!inputRefs.current[f.id]) inputRefs.current[f.id] = {}; inputRefs.current[f.id].save = el; }}
                                className="btn-tc btn-tc-primary focus:ring-2 focus:ring-green-500 outline-none transition-all"
                                style={{ padding: '6px 10px', fontSize: '0.65rem', fontWeight: 'bold', background: '#22c55e', border: 'none' }}
                                title="Guardar este renglón"
                              >
                                💾 GUARDAR
                              </button>
                            )}
                            <div style={{ display: 'flex', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '2px', backgroundColor: '#f1f5f9' }}>
                              {f.cantidad_pendiente > 0 && !f.anulado && (
                                <button
                                  onClick={() => {
                                    setItemParaAnular(f);
                                    setShowAnulacionModal(true);
                                  }}
                                  style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px', fontSize: '1.15rem' }}
                                  title="Anular saldo pendiente (Dejar sin efecto)"
                                >
                                  🚫
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setItemParaJustificar(f);
                                  setShowJustificacionModal(true);
                                }}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px', fontSize: '1.1rem' }}
                                title="Agregar Comentario / Justificación"
                              >
                                💬
                              </button>
                              <button
                                onClick={() => setExpandirHistorial(prev => ({ ...prev, [f.id]: !prev[f.id] }))}
                                style={{ border: 'none', background: 'none', cursor: 'pointer', padding: '4px', fontSize: '1.1rem', opacity: (f.historial_compras?.length > 0) ? 1 : 0.3 }}
                                title="Ver Historial"
                                disabled={!f.historial_compras?.length}
                              >
                                {expandirHistorial[f.id] ? '🔼' : '🕒'}
                              </button>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {expandirHistorial[f.id] && f.historial_compras?.length > 0 && (
                        <tr>
                          <td colSpan="12" style={{ padding: '0 0 15px 50px' }}>
                            <div style={{ backgroundColor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)' }}>
                              <div style={{ padding: '10px 15px', backgroundColor: '#f8fafc', fontSize: '0.75rem', fontWeight: '900', color: '#334155', display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #e2e8f0' }}>
                                <span style={{ letterSpacing: '0.05em' }}>TRAZABILIDAD Y REGISTROS DE COMPRA</span>
                                <span style={{ color: '#0ea5e9', backgroundColor: '#e0f2fe', padding: '2px 8px', borderRadius: '10px' }}>{f.historial_compras.length} EVENTOS</span>
                              </div>
                              <table style={{ width: '100%', fontSize: '0.75rem', borderCollapse: 'collapse' }}>
                                <thead>
                                  <tr style={{ backgroundColor: '#f1f5f9', color: '#475569', fontSize: '0.65rem', borderBottom: '1px solid #e2e8f0' }}>
                                    <th style={{ padding: '10px 12px', textAlign: 'left' }}>FECHA</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'left' }}>EVENTO</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'left' }}>PROVEEDOR</th>
                              <th style={{ padding: '10px 12px', textAlign: 'left' }}>DETALLE / DOCUMENTO</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>CANT.</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>P.U. REAL</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>TOTAL / COMENTARIO</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>ALM.</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>USUARIO</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'center' }}></th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {f.historial_compras.map((h, idx) => (
                                    <tr key={h.id || `${f.id}-h-${idx}`} style={{
                                      borderBottom: idx < f.historial_compras.length - 1 ? '1px solid #f1f5f9' : 'none',
                                      backgroundColor: h.tipo === 'ANULACION' ? '#fef2f2' : (h.tipo === 'JUSTIFICACION' ? '#fffbeb' : (h.tipo === 'DIRECTRIZ' ? '#faf5ff' : 'transparent')),
                                      transition: 'background-color 0.2s'
                                    }}>
                                      <td style={{ padding: '10px 12px', color: '#64748b', fontWeight: '600' }}>{new Date(h.fecha).toLocaleDateString()}</td>
                                      <td style={{
                                        padding: '10px 12px',
                                        fontWeight: '800',
                                        color: h.tipo === 'ANULACION' ? '#ef4444' : (h.tipo === 'JUSTIFICACION' ? '#d97706' : (h.tipo === 'DIRECTRIZ' ? '#7c3aed' : (h.doc_tipo === 'NC' ? '#f59e0b' : '#1e293b')))
                                      }}>
                                        {h.tipo === 'ANULACION' ? '🚫 ANULADO / SIN EFECTO' : (h.tipo === 'JUSTIFICACION' ? '⚠️ JUSTIFICACIÓN' : (h.tipo === 'DIRECTRIZ' ? '🏛️ DIRECTRIZ DIRECCIÓN' : (h.doc_tipo === 'NC' ? '💳 A CRÉDITO' : '✅ COMPRADO')))}
                                      </td>
                                      <td style={{ padding: '10px 12px', fontSize: '0.7rem', fontWeight: '700', color: '#334155' }}>
                                        {(h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION' && h.tipo !== 'DIRECTRIZ') ? (h.proveedor_nombre || 'No asignado') : '-'}
                                      </td>
                                      <td style={{ padding: '10px 12px' }}>
                                        {h.tipo === 'ANULACION' ? (
                                          <div style={{ fontStyle: 'italic', color: '#b91c1c', fontWeight: '700', fontSize: '0.75rem' }}>
                                            Motivo: {h.motivo}
                                          </div>
                                        ) : h.tipo === 'JUSTIFICACION' ? (
                                          <div style={{ fontStyle: 'italic', color: '#92400e', fontWeight: '600', fontSize: '0.7rem' }}>{h.motivo}</div>
                                        ) : h.tipo === 'DIRECTRIZ' ? (
                                          <div style={{ fontStyle: 'italic', color: '#6d28d9', fontWeight: '600', fontSize: '0.75rem' }}>{h.motivo}</div>
                                        ) : (
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                              <span style={{ fontSize: '0.6rem', backgroundColor: '#e2e8f0', color: '#475569', padding: '2px 6px', borderRadius: '4px', fontWeight: '900' }}>{h.metodo_pago}</span>
                                              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#1e293b' }}>
                                                {h.doc_tipo}: {h.doc_numero}
                                                {h.factura_url && (
                                                  <span
                                                    onClick={(e) => {
                                                      e.stopPropagation();
                                                      const url = extraerUrlLimpia(h.factura_url) || h.factura_url;
                                                      if (!url) return;
                                                      const isBase64Img = typeof url === 'string' && url.trim().startsWith('data:image/');
                                                      const isBase64Pdf = typeof url === 'string' && url.trim().startsWith('data:application/pdf');
                                                      const lower = typeof url === 'string' ? url.split('?')[0].toLowerCase() : '';
                                                      const isImg = isBase64Img || /\.(jpg|jpeg|png|webp|avif|gif|bmp|svg)($|\?)/i.test(lower);
                                                      const isPdf = isBase64Pdf || /\.pdf($|\?)/i.test(lower);
                                                      const docLabel = `${h.doc_tipo || 'DOC'}: ${h.doc_numero || ''}`.trim();
                                                      setSoportePreview({ url, etiqueta: docLabel || 'Soporte', isImg, isPdf });
                                                    }}
                                                    title="Ver Soporte"
                                                    style={{ marginLeft: '8px', cursor: 'pointer', fontSize: '1rem', display: 'inline-block' }}
                                                  >
                                                    📎
                                                  </span>
                                                )}
                                              </span>
                                            </div>
                                            {h.fecha_pago && (
                                              <div style={{ fontSize: '9px', color: '#16a34a', fontWeight: '800', textTransform: 'uppercase' }}>
                                                📅 PAGADO: {new Date(h.fecha_pago).toLocaleDateString()}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </td>
                                      <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '800', color: '#1e293b' }}>{(h.tipo === 'JUSTIFICACION' || h.tipo === 'ANULACION' || h.tipo === 'DIRECTRIZ') ? '-' : (h.cant || '-')}</td>
                                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: '#1e293b' }}>{(h.tipo === 'JUSTIFICACION' || h.tipo === 'ANULACION' || h.tipo === 'DIRECTRIZ') ? '-' : (h.pu ? `$ ${h.pu.toLocaleString('de-DE')}` : '-')}</td>
                                      <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                        {h.tipo === 'ANULACION' ? (
                                          <div style={{ fontSize: '0.7rem', color: '#7f1d1d', whiteSpace: 'pre-wrap', textAlign: 'left', backgroundColor: '#fee2e2', padding: '8px', borderRadius: '6px', border: '1px solid #fca5a5' }}>
                                            {h.comentario}
                                          </div>
                                        ) : h.tipo === 'JUSTIFICACION' ? (
                                          <div style={{ fontSize: '0.7rem', color: '#475569', whiteSpace: 'pre-wrap', textAlign: 'left', backgroundColor: '#fef3c7', padding: '8px', borderRadius: '6px', border: '1px solid #fde68a' }}>
                                            {h.comentario}
                                          </div>
                                        ) : h.tipo === 'DIRECTRIZ' ? (
                                          <div style={{ fontSize: '0.7rem', color: '#4c1d95', whiteSpace: 'pre-wrap', textAlign: 'left', backgroundColor: '#f3e8ff', padding: '8px', borderRadius: '6px', border: '1px solid #ddd6fe' }}>
                                            {h.comentario}
                                          </div>
                                        ) : <span style={{ fontWeight: '900', color: '#0ea5e9', fontSize: '0.85rem' }}>$ {(h.cant * h.pu).toLocaleString('de-DE')}</span>}
                                      </td>
                                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                        {h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION' && h.tipo !== 'DIRECTRIZ' && (() => {
                                          const subStatus = h.estatus_almacen || (h.enviado_almacen ? 'Ubicado' : 'Pendiente_Compras');
                                          let bg = '#f1f5f9';
                                          let borderCol = '#e2e8f0';
                                          let textCol = '#94a3b8';
                                          let titleStr = 'Pendiente en Compras';
                                          let icon = '📥';
                                          
                                          if (subStatus === 'Por_Clasificar_Almacen') {
                                            bg = '#e0f2fe';
                                            borderCol = '#0ea5e9';
                                            textCol = '#0369a1';
                                            titleStr = 'Enviado a Clasificación de Almacén';
                                            icon = '📦';
                                          } else if (subStatus === 'Ubicado') {
                                            bg = '#dcfce7';
                                            borderCol = '#22c55e';
                                            textCol = '#15803d';
                                            titleStr = `Ubicado: ${h.ubicacion_almacen || 'Sin ubicación registrada'}`;
                                            icon = '📦';
                                          }
                                          
                                          return (
                                            <div
                                              onClick={() => toggleAlmacenSubRow(f.id, idx, subStatus)}
                                              style={{
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                width: '24px',
                                                height: '24px',
                                                borderRadius: '6px',
                                                backgroundColor: bg,
                                                border: '1px solid',
                                                borderColor: borderCol,
                                                color: textCol,
                                                transition: 'all 0.2s',
                                                fontSize: '0.8rem'
                                              }}
                                              title={titleStr}
                                            >
                                              {icon}
                                            </div>
                                          );
                                        })()}
                                      </td>
                                      <td style={{ padding: '10px 12px', textAlign: 'right', color: '#64748b', fontSize: '0.65rem', fontWeight: '600' }}>{h.usuario_nombre}</td>
                                      <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                                        {(currentUser?.correo?.toLowerCase() === 'jcontreras.totalclean@gmail.com' || 
                                          (h && (h.usuario_id === currentUser?.id || 
                                            (h.usuario_nombre && `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim().toLowerCase() === h.usuario_nombre.trim().toLowerCase())))) && (
                                          <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                                            <button
                                              onClick={() => eliminarEntradaHistorial(f.id, idx)}
                                              style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#ef4444', fontSize: '1rem', transition: 'transform 0.2s' }}
                                              onMouseOver={(e) => e.currentTarget.style.transform = 'scale(1.2)'}
                                              onMouseOut={(e) => e.currentTarget.style.transform = 'scale(1)'}
                                              title="Eliminar Registro"
                                            >
                                              🗑️
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>

              <div style={{ marginTop: '30px', display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(0, 1fr)', gap: '40px' }}>
                <div style={{ backgroundColor: '#f8fafc', padding: '20px', borderRadius: '15px', border: '1px solid #e2e8f0' }}>
                  <div
                    onClick={() => setExpandirSoportes(!expandirSoportes)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: 'pointer',
                      marginBottom: '15px'
                    }}
                  >
                    <h4 style={{ margin: 0, fontSize: '0.9rem', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      🧾 Soporte de Documentos
                      <span style={{ fontSize: '0.7rem', color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: '10px' }}>
                        {facturasUrls.length} archivos
                      </span>
                    </h4>
                    <ChevronDown size={18} style={{ transform: expandirSoportes ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                  </div>

                  {expandirSoportes && (
                    <div style={{ display: 'flex', gap: '15px', flexWrap: 'wrap', marginBottom: '20px' }}>
                      {facturasUrls.map((item, idx) => {
                        const url = (() => {
                          if (typeof item === 'string') {
                            if (item.trim().startsWith('{')) {
                              try { return JSON.parse(item).url; } catch (e) { return item; }
                            }
                            return item;
                          }
                          return item?.url;
                        })();
                        const etiqueta = (() => {
                          let raw = '';
                          if (typeof item === 'string') {
                            if (item.trim().startsWith('{')) {
                              try {
                                const parsed = JSON.parse(item);
                                raw = parsed.etiqueta || parsed.name || '';
                              } catch (e) { raw = ''; }
                            }
                          } else if (item && typeof item === 'object') {
                            raw = item.etiqueta || item.name || '';
                          }
                          if (raw && !raw.startsWith('data:') && raw !== 'Archivo sin etiqueta') {
                            return raw;
                          }
                          return `Soporte ${idx + 1}`;
                        })();
                        if (!url || url.length < 5) return null;

                        const isBase64Img = typeof url === 'string' && url.trim().startsWith('data:image/');
                        const isBase64Pdf = typeof url === 'string' && url.trim().startsWith('data:application/pdf');
                        const lowerUrl = typeof url === 'string' ? url.split('?')[0].toLowerCase() : '';
                        const isImg = isBase64Img || /\.(jpg|jpeg|png|webp|avif|gif|bmp|svg)($|\?)/i.test(lowerUrl);
                        const isPdf = isBase64Pdf || /\.pdf($|\?)/i.test(lowerUrl);
                        const isExcel = /\.(xls|xlsx|csv)$/i.test(lowerUrl);
                        const isWord = /\.(doc|docx)$/i.test(lowerUrl);
                        const isPowerPoint = /\.(ppt|pptx)$/i.test(lowerUrl);

                        let fileInfo = { iconColor: '#64748b', bgColor: '#f8fafc', label: 'DOC' };
                        if (isPdf) {
                          fileInfo = { iconColor: '#ef4444', bgColor: '#fef2f2', label: 'PDF' };
                        } else if (isExcel) {
                          fileInfo = { iconColor: '#10b981', bgColor: '#ecfdf5', label: 'EXCEL' };
                        } else if (isWord) {
                          fileInfo = { iconColor: '#2563eb', bgColor: '#eff6ff', label: 'WORD' };
                        } else if (isPowerPoint) {
                          fileInfo = { iconColor: '#f97316', bgColor: '#fff7ed', label: 'PPT' };
                        }

                        return (
                          <div key={idx} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '5px', width: '80px' }}>
                            <div
                              onClick={() => setSoportePreview({ url, etiqueta, isImg, isPdf })}
                              style={{
                                display: 'block',
                                width: '80px', height: '80px',
                                borderRadius: '10px',
                                overflow: 'hidden',
                                border: '2px solid #cbd5e1',
                                backgroundColor: 'white',
                                transition: 'all 0.2s ease',
                                boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                                cursor: 'pointer',
                                position: 'relative'
                              }}
                              title={`Click para ver: ${etiqueta}`}
                            >
                              {isImg ? (
                                <img src={url} alt={etiqueta} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              ) : (
                                <div style={{
                                  width: '100%', height: '100%',
                                  display: 'flex', flexDirection: 'column',
                                  alignItems: 'center', justifyContent: 'center',
                                  backgroundColor: fileInfo.bgColor, color: fileInfo.iconColor
                                }}>
                                  <FileText size={24} style={{ marginBottom: '4px' }} />
                                  <span style={{ fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>{fileInfo.label}</span>
                                </div>
                              )}
                            </div>
                            <input
                              type="text"
                              placeholder="Nombre..."
                              value={etiqueta}
                              onChange={(e) => renombrarAdjunto(idx, e.target.value)}
                              style={{
                                fontSize: '0.6rem',
                                padding: '2px 4px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '4px',
                                width: '100%',
                                boxSizing: 'border-box',
                                backgroundColor: 'white',
                                textAlign: 'center'
                              }}
                            />
                            <button
                              onClick={() => eliminarSoporteReal(idx, url)}
                              style={{ position: 'absolute', top: '-8px', right: '-8px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: '22px', height: '22px', fontSize: '12px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 4px rgba(0,0,0,0.2)', fontWeight: 'bold', zIndex: 10 }}
                              title="Eliminar Soporte Definitivamente"
                            >
                              X
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <label className="btn-tc btn-tc-secondary" style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px' }}>
                    {uploading ? <Loader2 className="animate-spin" size={16} /> : <Upload size={16} />}
                    <span>{uploading ? 'Subiendo...' : 'Adjuntar Documento'}</span>
                    <input type="file" multiple hidden onChange={subirFactura} disabled={uploading} />
                  </label>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                     <div style={{ 
                        backgroundColor: '#f0fdf4', 
                        padding: '15px 25px', 
                        borderRadius: '16px', 
                        border: '1px solid #dcfce7',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '15px',
                        marginBottom: '15px',
                        width: '100%',
                        boxShadow: '0 2px 4px rgba(22, 163, 74, 0.05)',
                        boxSizing: 'border-box'
                      }}>
                        <div style={{ 
                          backgroundColor: '#16a34a', 
                          color: 'white', 
                          width: '40px', 
                          height: '40px', 
                          borderRadius: '12px', 
                          display: 'flex', 
                          alignItems: 'center', 
                          justifyContent: 'center',
                          boxShadow: '0 4px 10px rgba(22, 163, 74, 0.2)'
                        }}>
                          <CheckCircle2 size={22} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontSize: '0.65rem', fontWeight: '900', color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Monto Facturado (FAC)
                          </span>
                          <span style={{ fontSize: '1.4rem', fontWeight: '1000', color: '#16a34a' }}>
                            $ {montoPagadoF.toLocaleString('de-DE')}
                          </span>
                        </div>
                      </div>

                  <div className="totals-container" style={{ width: '100%' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span className="stat-label" style={{ fontSize: '1rem' }}>SUB-TOTAL ($ / BS):</span>
                      <span style={{ fontWeight: 'bold', fontSize: '1.4rem' }}>$ {subTotalCalculado.toLocaleString('de-DE')}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid #e2e8f0', paddingTop: '10px' }}>
                      <span style={{ fontWeight: '900', color: '#1e293b', fontSize: '1.2rem' }}>TOTAL FINAL (C/IVA):</span>
                      <span style={{ fontSize: '2rem', fontWeight: '900', color: '#0ea5e9' }}>$ {totalCalculado.toLocaleString('de-DE')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* PIE DE PÁGINA FIJO */}
            <div style={{ padding: '20px 35px 30px 35px', flexShrink: 0, borderTop: '1px solid #e2e8f0', backgroundColor: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                className="btn-tc btn-tc-secondary"
                onClick={intentarCerrarModal}
                style={{ padding: '12px 25px', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #e2e8f0' }}
              >
                CERRAR
              </button>

              <div style={{ display: 'flex', gap: '12px' }}>
                <button
                  className="btn-tc"
                  onClick={abrirModalOdc}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 18px',
                    backgroundColor: '#0ea5e9',
                    color: 'white',
                    fontWeight: '900',
                    borderRadius: '10px',
                    border: 'none',
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(14, 165, 233, 0.3)'
                  }}
                  title="Generar e Imprimir Órden de Compra (F-ADM-01-2)"
                >
                  🛍️ GENERAR ODC
                </button>
                <button
                  className="btn-tc btn-tc-secondary"
                  onClick={generarGuiaChoferPDF}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Descargar Guía para el Chofer (Sin Precios)"
                >
                  📄 IMPRIMIR GUÍA CHOFER
                </button>
                <button
                  className="btn-tc btn-tc-secondary"
                  onClick={generarRequisicionPDF}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                  title="Descargar Requisición en PDF"
                >
                  📄 IMPRIMIR REQUISICIÓN
                </button>
                <button
                  className="btn-tc"
                  onClick={() => guardarCambiosProcesamiento(true)}
                  disabled={loading}
                  style={{ padding: '12px 25px', backgroundColor: 'transparent', border: '2px solid #1e293b', color: '#1e293b', fontWeight: 'bold' }}
                >
                  {loading ? <Loader2 className="animate-spin" size={16} /> : 'GUARDAR BORRADOR'}
                </button>
                <button
                  className="btn-tc btn-tc-success"
                  onClick={() => guardarCambiosProcesamiento(false)}
                  disabled={loading || renglones.some(r => r.compra_actual_cant > 0)}
                  style={{ padding: '12px 30px', backgroundColor: '#16a34a', color: 'white', fontWeight: '900', boxShadow: '0 4px 14px rgba(22, 163, 74, 0.3)' }}
                >
                  {loading ? <Loader2 className="animate-spin" size={16} /> : 'PROCESAR COMPRA'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL DE JUSTIFICACIÓN DE RETRASO --- */}
      {showJustificacionModal && (
        <div className="modal-overlay" style={{ zIndex: 3000 }}>
          <div className="modal-card animate-modal" style={{ maxWidth: '600px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h3 style={{ margin: 0, color: '#1e293b' }}>Justificación de Retraso / Avance</h3>
              <button onClick={() => setShowJustificacionModal(false)} style={{ border: 'none', background: 'none', cursor: 'pointer', fontSize: '1.5rem' }}>×</button>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                ÍTEM: {itemParaJustificar?.descripcion}
              </label>
              <select
                className="input-tc"
                value={motivoRetraso}
                onChange={(e) => setMotivoRetraso(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="">Seleccione un motivo...</option>
                <option value="Disponibilidad Presupuestaria">Disponibilidad Presupuestaria</option>
                <option value="Ítem no Localizado">Ítem no Localizado</option>
                <option value="Definición Técnica Insuficiente">Definición Técnica Insuficiente</option>
                <option value="En Espera de Aprobación Precios">En Espera de Aprobación Precios</option>
                <option value="Otros">Otros</option>
              </select>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                COMENTARIO DETALLADO  (OBLIGATORIO)
              </label>
              <textarea
                className="input-tc"
                style={{ width: '100%', minHeight: '120px', paddingTop: '10px' }}
                placeholder="Explique el estado o problema específico..."
                value={comentarioRetraso}
                onChange={(e) => setComentarioRetraso(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn-tc btn-tc-secondary" onClick={() => setShowJustificacionModal(false)}>Cancelar</button>
              <button
                className="btn-tc btn-tc-primary"
                onClick={guardarJustificacion}
                disabled={loading}
              >
                {loading ? <Loader2 className="animate-spin" size={16} /> : 'Guardar Justificación'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showPostergarModal && (
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div className="modal-card animate-modal" style={{ maxWidth: '500px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
              <div style={{ backgroundColor: '#fffbeb', padding: '10px', borderRadius: '50%' }}>
                <Clock size={24} color="#d97706" />
              </div>
              <h2 style={{ margin: 0 }}>Postergar Gestión de Compra</h2>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '20px' }}>
              Está a punto de <strong>pausar el tiempo de SLA</strong> para esta requisición. Esto se verá reflejado en los reportes de auditoría.
            </p>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                MOTIVO PRINCIPAL DE LA PAUSA (OBLIGATORIO)
              </label>
              <select
                className="input-tc"
                style={{ width: '100%', marginBottom: '10px' }}
                value={motivoCategoria}
                onChange={(e) => setMotivoCategoria(e.target.value)}
              >
                <option value="">Seleccione una categoría...</option>
                <option value="Espera de Proveedor">Espera de Proveedor (Cotización/Stock)</option>
                <option value="Presupuesto">Falta de Disponibilidad Presupuestaria</option>
                <option value="Definición Técnica">Aclaratoria Técnica Pendiente (Usuario)</option>
                <option value="Logística">Retraso en Logística / Importación</option>
                <option value="Otro">Otro (Especificar en comentario)</option>
              </select>

              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                DETALLE ADICIONAL
              </label>
              <textarea
                className="input-tc"
                style={{ width: '100%', minHeight: '80px', paddingTop: '10px' }}
                placeholder="Escriba detalles específicos sobre la causa de la pausa..."
                value={comentarioPostergacion}
                onChange={(e) => setComentarioPostergacion(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn-tc btn-tc-secondary" onClick={() => setShowPostergarModal(false)}>CANCELAR</button>
              <button
                className="btn-tc"
                style={{ backgroundColor: '#d97706', color: 'white', border: 'none' }}
                onClick={() => ejecutarCambioPausa(requisicionActiva, true, comentarioPostergacion)}
                disabled={loading || !motivoCategoria || !comentarioPostergacion.trim()}
              >
                {loading ? <Loader2 className="animate-spin" size={16} /> : 'PAUSAR TIEMPOS'}
              </button>
            </div>
          </div>
        </div>
      )}
      {showAnulacionModal && itemParaAnular && (
        <div className="modal-overlay" style={{ zIndex: 10000 }}>
          <div className="modal-card animate-modal" style={{ maxWidth: '500px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px' }}>
              <div style={{ backgroundColor: '#fee2e2', padding: '10px', borderRadius: '50%' }}>
                <AlertCircle size={24} color="#ef4444" />
              </div>
              <h2 style={{ margin: 0, color: '#ef4444', fontSize: '1.25rem' }}>Anular Saldo Pendiente</h2>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '20px', lineHeight: '1.4' }}>
              Estás a punto de anular el saldo pendiente del ítem <strong>{itemParaAnular.descripcion || itemParaAnular.desc}</strong>. Esta acción reducirá la cantidad pendiente a <strong>0</strong> y liberará cualquier fondo reservado.
            </p>

            <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '8px', marginBottom: '20px', fontSize: '0.8rem', color: '#334155' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span>Cantidad Pedida:</span>
                <span style={{ fontWeight: 'bold' }}>{itemParaAnular.cantidad_pedida || itemParaAnular.cant}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                <span>Cantidad Comprada:</span>
                <span style={{ fontWeight: 'bold' }}>{itemParaAnular.cantidad_comprada || 0}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ef4444', fontWeight: 'bold' }}>
                <span>Cantidad a Anular:</span>
                <span>{itemParaAnular.cantidad_pendiente}</span>
              </div>
            </div>

            <div style={{ marginBottom: '15px' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                MOTIVO DE LA ANULACIÓN (OBLIGATORIO)
              </label>
              <select
                className="input-tc"
                style={{ width: '100%', marginBottom: '15px' }}
                value={motivoAnulacion}
                onChange={(e) => setMotivoAnulacion(e.target.value)}
              >
                <option value="">Seleccione un motivo...</option>
                <option value="Ya se encuentra en stock">Ya se encuentra en stock</option>
                <option value="Ya no hace falta / No requerido">Ya no hace falta / No requerido</option>
                <option value="Duplicado">Duplicado</option>
                <option value="Otro">Otro (Especifique en comentarios)</option>
              </select>

              <label style={{ fontSize: '0.75rem', fontWeight: 'bold', color: '#64748b', display: 'block', marginBottom: '5px' }}>
                COMENTARIO / EXPLICACIÓN DETALLADA (OBLIGATORIO)
              </label>
              <textarea
                className="input-tc"
                style={{ width: '100%', minHeight: '100px', paddingTop: '10px' }}
                placeholder="Por favor, explique la razón por la que se anula esta cantidad..."
                value={comentarioAnulacion}
                onChange={(e) => setComentarioAnulacion(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button className="btn-tc btn-tc-secondary" onClick={() => {
                setShowAnulacionModal(false);
                setMotivoAnulacion('');
                setComentarioAnulacion('');
              }}>
                Cancelar
              </button>
              <button
                className="btn-tc"
                style={{ backgroundColor: '#ef4444', color: 'white', border: 'none' }}
                onClick={ejecutarAnulacionFila}
                disabled={loading || !motivoAnulacion || comentarioAnulacion.trim().length < 5}
              >
                {loading ? <Loader2 className="animate-spin" size={16} /> : 'ANULAR SALDO'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL DE ASIGNACIÓN DE FONDO (FINANZAS / ADMINISTRACIÓN) */}
      {showModalPresupuesto && (
        <div className="sf-modal-overlay">
          <div className="sf-modal-container" style={{ maxWidth: '500px', borderRadius: '20px', padding: '25px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>💰</div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: '#0f172a' }}>Asignar Fondo a Compras</h3>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#64748b' }}>Cuentas por Pagar / Finanzas SITC</p>
                </div>
              </div>
              <button onClick={() => setShowModalPresupuesto(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}><X size={20} /></button>
            </div>

            <form onSubmit={guardarAporteFondo} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>MONTO A APORTAR ($ USD)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder="Ej: 5000.00"
                  value={nuevoMontoFondo}
                  onChange={(e) => setNuevoMontoFondo(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '1.1rem', fontWeight: '900', color: '#0f172a', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>CONCEPTO / OBSERVACIONES</label>
                <input
                  type="text"
                  placeholder="Ej: Asignación Semanal de Fondos para Operaciones"
                  value={conceptoFondo}
                  onChange={(e) => setConceptoFondo(e.target.value)}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.85rem', color: '#0f172a', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ backgroundColor: '#f8fafc', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '0.75rem', color: '#475569' }}>
                💡 <strong>Nota:</strong> Este monto se sumará al fondo total asignado para compras y actualizará el saldo disponible inmediatamente.
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" onClick={() => setShowModalPresupuesto(false)} style={{ padding: '8px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: 'white', color: '#475569', fontWeight: '700', fontSize: '0.85rem', cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button type="submit" disabled={guardandoFondo} style={{ padding: '8px 20px', borderRadius: '10px', border: 'none', background: '#0f172a', color: 'white', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer' }}>
                  {guardandoFondo ? 'Guardando...' : '💾 Registrar Fondo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE COMPARATIVA Y MEJOR PRECIO POR PRODUCTO */}
      {showComparativaModal && itemParaComparar && (
        <div className="sf-modal-overlay" style={{ zIndex: 1100 }}>
          <div className="sf-modal-container" style={{ maxWidth: '850px', width: '90%', borderRadius: '24px', padding: '25px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '15px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#fef3c7', color: '#b45309', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>💡</div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '900', color: '#0f172a' }}>
                    Comparativa de Precios por Producto
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                    Ítem: <strong style={{ color: '#0f172a' }}>{itemParaComparar.descripcion}</strong>
                  </p>
                </div>
              </div>
              <button onClick={() => setShowComparativaModal(false)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '10px', width: '32px', height: '32px', cursor: 'pointer', color: '#64748b' }}><X size={18} /></button>
            </div>

            <div style={{ maxHeight: '400px', overflowY: 'auto', borderRadius: '12px', border: '1px solid #e2e8f0', marginBottom: '20px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                <thead style={{ backgroundColor: '#f1f5f9', color: '#475569', fontWeight: '800', position: 'sticky', top: 0 }}>
                  <tr>
                    <th style={{ padding: '10px 12px' }}>PROVEEDOR</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>P. UNITARIO ($)</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>CALIFICACIÓN</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>CRÉDITO</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>FECHA</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>REQ</th>
                  </tr>
                </thead>
                <tbody>
                  {historialPreciosProducto.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
                        No hay historial de compras registrado para este producto.
                      </td>
                    </tr>
                  ) : (
                    historialPreciosProducto.map((c, idx) => {
                      const esMejor = idx === 0;
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: esMejor ? '#f0fdf4' : (idx % 2 === 0 ? 'white' : '#fafafa') }}>
                          <td style={{ padding: '10px 12px', fontWeight: '700', color: '#0f172a' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span>{c.proveedor_nombre}</span>
                              {esMejor && (
                                <span style={{ backgroundColor: '#dcfce7', color: '#15803d', fontSize: '9px', fontWeight: '900', padding: '2px 6px', borderRadius: '4px' }}>
                                  🏆 MEJOR PRECIO
                                </span>
                              )}
                              {c.proveedor_preferencial && (
                                <span style={{ backgroundColor: '#fef3c7', color: '#b45309', fontSize: '9px', fontWeight: '900', padding: '2px 6px', borderRadius: '4px' }}>
                                  ⭐ PREFERENCIAL
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '900', color: esMejor ? '#16a34a' : '#0f172a', fontSize: '13px' }}>
                            $ {c.pu.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                            <span style={{ color: '#f59e0b', fontSize: '12px' }}>
                              {'★'.repeat(c.calificacion_precio)}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '700', color: '#475569' }}>
                            {c.dias_credito > 0 ? `${c.dias_credito} días` : 'Contado'}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', color: '#64748b' }}>
                            {c.fecha}
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'center', fontWeight: '800', color: '#0284c7' }}>
                            {c.requisicion}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button onClick={() => setShowComparativaModal(false)} style={{ padding: '8px 20px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f1f5f9', color: '#475569', fontWeight: '700', fontSize: '0.85rem', cursor: 'pointer' }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      {showOdcModal && (
        <div className="modal-overlay" style={{ zIndex: 3500 }}>
          <div className="modal-card animate-modal" style={{ maxWidth: '1180px', width: '96vw', maxHeight: '92vh', overflowY: 'auto', padding: '24px 28px' }}>
            {/* Header del Modal */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ backgroundColor: '#0ea5e9', color: 'white', padding: '4px 10px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '900', letterSpacing: '0.5px' }}>EMISIÓN DE ODC</span>
                <h2 style={{ margin: 0, color: '#0f172a', fontSize: '1.25rem', fontWeight: '900' }}>
                  Generar Órden de Compra — <span style={{ color: '#0284c7' }}>{requisicionActiva?.correlativo_req || requisicionActiva?.correlativo || (requisicionActiva?.id ? `REQ-${requisicionActiva.id}` : '')}</span>
                </h2>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', padding: '5px 12px', borderRadius: '8px', fontSize: '0.78rem', color: '#334155' }}>
                  <strong>Centro de Costo:</strong> <span style={{ color: '#0284c7', fontWeight: '800' }}>{requisicionActiva?.centro_costo || requisicionActiva?.centroCosto || requisicionActiva?.obra || 'No especificado'}</span>
                </div>
                <button onClick={() => setShowOdcModal(false)} style={{ border: 'none', background: '#f1f5f9', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', fontWeight: 'bold', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>✕</button>
              </div>
            </div>

            {/* CONTENEDOR HORIZONTAL PRINCIPAL DE 2 BOXES */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '16px', marginBottom: '18px', alignItems: 'stretch' }}>
              
              {/* BOX 1 (IZQUIERDO): PROVEEDOR Y FINANZAS */}
              <div style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid #e2e8f0',
                borderRadius: '16px',
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
                  🏢 <span>Proveedor & Modalidad de Pago</span>
                </div>

                {/* Categoría y Proveedor */}
                <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', gap: '10px', alignItems: 'flex-start' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: '800', color: '#0284c7', display: 'block', marginBottom: '4px' }}>CATEGORÍA</label>
                    <select
                      className="input-tc"
                      style={{ width: '100%', padding: '8px 10px', fontWeight: '800', borderRadius: '8px', border: '1px solid #38bdf8', backgroundColor: '#f0f9ff', color: '#0284c7', fontSize: '0.78rem' }}
                      value={filtroCatProvOdc}
                      onChange={(e) => setFiltroCatProvOdc(e.target.value)}
                    >
                      <option value="TODAS">Todas ({proveedores.length})</option>
                      {categoriasProveedoresOdc.map(cat => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>PROVEEDOR * ({proveedoresOdcFiltrados.length})</label>
                    <select
                      className="input-tc"
                      style={{ width: '100%', padding: '8px 10px', fontWeight: '700', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }}
                      value={odcForm.proveedor_id}
                      onChange={(e) => {
                        const provId = e.target.value;
                        const prov = proveedores.find(p => String(p.id) === String(provId));
                        let defaultCtaStr = '';
                        if (prov?.cuentas_bancarias) {
                          let ctas = [];
                          if (Array.isArray(prov.cuentas_bancarias)) ctas = prov.cuentas_bancarias;
                          else if (typeof prov.cuentas_bancarias === 'string') {
                            try { ctas = JSON.parse(prov.cuentas_bancarias); } catch { ctas = []; }
                          }
                          if (ctas.length > 0) {
                            const c0 = ctas[0];
                            defaultCtaStr = `${c0.banco || 'Banco'} (${c0.moneda || 'USD'}) - N° Cuenta: ${c0.nro_cuenta || 'N/A'} - Titular: ${c0.titular || 'N/A'} (${c0.rif || 'N/A'}) ${c0.tipo_cuenta ? `[${c0.tipo_cuenta}]` : ''}`;
                          }
                        }
                        setOdcForm(prev => ({
                          ...prev,
                          proveedor_id: provId,
                          cuenta_bancaria_proveedor: defaultCtaStr,
                          tipo_pago: prov?.condicion_pago_defecto || prev.tipo_pago,
                          dias_credito: prov?.dias_credito_habituales || prov?.dias_credito || 0
                        }));
                      }}
                    >
                      <option value="">Seleccione Proveedor...</option>
                      {(() => {
                        const filtrados = proveedoresOdcFiltrados;
                        const filtradosIds = new Set(filtrados.map(p => String(p.id)));
                        const otros = proveedores.filter(p => !filtradosIds.has(String(p.id)));

                        if (!filtroCatProvOdc || filtroCatProvOdc === 'TODAS' || otros.length === 0) {
                          return proveedores.map(p => (
                            <option key={p.id} value={p.id}>{p.razon_social} {p.rif ? `(${p.rif})` : ''}</option>
                          ));
                        }

                        return (
                          <>
                            {filtrados.length > 0 && (
                              <optgroup label={`Categoría: ${filtroCatProvOdc} (${filtrados.length})`}>
                                {filtrados.map(p => (
                                  <option key={p.id} value={p.id}>{p.razon_social} {p.rif ? `(${p.rif})` : ''}</option>
                                ))}
                              </optgroup>
                            )}
                            {otros.length > 0 && (
                              <optgroup label={`Otros Proveedores (${otros.length})`}>
                                {otros.map(p => (
                                  <option key={p.id} value={p.id}>{p.razon_social} {p.rif ? `(${p.rif})` : ''}</option>
                                ))}
                              </optgroup>
                            )}
                          </>
                        );
                      })()}
                    </select>

                    {/* Chip Datos Contacto / Teléfono */}
                    {(() => {
                      const provSel = proveedores.find(p => 
                        String(p.id) === String(odcForm.proveedor_id) ||
                        (p.rif && odcForm.proveedor_rif && p.rif.trim().toUpperCase() === odcForm.proveedor_rif.trim().toUpperCase()) ||
                        (p.razon_social && odcForm.proveedor_nombre && p.razon_social.trim().toUpperCase() === odcForm.proveedor_nombre.trim().toUpperCase())
                      );
                      if (!provSel) return null;
                      const tel = provSel.telefono || provSel.contacto_telefono;
                      return (
                        <div style={{ marginTop: '5px', fontSize: '0.70rem', color: '#0369a1', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd', padding: '4px 8px', borderRadius: '6px', fontWeight: '700', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                          <span>📞 <strong>{tel || 'Sin teléfono'}</strong></span>
                          {provSel.persona_contacto && <span>👤 <strong>{provSel.persona_contacto}</strong></span>}
                          {provSel.rif && <span>🆔 <strong>{provSel.rif}</strong></span>}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Cuenta Bancaria de Destino */}
                {(() => {
                  const provSeleccionado = proveedores.find(p => 
                    String(p.id) === String(odcForm.proveedor_id) ||
                    (p.rif && odcForm.proveedor_rif && p.rif.trim().toUpperCase() === odcForm.proveedor_rif.trim().toUpperCase()) ||
                    (p.razon_social && odcForm.proveedor_nombre && p.razon_social.trim().toUpperCase() === odcForm.proveedor_nombre.trim().toUpperCase())
                  );
                  let ctasProv = [];
                  if (provSeleccionado?.cuentas_bancarias) {
                    if (Array.isArray(provSeleccionado.cuentas_bancarias)) ctasProv = provSeleccionado.cuentas_bancarias;
                    else if (typeof provSeleccionado.cuentas_bancarias === 'string') {
                      try { ctasProv = JSON.parse(provSeleccionado.cuentas_bancarias); } catch { ctasProv = []; }
                    }
                  }

                  return (
                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: '800', color: '#0ea5e9', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                        <Landmark size={13} /> CUENTA BANCARIA DE DESTINO (PAGO PROVEEDOR)
                      </label>
                      <select
                        className="input-tc"
                        style={{ width: '100%', padding: '8px 10px', fontWeight: '700', borderRadius: '8px', border: '1px solid #0ea5e9', backgroundColor: ctasProv.length > 0 ? '#f0f9ff' : '#fff', fontSize: '0.78rem' }}
                        value={odcForm.cuenta_bancaria_proveedor || ''}
                        onChange={(e) => setOdcForm(prev => ({ ...prev, cuenta_bancaria_proveedor: e.target.value }))}
                      >
                        <option value="">-- Seleccionar Cuenta Bancaria de Pago --</option>
                        {ctasProv.map((c, idx) => {
                          const label = `${c.banco || 'Banco'} (${c.moneda || 'USD'}) - N° Cuenta: ${c.nro_cuenta || 'N/A'} - Titular: ${c.titular || 'N/A'} (${c.rif || 'N/A'}) ${c.tipo_cuenta ? `[${c.tipo_cuenta}]` : ''}`;
                          return <option key={idx} value={label}>{label}</option>;
                        })}
                        {ctasProv.length === 0 && (
                          <option value="" disabled>El proveedor no posee cuentas bancarias registradas</option>
                        )}
                      </select>
                    </div>
                  );
                })()}

                {/* Condición de Pago, Moneda e IVA en una fila horizontal compacta */}
                <div style={{ display: 'grid', gridTemplateColumns: odcForm.tipo_pago === 'CREDITO' ? '1fr 75px 1.1fr auto' : '1fr 1.1fr auto', gap: '8px', alignItems: 'flex-end', paddingTop: '4px' }}>
                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>CONDICIÓN PAGO *</label>
                    <select
                      className="input-tc"
                      style={{ width: '100%', padding: '7px 8px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                      value={odcForm.tipo_pago}
                      onChange={(e) => setOdcForm(prev => ({ ...prev, tipo_pago: e.target.value }))}
                    >
                      <option value="CONTADO">CONTADO</option>
                      <option value="CREDITO">CRÉDITO</option>
                    </select>
                  </div>

                  {odcForm.tipo_pago === 'CREDITO' && (
                    <div>
                      <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>DÍAS</label>
                      <input
                        type="number"
                        className="input-tc"
                        style={{ width: '100%', padding: '7px 6px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', textAlign: 'center' }}
                        value={odcForm.dias_credito}
                        onChange={(e) => setOdcForm(prev => ({ ...prev, dias_credito: e.target.value }))}
                      />
                    </div>
                  )}

                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>MONEDA / MODALIDAD</label>
                    <select
                      className="input-tc"
                      style={{ width: '100%', padding: '7px 8px', fontWeight: '800', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.78rem' }}
                      value={['USD', '$/$'].includes(odcForm.moneda) ? '$/$' : (['BS', 'VES', 'Bs/$', 'BS/$', '$ / BS'].includes(odcForm.moneda) ? 'Bs/$' : 'OTRA')}
                      onChange={(e) => {
                        const mon = e.target.value;
                        setOdcForm(prev => ({
                          ...prev,
                          moneda: mon === 'OTRA' ? (prev.moneda_custom || 'OTRA') : mon,
                          tasa_bcv: 1
                        }));
                      }}
                    >
                      <option value="$/$">$ / $ (Pago $)</option>
                      <option value="Bs/$">Bs / $ (Pago Bs ref $)</option>
                      <option value="OTRA">+ Otra moneda...</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', paddingBottom: '6px' }}>
                    <input
                      type="checkbox"
                      id="aplica_iva_cb"
                      checked={odcForm.aplica_iva}
                      onChange={(e) => setOdcForm(prev => ({ ...prev, aplica_iva: e.target.checked }))}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                    />
                    <label htmlFor="aplica_iva_cb" style={{ fontSize: '0.75rem', fontWeight: '800', color: '#1e293b', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                      IVA (16%)
                    </label>
                  </div>
                </div>

                {(!['USD', '$/$', 'BS', 'VES', 'Bs/$', 'BS/$', '$ / BS'].includes(odcForm.moneda) || odcForm.moneda === 'OTRA') && (
                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#0284c7', display: 'block', marginBottom: '4px' }}>NOMBRE DE MONEDA *</label>
                    <input
                      type="text"
                      className="input-tc"
                      placeholder="Ej: EUR, COP, BRL..."
                      style={{ width: '100%', padding: '6px 10px', fontWeight: '800', borderRadius: '8px', border: '1px solid #0284c7', backgroundColor: '#f0f9ff', fontSize: '0.78rem' }}
                      value={odcForm.moneda_custom || (['USD', '$/$', 'BS', 'VES', 'Bs/$', 'BS/$'].includes(odcForm.moneda) ? '' : odcForm.moneda)}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setOdcForm(prev => ({ ...prev, moneda_custom: val, moneda: val || 'OTRA' }));
                      }}
                    />
                  </div>
                )}
              </div>

              {/* BOX 2 (DERECHO): DESTINO, LOGÍSTICA & COTIZACIÓN */}
              <div style={{
                backgroundColor: '#ffffff',
                border: '1.5px solid #e2e8f0',
                borderRadius: '16px',
                padding: '16px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
              }}>
                <div style={{ fontSize: '0.8rem', fontWeight: '900', color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '6px' }}>
                  <span>📍 <span>Destino de Entrega & Logística</span></span>
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                    {odcForm.despachar_a_id && (
                      <button
                        type="button"
                        onClick={() => eliminarDestino(odcForm.despachar_a_id)}
                        style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: '0.70rem', fontWeight: '800', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '3px' }}
                        title="Eliminar este destino de entrega"
                      >
                        <Trash2 size={12} /> Eliminar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowNuevoDestinoModal(true)}
                      style={{ background: 'none', border: 'none', color: '#0ea5e9', fontSize: '0.70rem', fontWeight: '800', cursor: 'pointer' }}
                    >
                      + Nuevo Destino
                    </button>
                  </div>
                </div>

                {/* Despachar a Selector */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>DESPACHAR A (LUGAR DE ENTREGA) *</label>
                  <select
                    className="input-tc"
                    style={{ width: '100%', padding: '8px 10px', fontWeight: '700', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '0.82rem' }}
                    value={odcForm.despachar_a_id}
                    onChange={(e) => {
                      const destId = e.target.value;
                      const dest = destinosDespacho.find(d => String(d.id) === String(destId));
                      setOdcForm(prev => ({
                        ...prev,
                        despachar_a_id: destId,
                        despachar_a_direccion: dest ? (dest.direccion && dest.direccion !== 'null' ? `${dest.nombre} - ${dest.direccion}` : dest.nombre) : ''
                      }));
                    }}
                  >
                    <option value="">Seleccione Destino de Entrega...</option>
                    {destinosDespacho.map(d => (
                      <option key={d.id} value={d.id}>{d.nombre}{d.direccion && d.direccion !== 'null' ? ` (${d.direccion})` : ''}</option>
                    ))}
                  </select>
                </div>

                {/* Cotización Ref, Fecha Cotización y Fecha Despacho */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>COTIZACIÓN REF.</label>
                    <input
                      type="text"
                      className="input-tc"
                      placeholder="Ej: COT-2026-99"
                      style={{ width: '100%', padding: '7px 8px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                      value={odcForm.cotizacion_ref}
                      onChange={(e) => setOdcForm(prev => ({ ...prev, cotizacion_ref: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>FECHA COTIZ.</label>
                    <input
                      type="date"
                      className="input-tc"
                      style={{ width: '100%', padding: '7px 6px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                      value={odcForm.fecha_cotizacion}
                      onChange={(e) => setOdcForm(prev => ({ ...prev, fecha_cotizacion: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>FECHA DESPACHO</label>
                    <input
                      type="date"
                      className="input-tc"
                      style={{ width: '100%', padding: '7px 6px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                      value={odcForm.fecha_despacho}
                      onChange={(e) => setOdcForm(prev => ({ ...prev, fecha_despacho: e.target.value }))}
                    />
                  </div>
                </div>

                {/* Paso por Almacén / Entrega Directa (Compacto) */}
                <div style={{ marginTop: 'auto' }}>
                  <label style={{ fontSize: '0.70rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>RECEPCIÓN FÍSICA</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => setOdcForm(prev => ({ ...prev, pasa_por_almacen: true }))}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        border: odcForm.pasa_por_almacen !== false ? '2px solid #16a34a' : '1.5px solid #cbd5e1',
                        backgroundColor: odcForm.pasa_por_almacen !== false ? '#f0fdf4' : '#ffffff',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input
                        type="radio"
                        name="compras_pasa_almacen_radio"
                        checked={odcForm.pasa_por_almacen !== false}
                        onChange={() => setOdcForm(prev => ({ ...prev, pasa_por_almacen: true }))}
                        style={{ cursor: 'pointer', accentColor: '#16a34a' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.75rem', fontWeight: '800', color: odcForm.pasa_por_almacen !== false ? '#166534' : '#334155' }}>
                          📦 Pasa por Almacén
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOdcForm(prev => ({ ...prev, pasa_por_almacen: false }))}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        border: odcForm.pasa_por_almacen === false ? '2px solid #d97706' : '1.5px solid #cbd5e1',
                        backgroundColor: odcForm.pasa_por_almacen === false ? '#fffbeb' : '#ffffff',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input
                        type="radio"
                        name="compras_pasa_almacen_radio"
                        checked={odcForm.pasa_por_almacen === false}
                        onChange={() => setOdcForm(prev => ({ ...prev, pasa_por_almacen: false }))}
                        style={{ cursor: 'pointer', accentColor: '#d97706' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.75rem', fontWeight: '800', color: odcForm.pasa_por_almacen === false ? '#92400e' : '#334155' }}>
                          🚚 Entrega Directa
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

              </div>

            </div>

            {/* Ítems incluidos */}
            <div style={{ marginBottom: '18px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: '900', color: '#0f172a', display: 'block', marginBottom: '8px' }}>📦 PRODUCTOS A INCLUIR EN LA ODC</label>
              <table className="tc-table" style={{ fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#0f172a', color: 'white' }}>
                    <th style={{ textAlign: 'center', width: '55px' }}>INCLUIR</th>
                    <th>DESCRIPCIÓN</th>
                    <th style={{ textAlign: 'center', width: '110px' }}>CANT.</th>
                    <th style={{ textAlign: 'right', width: '110px' }}>P.U. ($)</th>
                    <th style={{ textAlign: 'right', width: '120px' }}>SUBTOTAL ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {odcForm.items.map((it, idx) => {
                    const isInc = it.incluido !== false;
                    const maxPermitida = parseFloat(it.cant_max || it.cant_pendiente || it.cant_pedida || 0);
                    const cantNum = parseFloat(it.cant_odc) || 0;
                    const superaMax = maxPermitida > 0 && cantNum > maxPermitida;
                    const subFila = isInc ? (cantNum * (parseFloat(it.pu_odc) || 0)) : 0;
                    return (
                      <tr key={it.id || idx} style={{ opacity: isInc ? 1 : 0.45, backgroundColor: isInc ? (superaMax ? '#fef2f2' : 'transparent') : '#f8fafc' }}>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={isInc}
                            style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setOdcForm(prev => ({
                                ...prev,
                                items: prev.items.map(item => item.id === it.id ? { 
                                  ...item, 
                                  incluido: checked,
                                  total_odc: checked ? ((parseFloat(item.cant_odc) || 0) * (parseFloat(item.pu_odc) || 0)) : 0
                                } : item)
                              }));
                            }}
                          />
                        </td>
                        <td style={{ fontWeight: '700' }}>
                          <div>{it.descripcion}</div>
                          {maxPermitida > 0 && (
                            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
                              Solicitado: <strong style={{ color: '#0f172a' }}>{maxPermitida} {it.uni || 'UND'}</strong>
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                            <input
                              type="number"
                              step="any"
                              min="0.01"
                              max={maxPermitida > 0 ? maxPermitida : undefined}
                              className="input-tc"
                              style={{ 
                                width: '100%', 
                                textAlign: 'center', 
                                fontWeight: '800', 
                                padding: '6px 4px',
                                border: superaMax ? '2px solid #ef4444' : '1.5px solid #cbd5e1',
                                backgroundColor: superaMax ? '#fee2e2' : '#ffffff',
                                color: superaMax ? '#b91c1c' : '#0f172a'
                              }}
                              disabled={!isInc}
                              value={it.cant_odc !== undefined ? it.cant_odc : ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                const valNum = parseFloat(val);
                                if (val !== '' && !isNaN(valNum) && maxPermitida > 0 && valNum > maxPermitida) {
                                  toast.error(`La cantidad para "${it.descripcion}" no puede ser mayor a la solicitada (${maxPermitida} ${it.uni || 'UND'}).`, { id: `max-cant-${it.id}` });
                                }
                                setOdcForm(prev => ({
                                  ...prev,
                                  items: prev.items.map(item => item.id === it.id ? { 
                                    ...item, 
                                    cant_odc: val, 
                                    total_odc: (parseFloat(val) || 0) * (parseFloat(item.pu_odc) || 0) 
                                  } : item)
                                }));
                              }}
                              onBlur={() => {
                                const valNum = parseFloat(it.cant_odc);
                                if (maxPermitida > 0 && valNum > maxPermitida) {
                                  toast.error(`Cantidad ajustada automáticamente al máximo solicitado: ${maxPermitida} ${it.uni || 'UND'}.`);
                                  setOdcForm(prev => ({
                                    ...prev,
                                    items: prev.items.map(item => item.id === it.id ? { 
                                      ...item, 
                                      cant_odc: maxPermitida, 
                                      total_odc: maxPermitida * (parseFloat(item.pu_odc) || 0) 
                                    } : item)
                                  }));
                                }
                              }}
                            />
                            {maxPermitida > 0 && (
                              <span style={{ fontSize: '0.67rem', color: superaMax ? '#dc2626' : '#64748b', fontWeight: '800' }}>
                                Máx: {maxPermitida}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            className="input-tc"
                            style={{ width: '100%', textAlign: 'right', fontWeight: '700', padding: '6px 4px' }}
                            disabled={!isInc}
                            value={it.pu_odc}
                            onChange={(e) => {
                              const val = e.target.value;
                              setOdcForm(prev => ({
                                ...prev,
                                items: prev.items.map(item => item.id === it.id ? { ...item, pu_odc: val, total_odc: (parseFloat(item.cant_odc) || 0) * (parseFloat(val) || 0) } : item)
                              }));
                            }}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '900', color: isInc ? '#0ea5e9' : '#94a3b8' }}>
                          $ {subFila.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Resumen de Montos */}
            {(() => {
              const sub = odcForm.items.reduce((acc, it) => {
                if (it.incluido === false) return acc;
                return acc + ((parseFloat(it.cant_odc) || 0) * (parseFloat(it.pu_odc) || 0));
              }, 0);
              const iva = odcForm.aplica_iva ? sub * 0.16 : 0;
              const tot = sub + iva;
              const monedaEtiqueta = ['BS', 'VES', 'Bs/$', 'BS/$', '$ / BS'].includes(odcForm.moneda) ? 'Bs/$' : (['USD', '$/$'].includes(odcForm.moneda) ? '$/$' : odcForm.moneda);
              return (
                <div style={{ backgroundColor: '#f8fafc', padding: '14px 18px', borderRadius: '12px', marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid #e2e8f0', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    <strong>Subtotal:</strong> $ {sub.toLocaleString('de-DE', { minimumFractionDigits: 2 })} | <strong>IVA (16%):</strong> $ {iva.toLocaleString('de-DE', { minimumFractionDigits: 2 })} | <strong style={{ color: '#0284c7' }}>Modalidad:</strong> {monedaEtiqueta}
                  </div>
                  <div style={{ fontSize: '1.15rem', fontWeight: '900', color: '#0ea5e9' }}>
                    TOTAL ODC: $ {tot.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              );
            })()}

            {/* Leyes, Términos y Condiciones & Observaciones en Grid Horizontal */}
            <div style={{
              backgroundColor: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              padding: '14px 16px',
              borderRadius: '14px',
              marginBottom: '18px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
              gap: '14px'
            }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#1e293b', marginBottom: '5px' }}>
                  ⚖️ LEYES, TÉRMINOS & CONDICIONES COMERCIALES
                </label>
                <textarea
                  rows={2}
                  className="input-tc"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', resize: 'vertical' }}
                  value={odcForm.terminos_condiciones !== undefined ? odcForm.terminos_condiciones : 'Precios incluyen entrega en el sitio de destino especificado. Mercancía sujeta a inspección de calidad y conteo físico.'}
                  onChange={(e) => setOdcForm(prev => ({ ...prev, terminos_condiciones: e.target.value }))}
                  placeholder="Precios incluyen entrega en el sitio de destino especificado..."
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: '800', color: '#1e293b', marginBottom: '5px' }}>
                  📝 OBSERVACIONES DE LA ÓRDEN DE COMPRA
                </label>
                <textarea
                  rows={2}
                  className="input-tc"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.78rem', resize: 'vertical' }}
                  value={odcForm.observaciones || ''}
                  onChange={(e) => setOdcForm(prev => ({ ...prev, observaciones: e.target.value }))}
                  placeholder="Instrucciones especiales, notas de entrega, aclaratorias para el proveedor..."
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                className="btn-tc btn-tc-secondary"
                onClick={() => setShowOdcModal(false)}
                disabled={guardandoOdc}
              >
                CANCELAR
              </button>
              <button
                className="btn-tc btn-tc-success"
                onClick={guardarOrdenCompra}
                disabled={guardandoOdc}
                style={{ padding: '10px 24px', fontWeight: '900', backgroundColor: '#0ea5e9' }}
              >
                {guardandoOdc ? <Loader2 className="animate-spin" size={16} /> : '✓ EMITIR ÓRDEN DE COMPRA'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showNuevoDestinoModal && (
        <div className="modal-overlay" style={{ zIndex: 4000 }}>
          <div className="modal-card animate-modal" style={{ maxWidth: '500px', padding: '25px' }}>
            <h3 style={{ margin: '0 0 15px 0', color: '#0f172a' }}>Agregar Nuevo Destino de Despacho</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>NOMBRE DEL LUGAR / SEDE *</label>
                <input
                  type="text"
                  className="input-tc"
                  placeholder="Ej: Planta Sur, Galpón Principal..."
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  value={nuevoDestinoForm.nombre}
                  onChange={(e) => setNuevoDestinoForm(prev => ({ ...prev, nombre: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>DIRECCIÓN COMPLETA *</label>
                <textarea
                  className="input-tc"
                  placeholder="Ej: Av 61 entre calle 147..."
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1', minHeight: '60px' }}
                  value={nuevoDestinoForm.direccion}
                  onChange={(e) => setNuevoDestinoForm(prev => ({ ...prev, direccion: e.target.value }))}
                />
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>CONTACTO</label>
                  <input
                    type="text"
                    className="input-tc"
                    placeholder="Nombre del receptor"
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                    value={nuevoDestinoForm.contacto_nombre}
                    onChange={(e) => setNuevoDestinoForm(prev => ({ ...prev, contacto_nombre: e.target.value }))}
                  />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '4px' }}>TELÉFONO</label>
                  <input
                    type="text"
                    className="input-tc"
                    placeholder="0414-XXXXXXX"
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                    value={nuevoDestinoForm.contacto_telefono}
                    onChange={(e) => setNuevoDestinoForm(prev => ({ ...prev, contacto_telefono: e.target.value }))}
                  />
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn-tc btn-tc-secondary" onClick={() => setShowNuevoDestinoModal(false)}>CANCELAR</button>
              <button className="btn-tc btn-tc-success" onClick={guardarNuevoDestino} style={{ backgroundColor: '#0ea5e9' }}>GUARDAR DESTINO</button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL PREVIEW DE SOPORTE / FACTURA --- */}
      {soportePreview && (() => {
        const urlSegura = (() => {
          let u = soportePreview.url;
          if (typeof u === 'string') {
            const tr = u.trim();
            if (tr.startsWith('{') && tr.endsWith('}')) {
              try { return JSON.parse(tr).url || tr; } catch { return tr; }
            }
            return tr;
          }
          if (typeof u === 'object' && u) {
            return u.url || u.link || '';
          }
          return '';
        })();
        const isDataUrl = typeof urlSegura === 'string' && urlSegura.startsWith('data:');
        const isImg = soportePreview.isImg || (typeof urlSegura === 'string' && (urlSegura.startsWith('data:image/') || /\.(jpg|jpeg|png|webp|avif|gif|bmp|svg)($|\?)/i.test(urlSegura.split('?')[0].toLowerCase())));
        const isPdf = soportePreview.isPdf || (typeof urlSegura === 'string' && (urlSegura.startsWith('data:application/pdf') || /\.pdf($|\?)/i.test(urlSegura.split('?')[0].toLowerCase())));

        return (
          <div 
            style={{
              position: 'fixed',
              top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 99999,
              padding: '20px'
            }}
            onClick={() => setSoportePreview(null)}
          >
            <div 
              style={{
                backgroundColor: 'white',
                borderRadius: '16px',
                maxWidth: '900px',
                width: '100%',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                overflow: 'hidden'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Cabecera del Modal */}
              <div style={{
                padding: '16px 20px',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#ffffff'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '36px', height: '36px', borderRadius: '8px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    backgroundColor: isImg ? '#ecfdf5' : isPdf ? '#fef2f2' : '#eff6ff',
                    color: isImg ? '#10b981' : isPdf ? '#ef4444' : '#2563eb'
                  }}>
                    {isImg ? <Eye size={18} /> : <FileText size={18} />}
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', color: '#0f172a' }}>
                      {soportePreview.etiqueta || 'Vista Previa del Soporte'}
                    </h3>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {isImg ? 'Imagen / Comprobante' : isPdf ? 'Documento PDF Oficial' : 'Archivo de soporte adjunto'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {isDataUrl ? (
                    <button
                      onClick={() => {
                        const a = document.createElement('a');
                        a.href = urlSegura;
                        const ext = urlSegura.includes('image/png') ? 'png' : urlSegura.includes('image/jpeg') ? 'jpg' : 'bin';
                        a.download = `${(soportePreview.etiqueta || 'soporte').replace(/[^a-zA-Z0-9_-]/g, '_')}.${ext}`;
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                      }}
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '7px 14px', borderRadius: '8px',
                        backgroundColor: '#0284c7', color: 'white',
                        border: 'none', cursor: 'pointer', fontSize: '0.8rem', fontWeight: '700'
                      }}
                    >
                      <Download size={14} /> Descargar
                    </button>
                  ) : urlSegura ? (
                    <a
                      href={urlSegura}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex', alignItems: 'center', gap: '6px',
                        padding: '7px 14px', borderRadius: '8px',
                        backgroundColor: '#0284c7', color: 'white',
                        textDecoration: 'none', fontSize: '0.8rem', fontWeight: '700'
                      }}
                    >
                      <ExternalLink size={14} /> Abrir archivo
                    </a>
                  ) : null}

                  <button
                    onClick={() => setSoportePreview(null)}
                    style={{
                      width: '32px', height: '32px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#f1f5f9',
                      color: '#64748b',
                      cursor: 'pointer',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                    title="Cerrar vista previa"
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* Contenido / Visor */}
              <div style={{
                padding: '16px',
                overflow: 'auto',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#0f172a',
                minHeight: '350px',
                maxHeight: 'calc(90vh - 120px)'
              }}>
                {isImg && urlSegura ? (
                  <img 
                    src={urlSegura} 
                    alt={soportePreview.etiqueta || 'Soporte'} 
                    style={{ maxWidth: '100%', maxHeight: '75vh', objectFit: 'contain', borderRadius: '6px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)' }} 
                  />
                ) : isPdf && urlSegura ? (
                  <iframe 
                    src={urlSegura} 
                    title="Soporte PDF" 
                    style={{ width: '100%', height: '75vh', border: 'none', borderRadius: '6px', backgroundColor: 'white' }} 
                  />
                ) : (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'white' }}>
                    <FileText size={56} style={{ color: '#94a3b8', marginBottom: '12px' }} />
                    <p style={{ margin: '0 0 10px 0', fontSize: '1rem', fontWeight: '700' }}>{soportePreview.etiqueta || 'Documento Adjunto'}</p>
                    <p style={{ margin: '0 0 20px 0', fontSize: '0.8rem', color: '#94a3b8' }}>
                      {urlSegura ? 'Este formato de archivo no se puede previsualizar directamente en el navegador.' : 'No se encontró un enlace válido para visualizar este documento.'}
                    </p>
                    {isDataUrl ? (
                      <button
                        onClick={() => {
                          const a = document.createElement('a');
                          a.href = urlSegura;
                          a.download = `${(soportePreview.etiqueta || 'documento').replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                        }}
                        className="btn-tc btn-tc-primary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      >
                        <Download size={16} /> Descargar archivo
                      </button>
                    ) : urlSegura ? (
                      <a
                        href={urlSegura}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-tc btn-tc-primary"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                      >
                        <Download size={16} /> Descargar archivo
                      </a>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </motion.div>
  );
};

export default Compras;
