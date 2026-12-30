import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from './supabaseClient';
import toast from 'react-hot-toast';
import { getSemanaInfo, safeSupabaseUpdate } from './utils/helpers';
import { compressImage } from './utils/compressImage';
import { subirArchivoAVps } from './services/uploadService';
import { obtenerTodosProveedores, sonProveedoresCoincidentes } from './services/proveedoresService';
import {
  Search,
  Eye,
  CreditCard,
  X,
  Upload,
  Calendar,
  Building2,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  FileText,
  User,
  Hash,
  ArrowRight,
  Landmark,
  Plus,
  Trash2,
  Save,
  Edit3,
  RefreshCw,
  Copy,
  FileSpreadsheet,
  Download,
  Calculator
} from 'lucide-react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import './LiquidacionFacturas.css';
import CalculoRetencionesFiscales from './components/CalculoRetencionesFiscales';

// Helper to parse safe JSON array for items
const parsearItems = (itemsField) => {
  if (!itemsField) return [];
  if (Array.isArray(itemsField)) return itemsField;
  try {
    let parsed = typeof itemsField === 'string' ? JSON.parse(itemsField) : itemsField;
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

// Helper to parse safe JSON array for facturas/abonos
const parsearFacturaUrls = (facturaUrlField) => {
  if (!facturaUrlField) return [];
  
  let list = [];
  if (Array.isArray(facturaUrlField)) {
    list = facturaUrlField;
  } else {
    try {
      let parsed = typeof facturaUrlField === 'string' ? JSON.parse(facturaUrlField) : facturaUrlField;
      if (typeof parsed === 'string') parsed = JSON.parse(parsed);
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
  }

  return list.map(val => {
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        return val;
      }
    }
    return val;
  }).filter(Boolean);
};

// Helper para formatear fecha y hora exacta con trazabilidad completa
const formatearFechaHora = (fechaIso) => {
  if (!fechaIso) return { fecha: 'N/A', hora: '--:--', textoCompleto: 'N/A' };
  try {
    const d = new Date(fechaIso);
    if (isNaN(d.getTime())) return { fecha: String(fechaIso), hora: '--:--', textoCompleto: String(fechaIso) };
    const fecha = d.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const hora = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });
    return { fecha, hora, textoCompleto: `${fecha} ${hora}` };
  } catch {
    return { fecha: String(fechaIso), hora: '--:--', textoCompleto: String(fechaIso) };
  }
};

// Helper to retrieve and merge all abonos for an ODC from DB, localStorage and Requisiciones facturas_url
const obtenerAbonosOdc = (odc, requisicionesList = [], abonosGlobalesList = []) => {
  if (!odc) return [];
  const fromDb = parsearItems(odc.detalles_pago || odc.datos_pago || []);
  let fromLocal = [];
  try {
    const raw = localStorage.getItem(`odc_abonos_${odc.id}`) || 
                (odc.numero_odc ? localStorage.getItem(`odc_abonos_${odc.numero_odc}`) : null);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) fromLocal = parsed;
    }
  } catch (e) {
    console.warn('Error leyendo abonos locales de ODC:', e);
  }

  // Buscar abonos asociados en el pool global o requisiciones
  const fromPool = [];
  const odcNum = (odc.numero_odc || odc.numero_orden || '').trim().toUpperCase();
  const odcIdStr = String(odc.id || '');
  const reqIdStr = String(odc.requisicion_id || '');

  // 1. Revisar abonosGlobalesList si se pasó
  if (Array.isArray(abonosGlobalesList) && abonosGlobalesList.length > 0) {
    abonosGlobalesList.forEach(ab => {
      if (!ab) return;
      const abOdcId = String(ab.odc_id || '');
      const abOdcNum = String(ab.numero_odc || ab.factura_num || '').trim().toUpperCase();
      if ((abOdcId && abOdcId === odcIdStr) || (odcNum && abOdcNum === odcNum) || (reqIdStr && String(ab.req_id || '') === reqIdStr && ab.tipo === 'abono')) {
        fromPool.push(ab);
      }
    });
  }

  // 2. Revisar requisiciones vinculadas directamente
  if (Array.isArray(requisicionesList) && requisicionesList.length > 0) {
    const linkedReq = requisicionesList.find(r => 
      String(r.id) === reqIdStr || 
      (r.correlativo_req && odc.requisicion_correlativo && String(r.correlativo_req).trim().toUpperCase() === String(odc.requisicion_correlativo).trim().toUpperCase())
    );
    if (linkedReq && linkedReq.facturas_url) {
      const docs = parsearFacturaUrls(linkedReq.facturas_url);
      docs.forEach(doc => {
        if (!doc) return;
        const urlStr = doc.url || (doc.urls && doc.urls[0]?.url) || '';
        const esAbono = doc.tipo === 'abono' || urlStr.toLowerCase().includes('abono_') || (doc.etiqueta && doc.etiqueta.toLowerCase().includes('abono'));
        if (esAbono) {
          const abOdcId = String(doc.odc_id || '');
          const abNum = String(doc.factura_num || doc.numero_odc || '').trim().toUpperCase();
          if (!abOdcId || abOdcId === odcIdStr || !odcNum || abNum === odcNum || urlStr.includes(odcNum)) {
            fromPool.push({
              ...doc,
              abono_id: doc.abono_id || `req_${linkedReq.id}_${doc.referencia || ''}_${doc.monto || ''}`
            });
          }
        }
      });
    }
  }

  // Combinar y deduplicar por abono_id o firma única (referencia + monto + fecha)
  const map = new Map();
  [...fromLocal, ...fromDb, ...fromPool].forEach(ab => {
    if (!ab) return;
    const key = ab.abono_id || `${ab.referencia || ''}_${ab.monto || 0}_${ab.fecha || ''}`;
    map.set(key, ab);
  });

  let list = Array.from(map.values()).map(ab => ({
    ...ab,
    proveedor_nombre: ab.proveedor_nombre || odc.proveedor_nombre || '',
    tipo_pago: ab.tipo_pago || odc.tipo_pago || 'CONTADO',
    estatus: ab.estatus || odc.estatus_pago || odc.status_pago || 'PAGADO',
    usuario_nombre: ab.usuario_nombre || odc.comprador_nombre || odc.elaborado_por_nombre || 'Finanzas'
  }));

  const statusOdc = (odc.estatus_pago || odc.status_pago || '').toUpperCase();
  if (list.length === 0 && statusOdc === 'PAGADO' && (odc.orden_pago_ref || odc.banco_destino || odc.banco)) {
    list = [{
      abono_id: `legacy_${odc.id}`,
      monto: Number(odc.total_general ?? odc.total ?? 0),
      referencia: odc.orden_pago_ref || 'REGISTRO PREVIO',
      banco_nombre: odc.banco_destino || odc.banco || 'Banco Empresa',
      moneda: odc.moneda || '$ / $',
      fecha: odc.fecha_pago || odc.fecha_emision || odc.updated_at || odc.created_at,
      proveedor_nombre: odc.proveedor_nombre || '',
      tipo_pago: odc.tipo_pago || 'CONTADO',
      estatus: 'PAGADO',
      usuario_nombre: odc.comprador_nombre || odc.elaborado_por_nombre || 'Finanzas'
    }];
  }
  return list;
};

const LiquidacionFacturas = ({ currentUser }) => {
  const [requisiciones, setRequisiciones] = useState([]);
  const [ordenesCompra, setOrdenesCompra] = useState([]);
  const [bancos, setBancos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [subiendoAbono, setSubiendoAbono] = useState(false);
  const [filtroBusqueda, setFiltroBusqueda] = useState('');
  const [filtroEstatus, setFiltroEstatus] = useState('Todos');
  const [proveedores, setProveedores] = useState([]);
  const [filtroTipoProveedor, setFiltroTipoProveedor] = useState('Todos');
  const [filtroProveedor, setFiltroProveedor] = useState('Todos');
  const [subtabCxp, setSubtabCxp] = useState('todas'); // 'todas', 'retenciones', 'facturas', 'odc_credito', 'odc_contado', 'historico'
  const [odcParaRetencion, setOdcParaRetencion] = useState(null);
  const [facturaParaRetencion, setFacturaParaRetencion] = useState(null);
  const [filtroSemaforo, setFiltroSemaforo] = useState('Todos'); // 'Todos', 'En Plazo', 'Por Vencer', 'Vencidos'
  const [filtroPrioridadOdc, setFiltroPrioridadOdc] = useState('todas'); // 'todas', '1', '2'
  const [exportandoReporte, setExportandoReporte] = useState(false);

  // Modal detailed view
  const [invoiceSeleccionada, setInvoiceSeleccionada] = useState(null);

  // Modal ODC preview view
  const [showOdcPreviewModal, setShowOdcPreviewModal] = useState(false);
  const [odcPreviewSeleccionada, setOdcPreviewSeleccionada] = useState(null);
  const [odcItemsPreview, setOdcItemsPreview] = useState([]);
  const [loadingOdcItemsPreview, setLoadingOdcItemsPreview] = useState(false);
  const [provDetallePreview, setProvDetallePreview] = useState(null);

  const abrirDetalleOdcPreview = async (odc) => {
    const cleanReq = String(odc.requisicion_id || odc.numero_req || odc.correlativo_req || odc.requisicion_correlativo || '').replace(/^REQ-?/i, '').trim();
    const reqObj = odc.requisicion_obj || 
                   reqMapById[cleanReq] || 
                   reqMapById[String(odc.requisicion_id)] || 
                   (odc.requisicion_id ? reqMapById[Number(odc.requisicion_id)] : null) ||
                   (odc.requisicion_correlativo ? reqMapById[String(odc.requisicion_correlativo).trim().toUpperCase()] : null) ||
                   (odc.numero_req ? reqMapById[String(odc.numero_req).trim().toUpperCase()] : null) ||
                   (odc.correlativo_req ? reqMapById[String(odc.correlativo_req).trim().toUpperCase()] : null);

    const solicitante = (reqObj?.solicitante && reqObj.solicitante !== 'Total Clean C.A.')
      ? reqObj.solicitante
      : ((odc.solicitante && odc.solicitante !== 'Total Clean C.A.') ? odc.solicitante : (reqObj?.solicitante || odc.solicitante || 'Total Clean C.A.'));

    const centroCosto = (reqObj?.centro_costo && reqObj.centro_costo !== 'General / Operaciones')
      ? reqObj.centro_costo
      : (odc.centro_costo || reqObj?.centro_costo || 'General / Operaciones');

    const correlativoReq = reqObj?.correlativo_req || 
                           (odc.requisicion_correlativo && !String(odc.requisicion_correlativo).startsWith('REQ-') ? odc.requisicion_correlativo : null) ||
                           (odc.correlativo_req && !String(odc.correlativo_req).startsWith('REQ-') ? odc.correlativo_req : null) ||
                           reqObj?.correlativo_req ||
                           odc.requisicion_correlativo ||
                           odc.correlativo_req ||
                           odc.numero_req ||
                           (cleanReq && !cleanReq.match(/^\d+$/) && !cleanReq.startsWith('REQ-') ? cleanReq : null) ||
                           (cleanReq ? `REQ-${cleanReq}` : 'N/A');

    const comprador = odc.elaborado_por_nombre || odc.comprador_nombre || odc.usuario_nombre || odc.creado_por_nombre || 'Equipo de Compras';

    const odcConTodo = {
      ...odc,
      requisicion_correlativo: correlativoReq,
      solicitante,
      centro_costo: centroCosto,
      comprador_nombre: comprador,
      requisicion_obj: reqObj
    };

    setOdcPreviewSeleccionada(odcConTodo);
    setShowOdcPreviewModal(true);
    setLoadingOdcItemsPreview(true);
    setProvDetallePreview(null);
    try {
      const { data, error } = await supabase
        .from('ordenes_compra_items')
        .select('*')
        .eq('orden_compra_id', odc.id)
        .order('item_numero', { ascending: true });

      if (!error && data) {
        setOdcItemsPreview(data);
      } else {
        setOdcItemsPreview([]);
      }

      // Si requisicion_obj falta o le faltan datos, buscar directamente en BD de manera segura
      if (!reqObj || !reqObj.correlativo_req || reqObj.solicitante === 'Total Clean C.A.') {
        const rawSearch = odc.requisicion_id || odc.numero_req || odc.correlativo_req || odc.requisicion_correlativo;
        const numOnly = String(rawSearch || '').replace(/^REQ-?/i, '').trim();

        let q = supabase.from('requisiciones').select('id, correlativo_req, solicitante, gerencia, centro_costo, prioridad, estado_aprobacion');
        if (!isNaN(Number(numOnly)) && Number(numOnly) > 0) {
          q = q.or(`id.eq.${Number(numOnly)},correlativo_req.eq.${rawSearch}`);
        } else if (rawSearch) {
          q = q.eq('correlativo_req', rawSearch);
        }
        const { data: foundReq } = await q.maybeSingle();
        if (foundReq) {
          setOdcPreviewSeleccionada(prev => ({
            ...prev,
            requisicion_correlativo: foundReq.correlativo_req || prev.requisicion_correlativo,
            solicitante: (foundReq.solicitante && foundReq.solicitante !== 'Total Clean C.A.') ? foundReq.solicitante : (prev.solicitante || foundReq.solicitante),
            centro_costo: foundReq.centro_costo || prev.centro_costo,
            gerencia: foundReq.gerencia || prev.gerencia,
            requisicion_obj: foundReq
          }));
        }
      }

      // Fetch provider contact & payment details
      let provFound = null;
      if (odc.proveedor_id) {
        const { data: pData } = await supabase
          .from('proveedores')
          .select('*')
          .eq('id', odc.proveedor_id)
          .maybeSingle();
        provFound = pData;
      }
      if (!provFound && odc.proveedor_nombre) {
        const { data: pList } = await supabase
          .from('proveedores')
          .select('*')
          .ilike('razon_social', `%${odc.proveedor_nombre.trim()}%`)
          .limit(1);
        if (pList && pList.length > 0) {
          provFound = pList[0];
        }
      }
      setProvDetallePreview(provFound);
    } catch (err) {
      console.error("Error al cargar renglones/proveedor de la ODC:", err);
      setOdcItemsPreview([]);
      setProvDetallePreview(null);
    } finally {
      setLoadingOdcItemsPreview(false);
    }
  };

  // Modal abono registration
  const [showAbonoModal, setShowAbonoModal] = useState(false);
  const [abonoForm, setAbonoForm] = useState({
    factura_num: '',
    proveedor_nombre: '',
    monto: '',
    referencia: '',
    banco_id: '',
    moneda: '$ / $',
    files: []
  });

  // --- SUBMÓDULO GESTIÓN DE BANCOS (CUENTAS DE ORIGEN DE LA EMPRESA) ---
  const [showModalBancos, setShowModalBancos] = useState(false);
  const [bancoEditandoId, setBancoEditandoId] = useState(null);
  const [guardandoBanco, setGuardandoBanco] = useState(false);
  const [bancoForm, setBancoForm] = useState({
    nombre: '',
    cbu: '',
    tipo: 'Corriente',
    moneda: 'USD',
    activo: true
  });

  const abrirCrearBanco = () => {
    setBancoEditandoId(null);
    setBancoForm({
      nombre: '',
      cbu: '',
      tipo: 'Corriente',
      moneda: 'USD',
      activo: true
    });
  };

  const abrirEditarBanco = (banco) => {
    setBancoEditandoId(banco.id);
    setBancoForm({
      nombre: banco.nombre || '',
      cbu: banco.cbu || '',
      tipo: banco.tipo || 'Corriente',
      moneda: banco.moneda || 'USD',
      activo: banco.activo !== false
    });
  };

  const handleGuardarBanco = async (e) => {
    e?.preventDefault();
    if (!bancoForm.nombre.trim()) {
      return toast.error('El nombre del banco es obligatorio.');
    }

    setGuardandoBanco(true);
    try {
      if (bancoEditandoId) {
        const { error } = await supabase
          .from('bancos')
          .update({
            nombre: bancoForm.nombre.trim(),
            cbu: bancoForm.cbu.trim() || null,
            tipo: bancoForm.tipo,
            moneda: bancoForm.moneda,
            activo: bancoForm.activo
          })
          .eq('id', bancoEditandoId);

        if (error) throw error;
        toast.success('Banco actualizado correctamente.');
      } else {
        const { error } = await supabase
          .from('bancos')
          .insert([{
            nombre: bancoForm.nombre.trim(),
            cbu: bancoForm.cbu.trim() || null,
            tipo: bancoForm.tipo,
            moneda: bancoForm.moneda,
            activo: bancoForm.activo
          }]);

        if (error) throw error;
        toast.success('Banco creado exitosamente.');
      }

      const { data: bData } = await supabase.from('bancos').select('*').order('nombre');
      if (bData) setBancos(bData);

      abrirCrearBanco();
    } catch (err) {
      console.error('Error al guardar banco:', err);
      toast.error('Error al guardar banco: ' + err.message);
    } finally {
      setGuardandoBanco(false);
    }
  };

  const toggleActivoBanco = async (banco) => {
    try {
      const nuevoEstado = !banco.activo;
      const { error } = await supabase
        .from('bancos')
        .update({ activo: nuevoEstado })
        .eq('id', banco.id);

      if (error) throw error;

      toast.success(`Banco "${banco.nombre}" ${nuevoEstado ? 'activado' : 'desactivado'}.`);
      setBancos(prev => prev.map(b => b.id === banco.id ? { ...b, activo: nuevoEstado } : b));
    } catch (err) {
      toast.error('Error al cambiar estatus: ' + err.message);
    }
  };

  const eliminarBancoModal = async (bancoId, bancoNombre) => {
    if (!window.confirm(`¿Está seguro de eliminar el banco "${bancoNombre}"?`)) return;

    try {
      const { error } = await supabase
        .from('bancos')
        .delete()
        .eq('id', bancoId);

      if (error) throw error;

      toast.success(`Banco "${bancoNombre}" eliminado.`);
      setBancos(prev => prev.filter(b => b.id !== bancoId));
    } catch (err) {
      toast.error('Error al eliminar banco: ' + err.message);
    }
  };

  // --- SUBMÓDULO ASIGNACIÓN DE FONDOS A COMPRAS (CUENTAS POR PAGAR) ---
  const [showModalAsignarFondo, setShowModalAsignarFondo] = useState(false);
  const [montoFondoInput, setMontoFondoInput] = useState('');
  const [semanaFondoInput] = useState('');
  const [fechaFondoInput, setFechaFondoInput] = useState(new Date().toISOString().split('T')[0]);
  const [observacionesFondoInput, setObservacionesFondoInput] = useState('');
  const [historialFondosCxp, setHistorialFondosCxp] = useState([]);
  const [guardandoFondoCxp, setGuardandoFondoCxp] = useState(false);

  const esAdmin = useMemo(() => {
    if (!currentUser) return false;
    const emailLower = (currentUser.correo || '').toLowerCase().trim();
    const rolUpper = (currentUser.rol || '').toUpperCase().trim();
    return (
      emailLower === 'jcontreras.totalclean@gmail.com' ||
      emailLower === 'cvega.totalclean@gmail.com' ||
      emailLower === 'cvega@totalclean.com' ||
      rolUpper === 'ADMIN' ||
      rolUpper === 'ADMINISTRADOR' ||
      rolUpper === 'DESARROLLADOR' ||
      rolUpper === 'GERENTE GENERAL' ||
      rolUpper === 'CONTABIL' ||
      rolUpper === 'ADMINISTRA' ||
      currentUser.esAdminReal === true ||
      currentUser.esSuperAdmin === true
    );
  }, [currentUser]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // 1. Fetch requisiciones recientes (contingencia Disk IO: paginación estricta y exclusión de registro de sistema)
      const { data: reqData, error: reqError } = await supabase
        .from('requisiciones')
        .select('*')
        .neq('correlativo_req', 'SYS-PROVEEDORES-CENTRAL')
        .order('created_at', { ascending: false })
        .limit(500);
      if (reqError) throw reqError;
      setRequisiciones(reqData || []);

      // 2. Fetch bancos to populate selector & management
      const { data: bancoData, error: bancoError } = await supabase
        .from('bancos')
        .select('*')
        .order('nombre');
      if (!bancoError) {
        setBancos(bancoData || []);
      }

      // 3. Fetch proveedores to map types/categories
      const provData = await obtenerTodosProveedores();
      if (provData) {
        setProveedores(provData);
      }

      // 4. Fetch Órdenes de Compra (ODC) con paginación estricta
      const { data: odcData, error: odcError } = await supabase
        .from('ordenes_compra')
        .select('*')
        .order('fecha_emision', { ascending: false })
        .limit(500);
      if (odcError) throw odcError;

      const enrichedOdc = (odcData || []).map(o => {
        const abonos = obtenerAbonosOdc(o, reqData || []);
        return {
          ...o,
          detalles_pago: abonos,
          datos_pago: abonos
        };
      });
      setOrdenesCompra(enrichedOdc);
    } catch (err) {
      console.error('Error al cargar datos:', err.message);
      toast.error('Error al cargar información: ' + err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchHistorialFondosCxp = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('presupuesto_compras')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        setHistorialFondosCxp(data);
      }
    } catch (err) {
      console.warn("Tabla presupuesto_compras no disponible aún en CxP:", err.message);
    }
  }, []);

  const ejecutarAsignacionFondoCxp = async (e) => {
    e?.preventDefault();
    const monto = parseFloat(montoFondoInput);
    if (isNaN(monto) || monto <= 0) {
      return toast.error("Ingrese un monto válido mayor a $0.");
    }

    setGuardandoFondoCxp(true);
    try {
      const fechaRef = fechaFondoInput || new Date().toISOString();
      const semanaCalculada = getSemanaInfo(fechaRef)?.label || semanaFondoInput || 'SEM ACTUAL';

      const payload = {
        monto_asignado: monto,
        monto_usado: 0,
        semana_key: semanaCalculada,
        observaciones: observacionesFondoInput || `Asignación de Fondo desde Cuentas por Pagar (${semanaCalculada})`,
        usuario_id: currentUser?.id || null,
        usuario_nombre: `${currentUser?.nombre || ''} ${currentUser?.apellido || ''}`.trim() || 'Finanzas CxP'
      };

      // Inserción segura adaptable al esquema de la DB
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
        } else if (currentPayload.fecha_asignacion) {
          delete currentPayload.fecha_asignacion;
        } else if (currentPayload.semana_key) {
          delete currentPayload.semana_key;
        } else {
          break;
        }
      }
      if (resError) throw resError;

      toast.success(`Fondo de $ ${monto.toLocaleString('de-DE', { minimumFractionDigits: 2 })} asignado con éxito a Compras.`);
      setMontoFondoInput('');
      setObservacionesFondoInput('');
      setShowModalAsignarFondo(false);
      await fetchHistorialFondosCxp();
    } catch (err) {
      console.error("Error al asignar fondo desde CxP:", err.message);
      toast.error("Error al registrar fondo: " + err.message);
    } finally {
      setGuardandoFondoCxp(false);
    }
  };

  // Set up realtime updates with debounce
  useEffect(() => {
    fetchData();

    let debounceTimer = null;
    const fetchDebounced = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        fetchData();
      }, 2000);
    };

    const channelReq = supabase
      .channel('liquidacion_realtime')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'requisiciones'
      }, (payload) => {
        if (payload?.new?.correlativo_req === 'SYS-PROVEEDORES-CENTRAL') return;
        console.log('[REALTIME] Cambio detectado en requisiciones, recargando...');
        fetchDebounced();
      })
      .subscribe();

    const channelOdc = supabase
      .channel('liquidacion_odc_realtime')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'ordenes_compra'
      }, () => {
        console.log('[REALTIME] Cambio detectado en ordenes_compra, recargando...');
        fetchDebounced();
      })
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      supabase.removeChannel(channelReq);
      supabase.removeChannel(channelOdc);
    };
  }, [fetchData]);

  // Extract, de-duplicate and group abonos globally
  const abonosGlobales = useMemo(() => {
    const listMap = new Map();
    requisiciones.forEach(req => {
      const docs = parsearFacturaUrls(req.facturas_url);
      docs.forEach(rawDoc => {
        if (!rawDoc) return;
        let doc = rawDoc;
        if (typeof doc === 'string') {
          try { doc = JSON.parse(doc); } catch { doc = { url: doc }; }
        }
        const urlStr = doc.url || (doc.urls && doc.urls[0]?.url) || '';
        const etiquetaStr = doc.etiqueta || doc.name || '';
        const esAbono = doc.tipo === 'abono' || urlStr.toLowerCase().includes('abono_') || etiquetaStr.toLowerCase().includes('abono');
        
        if (esAbono) {
          const idKey = doc.abono_id || `${doc.referencia || ''}_${doc.monto || ''}_${urlStr || Math.random()}`;
          const facNumUpper = String(doc.factura_num || doc.doc_numero || '').trim().toUpperCase();
          const esDeOdc = Boolean(doc.odc_id || doc.numero_odc || facNumUpper.startsWith('ODC-'));
          listMap.set(idKey, {
            ...doc,
            abono_id: doc.abono_id || idKey,
            tipo: 'abono',
            es_de_odc: esDeOdc,
            req_id: req.id,
            req_correlativo: req.correlativo_req
          });
        }
      });
    });
    return Array.from(listMap.values());
  }, [requisiciones]);

  // Helper de Semaforización de Vencimiento de Crédito (Aging)
  const calcularSemaforoCredito = useCallback((odc) => {
    if (odc.tipo_pago !== 'CREDITO') return { nivel: 'verde', texto: 'Contado', color: '#16a34a', bg: '#dcfce7', dias: null };
    const st = (odc.estatus_pago || odc.status_pago || 'PENDIENTE').toUpperCase();
    if (st === 'PAGADO') return { nivel: 'verde', texto: 'Pagado', color: '#166534', bg: '#dcfce7', dias: null };

    const fechaVencStr = odc.fecha_vencimiento_credito || odc.fecha_vencimiento_pago;
    if (!fechaVencStr) return { nivel: 'verde', texto: 'En Plazo', color: '#0369a1', bg: '#e0f2fe', dias: null };

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const fVenc = new Date(fechaVencStr);
    if (isNaN(fVenc.getTime())) return { nivel: 'verde', texto: 'En Plazo', color: '#0369a1', bg: '#e0f2fe', dias: null };
    fVenc.setHours(0, 0, 0, 0);

    const diffTime = fVenc.getTime() - hoy.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      const diasMora = Math.abs(diffDays);
      if (diasMora > 15) return { nivel: 'morado', texto: `Mora Crítica (${diasMora}d)`, color: '#6b21a8', bg: '#f3e8ff', dias: diffDays };
      return { nivel: 'rojo', texto: `Vencido (${diasMora}d)`, color: '#991b1b', bg: '#fee2e2', dias: diffDays };
    } else if (diffDays <= 5) {
      return { nivel: 'amarillo', texto: `Por Vencer (${diffDays}d)`, color: '#854d0e', bg: '#fef9c3', dias: diffDays };
    } else {
      return { nivel: 'verde', texto: `En Plazo (${diffDays}d)`, color: '#065f46', bg: '#d1fae5', dias: diffDays };
    }
  }, []);

  const reqMapById = useMemo(() => {
    const map = {};
    (requisiciones || []).forEach(r => {
      if (r.id !== undefined && r.id !== null) {
        map[String(r.id)] = r;
        map[Number(r.id)] = r;
        map[`REQ-${r.id}`] = r;
        map[`REQ-${String(r.id).padStart(3, '0')}`] = r;
      }
      if (r.correlativo_req) {
        const c = String(r.correlativo_req).trim();
        map[c] = r;
        map[c.toUpperCase()] = r;
        map[c.replace(/^REQ-?/i, '')] = r;
      }
      if (r.correlativo) {
        const c2 = String(r.correlativo).trim();
        map[c2] = r;
        map[c2.toUpperCase()] = r;
        map[c2.replace(/^REQ-?/i, '')] = r;
      }
    });
    return map;
  }, [requisiciones]);

  const provMapById = useMemo(() => {
    const map = {};
    (proveedores || []).forEach(p => {
      if (p.id) map[String(p.id)] = p;
      if (p.rif) map[String(p.rif).trim().toUpperCase()] = p;
      if (p.razon_social) map[String(p.razon_social).trim().toUpperCase()] = p;
      if (p.nombre) map[String(p.nombre).trim().toUpperCase()] = p;
    });
    return map;
  }, [proveedores]);

  const odcEstaAprobadaParaCxp = useCallback((o) => {
    const localPrio = localStorage.getItem(`odc_prio_${o.id}`);
    const localStatus = localStorage.getItem(`odc_prio_status_${o.id}`);
    const stAprob = (o.estado_aprobacion_precio || localStatus || '').toLowerCase();
    const stOrden = String(o.estatus_orden || '').trim().toUpperCase();
    const tieneRechazoEnComentario = typeof o.carlos_comentario_aprobacion === 'string' && o.carlos_comentario_aprobacion.startsWith('[RECHAZADO]:');

    // 1. Si está rechazada o anulada -> NUNCA mostrar en Cuentas por Pagar activas
    if (stAprob === 'rechazado' || stOrden === 'RECHAZADA' || tieneRechazoEnComentario) return false;
    
    const stPago = (o.estatus_pago || o.status_pago || '').toUpperCase();
    if (stPago === 'ANULADA' || stOrden === 'ANULADA') return false;

    // 2. Si fue aprobada por Compras / Gerencia -> SÍ mostrar en Cuentas por Pagar
    if (stAprob === 'aprobado' || stOrden === 'APROBADA' || (o.prioridad_pago !== null && o.prioridad_pago !== undefined) || localPrio || o.carlos_firma_digital_activa) {
      return true;
    }

    // 3. ODCs históricas que ya fueron pagadas
    if (stPago === 'PAGADO') return true;

    // 4. Órdenes pendientes de revisión o no aprobadas -> NO mostrar en Cuentas por Pagar
    return false;
  }, []);

  // Órdenes de Compra a Crédito y sus balances para CxP (Solo Aprobadas por Compras)
  const odcsCredito = useMemo(() => {
    return ordenesCompra
      .filter(o => o.tipo_pago === 'CREDITO' && odcEstaAprobadaParaCxp(o))
      .map(o => {
        const cleanReq = String(o.requisicion_id || o.numero_req || o.correlativo_req || o.requisicion_correlativo || '').replace(/^REQ-?/i, '').trim();
        const reqObj = reqMapById[cleanReq] || 
                       reqMapById[String(o.requisicion_id)] || 
                       (o.requisicion_id ? reqMapById[Number(o.requisicion_id)] : null) ||
                       (o.requisicion_correlativo ? reqMapById[String(o.requisicion_correlativo).trim().toUpperCase()] : null) || 
                       (o.numero_req ? reqMapById[String(o.numero_req).trim().toUpperCase()] : null) ||
                       (o.correlativo_req ? reqMapById[String(o.correlativo_req).trim().toUpperCase()] : null);

        const provObj = provMapById[String(o.proveedor_id)] || provMapById[String(o.proveedor_nombre || '').toUpperCase()];
        
        const esPref = Boolean(provObj?.es_preferencial || provObj?.proveedor_preferencial || o.proveedor_es_preferencial);
        const reqPrio = String(reqObj?.prioridad || o.requisicion_prioridad || '').toUpperCase();
        const esEmerg = reqPrio === 'EMERGENCIA' || reqPrio.includes('EMERGENCIA');
        const prioLocal = localStorage.getItem(`odc_prio_${o.id}`);
        const prio = o.prioridad_pago !== undefined && o.prioridad_pago !== null ? Number(o.prioridad_pago) : (prioLocal ? Number(prioLocal) : (esEmerg ? 1 : 2));

        const solicitante = (reqObj?.solicitante && reqObj.solicitante !== 'Total Clean C.A.')
          ? reqObj.solicitante
          : ((o.solicitante && o.solicitante !== 'Total Clean C.A.') ? o.solicitante : (reqObj?.solicitante || o.solicitante || 'Total Clean C.A.'));

        const centroCosto = (reqObj?.centro_costo && reqObj.centro_costo !== 'General / Operaciones')
          ? reqObj.centro_costo
          : (o.centro_costo || reqObj?.centro_costo || 'General / Operaciones');

        const correlativoReq = reqObj?.correlativo_req || 
                               (o.requisicion_correlativo && !String(o.requisicion_correlativo).startsWith('REQ-') ? o.requisicion_correlativo : null) ||
                               (o.correlativo_req && !String(o.correlativo_req).startsWith('REQ-') ? o.correlativo_req : null) ||
                               (o.numero_req && !String(o.numero_req).startsWith('REQ-') ? o.numero_req : null) ||
                               reqObj?.correlativo_req ||
                               o.requisicion_correlativo ||
                               o.correlativo_req ||
                               o.numero_req ||
                               (cleanReq && !cleanReq.match(/^\d+$/) && !cleanReq.startsWith('REQ-') ? cleanReq : null) ||
                               (cleanReq ? `REQ-${cleanReq}` : 'N/A');

        const comprador = o.elaborado_por_nombre || o.comprador_nombre || o.usuario_nombre || o.creado_por_nombre || 'Equipo de Compras';

        const abonos = obtenerAbonosOdc(o, requisiciones, abonosGlobales);
        const totalVal = Number(o.total_general ?? o.total ?? 0);
        const totalAbonado = abonos.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const saldoPendiente = Math.max(0, totalVal - totalAbonado);
        let estatusCalculado = (o.estatus_pago || o.status_pago || 'PENDIENTE').toUpperCase();
        if (saldoPendiente <= 0.01 && (totalAbonado > 0 || estatusCalculado === 'PAGADO')) {
          estatusCalculado = 'PAGADO';
        } else if (totalAbonado > 0) {
          estatusCalculado = 'PAGADO PARCIAL';
        }

        return {
          ...o,
          abonos,
          total_odc: totalVal,
          total_abonado: totalAbonado,
          saldo_pendiente: saldoPendiente,
          estatus_calculado: estatusCalculado,
          prioridad_pago: prio,
          proveedor_es_preferencial: esPref,
          requisicion_es_emergencia: esEmerg,
          requisicion_prioridad: reqPrio || 'NORMAL',
          requisicion_correlativo: correlativoReq,
          solicitante,
          centro_costo: centroCosto,
          comprador_nombre: comprador,
          requisicion_obj: reqObj
        };
      });
  }, [ordenesCompra, odcEstaAprobadaParaCxp, reqMapById, provMapById, requisiciones, abonosGlobales]);

  const odcsCreditoPendientes = useMemo(() => {
    return odcsCredito.filter(o => o.saldo_pendiente > 0.01 && o.estatus_calculado !== 'PAGADO');
  }, [odcsCredito]);

  // Órdenes de Compra a Contado para CxP (Solo Aprobadas por Compras)
  const odcsContado = useMemo(() => {
    return ordenesCompra
      .filter(o => o.tipo_pago !== 'CREDITO' && odcEstaAprobadaParaCxp(o))
      .map(o => {
        const cleanReq = String(o.requisicion_id || o.numero_req || o.correlativo_req || o.requisicion_correlativo || '').replace(/^REQ-?/i, '').trim();
        const reqObj = reqMapById[cleanReq] || 
                       reqMapById[String(o.requisicion_id)] || 
                       (o.requisicion_id ? reqMapById[Number(o.requisicion_id)] : null) ||
                       (o.requisicion_correlativo ? reqMapById[String(o.requisicion_correlativo).trim().toUpperCase()] : null) || 
                       (o.numero_req ? reqMapById[String(o.numero_req).trim().toUpperCase()] : null) ||
                       (o.correlativo_req ? reqMapById[String(o.correlativo_req).trim().toUpperCase()] : null);

        const provObj = provMapById[String(o.proveedor_id)] || provMapById[String(o.proveedor_nombre || '').toUpperCase()];
        
        const esPref = Boolean(provObj?.es_preferencial || provObj?.proveedor_preferencial || o.proveedor_es_preferencial);
        const reqPrio = String(reqObj?.prioridad || o.requisicion_prioridad || '').toUpperCase();
        const esEmerg = reqPrio === 'EMERGENCIA' || reqPrio.includes('EMERGENCIA');
        const prioLocal = localStorage.getItem(`odc_prio_${o.id}`);
        const prio = o.prioridad_pago !== undefined && o.prioridad_pago !== null ? Number(o.prioridad_pago) : (prioLocal ? Number(prioLocal) : (esEmerg ? 1 : 2));

        const solicitante = (reqObj?.solicitante && reqObj.solicitante !== 'Total Clean C.A.')
          ? reqObj.solicitante
          : ((o.solicitante && o.solicitante !== 'Total Clean C.A.') ? o.solicitante : (reqObj?.solicitante || o.solicitante || 'Total Clean C.A.'));

        const centroCosto = (reqObj?.centro_costo && reqObj.centro_costo !== 'General / Operaciones')
          ? reqObj.centro_costo
          : (o.centro_costo || reqObj?.centro_costo || 'General / Operaciones');

        const correlativoReq = reqObj?.correlativo_req || 
                               (o.requisicion_correlativo && !String(o.requisicion_correlativo).startsWith('REQ-') ? o.requisicion_correlativo : null) ||
                               (o.correlativo_req && !String(o.correlativo_req).startsWith('REQ-') ? o.correlativo_req : null) ||
                               (o.numero_req && !String(o.numero_req).startsWith('REQ-') ? o.numero_req : null) ||
                               reqObj?.correlativo_req ||
                               o.requisicion_correlativo ||
                               o.correlativo_req ||
                               o.numero_req ||
                               (cleanReq && !cleanReq.match(/^\d+$/) && !cleanReq.startsWith('REQ-') ? cleanReq : null) ||
                               (cleanReq ? `REQ-${cleanReq}` : 'N/A');

        const comprador = o.elaborado_por_nombre || o.comprador_nombre || o.usuario_nombre || o.creado_por_nombre || 'Equipo de Compras';

        const abonos = obtenerAbonosOdc(o, requisiciones, abonosGlobales);
        const totalVal = Number(o.total_general ?? o.total ?? 0);
        const totalAbonado = abonos.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const saldoPendiente = Math.max(0, totalVal - totalAbonado);
        let estatusCalculado = (o.estatus_pago || o.status_pago || 'PENDIENTE').toUpperCase();
        if (saldoPendiente <= 0.01 && (totalAbonado > 0 || estatusCalculado === 'PAGADO')) {
          estatusCalculado = 'PAGADO';
        } else if (totalAbonado > 0) {
          estatusCalculado = 'PAGADO PARCIAL';
        }

        return {
          ...o,
          abonos,
          total_odc: totalVal,
          total_abonado: totalAbonado,
          saldo_pendiente: saldoPendiente,
          estatus_calculado: estatusCalculado,
          prioridad_pago: prio,
          proveedor_es_preferencial: esPref,
          requisicion_es_emergencia: esEmerg,
          requisicion_prioridad: reqPrio || 'NORMAL',
          requisicion_correlativo: correlativoReq,
          solicitante,
          centro_costo: centroCosto,
          comprador_nombre: comprador,
          requisicion_obj: reqObj
        };
      });
  }, [ordenesCompra, odcEstaAprobadaParaCxp, reqMapById, provMapById, requisiciones, abonosGlobales]);

  const odcsContadoPendientes = useMemo(() => {
    return odcsContado.filter(o => o.saldo_pendiente > 0.01 && o.estatus_calculado !== 'PAGADO');
  }, [odcsContado]);

  // Group purchased items by Invoice and Provider (excluding ODCs which are managed in their own tabs)
  const facturasAgrupadas = useMemo(() => {
    const grupos = {};

    const odcsActivas = ordenesCompra.filter(o => {
      const st = (o.estatus_pago || o.status_pago || o.estatus_orden || '').toUpperCase();
      return st !== 'ANULADA' && o.estado_aprobacion_precio !== 'anulada';
    });
    const numerosOdcSet = new Set(
      odcsActivas.map(o => String(o.numero_odc || '').trim().toUpperCase()).filter(Boolean)
    );

    requisiciones.forEach(req => {
      const items = parsearItems(req.items);
      
      items.forEach(item => {
        if (item.anulado) return;

        // Si el ítem ya está cubierto por una ODC activa, su pago se gestiona por ODC, no como Factura Procura
        const histRaw = Array.isArray(item.historial_compras) ? item.historial_compras : [];
        const tieneOdcActiva = histRaw.some(h => {
          if (!h || (h.tipo !== 'ODC' && h.doc_tipo !== 'ODC')) return false;
          const numOdc = String(h.doc_numero || h.odc_numero || '').trim().toUpperCase();
          return !numOdc || numerosOdcSet.has(numOdc);
        });
        if (tieneOdcActiva) return;

        // Un ítem está "comprado" si estado_item === 'comprado', 'pagado' o si tiene historial de compras válido (excluyendo ODC)
        const comprasValidas = histRaw.filter(
          h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION' && h.tipo !== 'DIRECTRIZ' && h.tipo !== 'ODC' && h.doc_tipo !== 'ODC'
        );
        const tieneComprasHistorial = comprasValidas.length > 0;
        const esComprado = item.estado_item === 'comprado' || item.estado_item === 'pagado' || tieneComprasHistorial;

        if (!esComprado) return;

        // Intentar obtener datos de la raíz, o del historial si es histórico
        let docNum = (item.factura_num || '').trim();
        let provNombre = (item.proveedor || '').trim();
        let provId = item.proveedor_seleccionado_id || null;
        let montoReal = Number(item.monto_real) || 0;
        let fechaCompra = item.fecha_compra || null;

        if (!docNum || !provNombre) {
          // Es un registro antiguo, extraemos del historial de compras
          const ultimaCompra = comprasValidas[comprasValidas.length - 1];
          if (ultimaCompra) {
            docNum = (ultimaCompra.doc_numero || '').trim();
            provNombre = (ultimaCompra.proveedor_nombre || 'Desconocido').trim();
            provId = ultimaCompra.proveedor_id || null;
            montoReal = (Number(ultimaCompra.cant) || 0) * (Number(ultimaCompra.pu) || 0);
            fechaCompra = ultimaCompra.fecha;
          }
        }

        if (!docNum) return; // Debe tener número de factura para ser agrupado

        // Si el número de documento corresponde a una ODC, omitir de Facturas Procura para no duplicar
        const docNumUpper = docNum.toUpperCase();
        if (docNumUpper.startsWith('ODC-') || numerosOdcSet.has(docNumUpper)) return;

        const key = `${docNum.toUpperCase()}_${provNombre.toUpperCase()}`;

        if (!grupos[key]) {
          grupos[key] = {
            key,
            doc_numero: docNum,
            proveedor_nombre: provNombre,
            proveedor_id: provId,
            total_factura: 0,
            fecha_compra: fechaCompra || req.fecha_emision,
            items: [],
            requisiciones_asociadas: new Set(),
            abonos: []
          };
        }

        grupos[key].total_factura += montoReal;
        grupos[key].requisiciones_asociadas.add(req.id);
        
        // Evitar duplicar el mismo ítem en el array
        const itemExistente = grupos[key].items.find(it => it.id === item.id && it.requisicion_id === req.id);
        if (!itemExistente) {
          grupos[key].items.push({
            id: item.id,
            descripcion: item.descripcion || 'Sin descripción',
            cant: item.cantidad_comprada || item.cant,
            pu: item.pu,
            total: montoReal,
            gerencia: req.gerencia || 'No especificado',
            correlativo_req: req.correlativo_req || 'N/A',
            requisicion_id: req.id,
            fecha: fechaCompra
          });
        }

        // Update latest date if needed
        if (fechaCompra && new Date(fechaCompra) > new Date(grupos[key].fecha_compra)) {
          grupos[key].fecha_compra = fechaCompra;
        }
      });
    });

    // Populate abonos and calculate balances
    return Object.values(grupos).map(factura => {
      // Helper para normalizar cadenas de comparación (quita acentos, puntuación, ceros iniciales en números y espacios)
      const normalizarTexto = (str) => String(str || '').trim().toUpperCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '').replace(/\s+/g, ' ');
      const normalizarDoc = (str) => String(str || '').trim().toUpperCase().replace(/^0+/, '').replace(/[^\w]/g, '');

      // Filter abonos that match this invoice number and provider with resilient normalization (excluding ODC abonos)
      const abonosFactura = abonosGlobales.filter(ab => {
        if (ab.es_de_odc || ab.odc_id || ab.numero_odc) return false;
        const abNumUpper = String(ab.factura_num || ab.doc_numero || '').trim().toUpperCase();
        if (abNumUpper.startsWith('ODC-') || numerosOdcSet.has(abNumUpper)) return false;

        const abDoc = normalizarDoc(ab.factura_num || ab.doc_numero || '');
        const facDoc = normalizarDoc(factura.doc_numero || '');
        const docMatches = Boolean(abDoc && facDoc && (abDoc === facDoc || (ab.factura_num || '').trim().toUpperCase() === (factura.doc_numero || '').trim().toUpperCase()));

        const abProv = normalizarTexto(ab.proveedor_nombre || '');
        const facProv = normalizarTexto(factura.proveedor_nombre || '');
        const provMatches = !abProv || !facProv || abProv === facProv || abProv.includes(facProv) || facProv.includes(abProv) ||
          sonProveedoresCoincidentes({ razon_social: ab.proveedor_nombre }, { id: factura.proveedor_id, razon_social: factura.proveedor_nombre });

        const coincidePorReq = ab.req_id && factura.requisiciones_asociadas && factura.requisiciones_asociadas.has(ab.req_id);

        return (docMatches && provMatches) || (coincidePorReq && docMatches);
      }).sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

      const totalAbonado = abonosFactura.reduce((sum, ab) => sum + (Number(ab.monto) || 0), 0);
      const saldoPendiente = Math.max(0, factura.total_factura - totalAbonado);
      
      const provMatch = proveedores.find(p => p.id === factura.proveedor_id || (p.razon_social || '').trim().toUpperCase() === factura.proveedor_nombre.trim().toUpperCase());
      const diasCredito = provMatch ? (Number(provMatch.dias_credito) || 0) : 0;
      const limiteCredito = provMatch ? (Number(provMatch.monto_limite_credito) || 0) : 0;

      let fechaVencimiento = null;
      let esVencida = false;
      let diasVencida = 0;

      if (factura.fecha_compra) {
        const fComp = new Date(factura.fecha_compra + 'T12:00:00');
        if (!isNaN(fComp.getTime())) {
          fComp.setDate(fComp.getDate() + diasCredito);
          fechaVencimiento = fComp;

          const hoy = new Date();
          if (saldoPendiente > 0.01 && hoy > fComp) {
            esVencida = true;
            const diffTime = Math.abs(hoy - fComp);
            diasVencida = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          }
        }
      }

      let estatus = 'EMITIDO';
      if (saldoPendiente <= 0.01 && totalAbonado > 0) {
        estatus = 'PAGADO';
      } else if (esVencida) {
        estatus = 'VENCIDO';
      } else if (totalAbonado > 0) {
        estatus = 'PAGADO PARCIAL';
      }

      return {
        ...factura,
        abonos: abonosFactura,
        total_abonado: totalAbonado,
        saldo_pendiente: saldoPendiente,
        dias_credito: diasCredito,
        limite_credito: limiteCredito,
        fecha_vencimiento: (fechaVencimiento && !isNaN(fechaVencimiento.getTime())) ? fechaVencimiento.toISOString().split('T')[0] : null,
        esVencida,
        diasVencida,
        estatus
      };
    }).sort((a, b) => {
      const aEsPagado = a.estatus === 'PAGADO';
      const bEsPagado = b.estatus === 'PAGADO';
      if (aEsPagado && !bEsPagado) return 1;
      if (!aEsPagado && bEsPagado) return -1;
      return new Date(b.fecha_compra) - new Date(a.fecha_compra);
    });
  }, [requisiciones, abonosGlobales, proveedores, ordenesCompra]);

  // Helper to obtain categories for a provider in a given grouped invoice
  const getProveedorCategorias = useCallback((fac) => {
    let prov = null;
    if (fac.proveedor_id) {
      prov = proveedores.find(p => p.id === fac.proveedor_id);
    }
    if (!prov && fac.proveedor_nombre) {
      prov = proveedores.find(p => sonProveedoresCoincidentes(p, { id: fac.proveedor_id, razon_social: fac.proveedor_nombre }));
    }
    if (prov && prov.categoria) {
      if (Array.isArray(prov.categoria)) {
        const arr = prov.categoria.filter(Boolean).map(c => c.trim().toUpperCase());
        if (arr.length > 0) return arr;
      } else if (typeof prov.categoria === 'string') {
        const arr = prov.categoria.split(',').map(c => c.trim().toUpperCase()).filter(Boolean);
        if (arr.length > 0) return arr;
      }
    }
    return ['OTROS'];
  }, [proveedores]);

  // List of unique categories for providers that actually have invoices
  const categoriasDeFacturas = useMemo(() => {
    const cats = new Set();
    facturasAgrupadas.forEach(fac => {
      const pCats = getProveedorCategorias(fac);
      pCats.forEach(c => cats.add(c));
    });
    return Array.from(cats).sort();
  }, [facturasAgrupadas, getProveedorCategorias]);

  // List of unique providers that actually have invoices
  const proveedoresDeFacturas = useMemo(() => {
    const provs = new Set();
    facturasAgrupadas.forEach(fac => {
      if (fac.proveedor_nombre) {
        provs.add(fac.proveedor_nombre.trim());
      }
    });
    odcsCredito.forEach(odc => {
      if (odc.proveedor_nombre) {
        provs.add(odc.proveedor_nombre.trim());
      }
    });
    return Array.from(provs).sort((a, b) => a.localeCompare(b));
  }, [facturasAgrupadas, odcsCredito]);

  // Filtered invoices for display
  const facturasFiltradas = useMemo(() => {
    const q = filtroBusqueda.toLowerCase().trim();
    return facturasAgrupadas.filter(fac => {
      const matchesSearch = !q ||
        (fac.doc_numero || '').toLowerCase().includes(q) ||
        (fac.proveedor_nombre || '').toLowerCase().includes(q) ||
        (fac.orden_pago_ref || '').toLowerCase().includes(q);

      const matchesStatus =
        filtroEstatus === 'Todos' ||
        fac.estatus === filtroEstatus;

      // Filter by provider category (type)
      let matchesTipo = true;
      if (filtroTipoProveedor !== 'Todos') {
        const cats = getProveedorCategorias(fac);
        matchesTipo = cats.includes(filtroTipoProveedor.toUpperCase());
      }

      // Filter by specific provider
      const matchesProv =
        filtroProveedor === 'Todos' ||
        (fac.proveedor_nombre || '').trim().toUpperCase() === filtroProveedor.trim().toUpperCase();

      return matchesSearch && matchesStatus && matchesTipo && matchesProv;
    });
  }, [facturasAgrupadas, filtroBusqueda, filtroEstatus, filtroTipoProveedor, filtroProveedor, getProveedorCategorias]);

  // Órdenes de Compra a Crédito Filtradas para la vista CxP
  const odcsCreditoFiltradas = useMemo(() => {
    const q = filtroBusqueda.toLowerCase().trim();
    return odcsCredito
      .filter(odc => {
        const matchesSearch = !q ||
          (odc.numero_odc || '').toLowerCase().includes(q) ||
          (odc.proveedor_nombre || '').toLowerCase().includes(q) ||
          (odc.cotizacion_ref || '').toLowerCase().includes(q) ||
          (odc.orden_pago_ref || '').toLowerCase().includes(q) ||
          (odc.destino_despacho || '').toLowerCase().includes(q) ||
          (odc.requisicion_correlativo || '').toLowerCase().includes(q) ||
          (odc.solicitante || '').toLowerCase().includes(q) ||
          (odc.centro_costo || '').toLowerCase().includes(q) ||
          (odc.comprador_nombre || '').toLowerCase().includes(q);

        const st = (odc.estatus_calculado || odc.estatus_pago || odc.status_pago || 'PENDIENTE').toUpperCase();
        const matchesStatus =
          filtroEstatus === 'Todos' ||
          (filtroEstatus === 'EMITIDO' && st === 'PENDIENTE') ||
          (filtroEstatus === 'PAGADO' && st === 'PAGADO') ||
          (filtroEstatus === 'PAGADO PARCIAL' && st === 'PAGADO PARCIAL');

        const sem = calcularSemaforoCredito(odc);
        const matchesSemaforo =
          filtroSemaforo === 'Todos' ||
          (filtroSemaforo === 'En Plazo' && sem.nivel === 'verde') ||
          (filtroSemaforo === 'Por Vencer' && sem.nivel === 'amarillo') ||
          (filtroSemaforo === 'Vencidos' && (sem.nivel === 'rojo' || sem.nivel === 'morado'));

        const matchesProv =
          filtroProveedor === 'Todos' ||
          (odc.proveedor_nombre || '').trim().toUpperCase() === filtroProveedor.trim().toUpperCase();

        const matchesPrioridad =
          filtroPrioridadOdc === 'todas' ||
          (filtroPrioridadOdc === '1' && odc.prioridad_pago === 1) ||
          (filtroPrioridadOdc === '2' && odc.prioridad_pago === 2);

        return matchesSearch && matchesStatus && matchesSemaforo && matchesProv && matchesPrioridad;
      })
      .sort((a, b) => {
        const prioA = a.prioridad_pago === 1 ? 1 : 2;
        const prioB = b.prioridad_pago === 1 ? 1 : 2;
        if (prioA !== prioB) return prioA - prioB; // Nivel 1 primero
        return new Date(b.created_at || b.fecha_emision || 0) - new Date(a.created_at || a.fecha_emision || 0);
      });
  }, [odcsCredito, filtroBusqueda, filtroEstatus, filtroSemaforo, filtroProveedor, filtroPrioridadOdc, calcularSemaforoCredito]);

  // Órdenes de Compra a Contado Filtradas para la vista CxP
  const odcsContadoFiltradas = useMemo(() => {
    const q = filtroBusqueda.toLowerCase().trim();
    return odcsContado
      .filter(odc => {
        const matchesSearch = !q ||
          (odc.numero_odc || '').toLowerCase().includes(q) ||
          (odc.proveedor_nombre || '').toLowerCase().includes(q) ||
          (odc.cotizacion_ref || '').toLowerCase().includes(q) ||
          (odc.orden_pago_ref || '').toLowerCase().includes(q) ||
          (odc.destino_despacho || '').toLowerCase().includes(q) ||
          (odc.requisicion_correlativo || '').toLowerCase().includes(q) ||
          (odc.solicitante || '').toLowerCase().includes(q) ||
          (odc.centro_costo || '').toLowerCase().includes(q) ||
          (odc.comprador_nombre || '').toLowerCase().includes(q);

        const st = (odc.estatus_calculado || odc.estatus_pago || odc.status_pago || 'PENDIENTE').toUpperCase();
        const matchesStatus =
          filtroEstatus === 'Todos' ||
          (filtroEstatus === 'EMITIDO' && st === 'PENDIENTE') ||
          (filtroEstatus === 'PAGADO' && st === 'PAGADO') ||
          (filtroEstatus === 'PAGADO PARCIAL' && st === 'PAGADO PARCIAL');

        const matchesProv =
          filtroProveedor === 'Todos' ||
          (odc.proveedor_nombre || '').trim().toUpperCase() === filtroProveedor.trim().toUpperCase();

        const matchesPrioridad =
          filtroPrioridadOdc === 'todas' ||
          (filtroPrioridadOdc === '1' && odc.prioridad_pago === 1) ||
          (filtroPrioridadOdc === '2' && odc.prioridad_pago === 2);

        return matchesSearch && matchesStatus && matchesProv && matchesPrioridad;
      })
      .sort((a, b) => {
        const prioA = a.prioridad_pago === 1 ? 1 : 2;
        const prioB = b.prioridad_pago === 1 ? 1 : 2;
        if (prioA !== prioB) return prioA - prioB; // Nivel 1 primero
        return new Date(b.created_at || b.fecha_emision || 0) - new Date(a.created_at || a.fecha_emision || 0);
      });
  }, [odcsContado, filtroBusqueda, filtroEstatus, filtroProveedor, filtroPrioridadOdc]);

  // Historial Unificado de Pagos Realizados y Liquidaciones en Orden Cronológico
  const historialPagosRealizados = useMemo(() => {
    const list = [];
    const seenKeys = new Set();
    const seenAbonoIds = new Set();
    const seenSignatures = new Set();

    const buildSignature = (ref, monto, fecha) => {
      const r = String(ref || '').trim().toUpperCase();
      const m = Number(monto || 0).toFixed(2);
      const f = String(fecha || '').slice(0, 10);
      return r && r !== 'N/A' && r !== 'PAGO DIRECTO' ? `${r}_${m}_${f}` : null;
    };

    // 1. Pagos y Abonos de Órdenes de Compra (ODC) - Tienen prioridad sobre copias en requisiciones
    ordenesCompra.forEach(o => {
      const abonos = obtenerAbonosOdc(o, requisiciones, abonosGlobales);
      const cleanReq = String(o.requisicion_id || o.numero_req || o.correlativo_req || o.requisicion_correlativo || '').replace(/^REQ-?/i, '').trim();
      const reqObj = reqMapById[cleanReq] || reqMapById[String(o.requisicion_id)] || (o.requisicion_id ? reqMapById[Number(o.requisicion_id)] : null);
      const solicitante = (reqObj?.solicitante && reqObj.solicitante !== 'Total Clean C.A.') ? reqObj.solicitante : (o.solicitante || o.solicitado_por || reqObj?.solicitante || 'Total Clean C.A.');
      const centroCosto = (reqObj?.centro_costo && reqObj.centro_costo !== 'General / Operaciones') ? reqObj.centro_costo : (o.centro_costo || reqObj?.centro_costo || 'General / Operaciones');
      const comprador = o.elaborado_por_nombre || o.comprador_nombre || o.usuario_nombre || o.creado_por_nombre || 'Equipo de Compras';
      const odcConExtra = {
        ...o,
        solicitante,
        centro_costo: centroCosto,
        comprador_nombre: comprador,
        requisicion_obj: reqObj
      };

      if (abonos && abonos.length > 0) {
        abonos.forEach(ab => {
          const abId = ab.abono_id ? String(ab.abono_id) : null;
          const key = `ab_odc_${abId || `${o.id}_${ab.fecha}_${ab.monto}`}`;
          const sig = buildSignature(ab.referencia || o.orden_pago_ref, ab.monto, ab.fecha || o.updated_at || o.created_at);
          if (!seenKeys.has(key) && (!abId || !seenAbonoIds.has(abId)) && (!sig || !seenSignatures.has(sig))) {
            seenKeys.add(key);
            if (abId) seenAbonoIds.add(abId);
            if (sig) seenSignatures.add(sig);
            const totalVal = Number(o.total_general ?? o.total ?? 0);
            const sumaAbonos = abonos.reduce((s, a) => s + (Number(a.monto) || 0), 0);
            const saldoOdc = Math.max(0, totalVal - sumaAbonos);

            list.push({
              id: key,
              abono_id: ab.abono_id,
              tipo_documento: 'ODC',
              numero_documento: o.numero_odc || `ODC-${o.id}`,
              proveedor_nombre: o.proveedor_nombre || ab.proveedor_nombre || 'N/A',
              modalidad: (o.tipo_pago || ab.tipo_pago || 'CONTADO').toUpperCase(),
              monto: Number(ab.monto) || 0,
              banco_nombre: ab.banco_nombre || o.banco_destino || o.banco || 'Banco Origen',
              referencia: ab.referencia || o.orden_pago_ref || 'N/A',
              usuario_nombre: ab.usuario_nombre || comprador || 'Finanzas',
              fecha: ab.fecha || o.updated_at || o.created_at || new Date().toISOString(),
              timestamp: new Date(ab.fecha || o.updated_at || o.created_at || 0).getTime(),
              estatus_badge: (saldoOdc <= 0.01 || (o.estatus_pago || o.status_pago || '').toUpperCase() === 'PAGADO') ? 'LIQUIDADO' : 'ABONO',
              url_soporte: ab.url || (ab.urls && ab.urls[0]?.url) || null,
              urls_soporte: ab.urls || (ab.url ? [{ url: ab.url, name: ab.name || 'Comprobante' }] : []),
              documento_ref: odcConExtra,
              es_odc: true
            });
          }
        });
      } else if ((o.estatus_pago || o.status_pago || '').toUpperCase() === 'PAGADO') {
        const key = `leg_odc_${o.id}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          list.push({
            id: key,
            abono_id: null,
            tipo_documento: 'ODC',
            numero_documento: o.numero_odc || `ODC-${o.id}`,
            proveedor_nombre: o.proveedor_nombre || 'N/A',
            modalidad: (o.tipo_pago || 'CONTADO').toUpperCase(),
            monto: Number(o.total_general ?? o.total ?? 0),
            banco_nombre: o.banco_destino || o.banco || 'Banco Empresa',
            referencia: o.orden_pago_ref || 'PAGO DIRECTO',
            usuario_nombre: comprador || 'Finanzas',
            fecha: o.fecha_pago || o.updated_at || o.fecha_emision || o.created_at || new Date().toISOString(),
            timestamp: new Date(o.fecha_pago || o.updated_at || o.fecha_emision || o.created_at || 0).getTime(),
            estatus_badge: 'LIQUIDADO',
            url_soporte: null,
            urls_soporte: [],
            documento_ref: odcConExtra,
            es_odc: true
          });
        }
      }
    });

    // 2. Pagos y Abonos de Facturas de Procura (solo compras directas sin ODC)
    facturasAgrupadas.forEach(fac => {
      if (fac.abonos && fac.abonos.length > 0) {
        fac.abonos.forEach(ab => {
          if (ab.es_de_odc || ab.odc_id || ab.numero_odc) return;
          const abId = ab.abono_id ? String(ab.abono_id) : null;
          const key = `ab_fac_${abId || `${fac.doc_numero}_${ab.fecha}_${ab.monto}`}`;
          const sig = buildSignature(ab.referencia, ab.monto, ab.fecha || fac.fecha_compra);
          if (!seenKeys.has(key) && (!abId || !seenAbonoIds.has(abId)) && (!sig || !seenSignatures.has(sig))) {
            seenKeys.add(key);
            if (abId) seenAbonoIds.add(abId);
            if (sig) seenSignatures.add(sig);
            list.push({
              id: key,
              abono_id: ab.abono_id,
              tipo_documento: 'FACTURA',
              numero_documento: fac.doc_numero,
              proveedor_nombre: fac.proveedor_nombre || ab.proveedor_nombre || 'Desconocido',
              modalidad: fac.es_credito ? 'CREDITO' : 'CONTADO',
              monto: Number(ab.monto) || 0,
              banco_nombre: ab.banco_nombre || ab.banco || 'Banco Origen',
              referencia: ab.referencia || 'N/A',
              usuario_nombre: ab.usuario_nombre || fac.comprador || fac.usuario_compra || 'Compras / Finanzas',
              fecha: ab.fecha || fac.fecha_compra || new Date().toISOString(),
              timestamp: new Date(ab.fecha || fac.fecha_compra || 0).getTime(),
              estatus_badge: fac.saldo_pendiente <= 0.01 ? 'LIQUIDADO' : 'ABONO',
              url_soporte: ab.url || (ab.urls && ab.urls[0]?.url) || null,
              urls_soporte: ab.urls || (ab.url ? [{ url: ab.url, name: ab.name || 'Soporte' }] : []),
              documento_ref: fac,
              es_odc: false
            });
          }
        });
      } else if (fac.estatus === 'PAGADO' || fac.saldo_pendiente <= 0.01) {
        // Factura pagada directamente sin desglose de abonos previos
        const key = `leg_fac_${fac.key}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          list.push({
            id: key,
            abono_id: null,
            tipo_documento: 'FACTURA',
            numero_documento: fac.doc_numero,
            proveedor_nombre: fac.proveedor_nombre || 'Desconocido',
            modalidad: fac.es_credito ? 'CREDITO' : 'CONTADO',
            monto: Number(fac.total_factura) || 0,
            banco_nombre: 'Banco Empresa',
            referencia: fac.orden_pago_ref || 'PAGO DIRECTO',
            usuario_nombre: fac.comprador || fac.usuario_compra || 'Compras / Finanzas',
            fecha: fac.fecha_compra || new Date().toISOString(),
            timestamp: new Date(fac.fecha_compra || 0).getTime(),
            estatus_badge: 'LIQUIDADO',
            url_soporte: null,
            urls_soporte: [],
            documento_ref: fac,
            es_odc: false
          });
        }
      }
    });

    return list;
  }, [facturasAgrupadas, ordenesCompra, reqMapById, requisiciones, abonosGlobales]);

  // Histórico Filtrado y Ordenado Estrictamente por Fecha y Hora de Registro Descendente (Más reciente primero)
  const historialPagosFiltrados = useMemo(() => {
    const q = filtroBusqueda.toLowerCase().trim();

    return historialPagosRealizados
      .filter(pago => {
        const matchesSearch = !q ||
          (pago.numero_documento || '').toLowerCase().includes(q) ||
          (pago.proveedor_nombre || '').toLowerCase().includes(q) ||
          (pago.referencia || '').toLowerCase().includes(q) ||
          (pago.banco_nombre || '').toLowerCase().includes(q) ||
          (pago.usuario_nombre || '').toLowerCase().includes(q);

        const matchesProv = filtroProveedor === 'Todos' ||
          (pago.proveedor_nombre || '').trim().toUpperCase() === filtroProveedor.trim().toUpperCase();

        return matchesSearch && matchesProv;
      })
      .sort((a, b) => b.timestamp - a.timestamp);
  }, [historialPagosRealizados, filtroBusqueda, filtroProveedor]);

  // Consolidado para contadores y vista de Histórico
  const pagadosConsolidados = useMemo(() => {
    return {
      items: historialPagosFiltrados,
      total: historialPagosFiltrados.length,
      montoTotalPagado: historialPagosFiltrados.reduce((sum, p) => sum + (Number(p.monto) || 0), 0)
    };
  }, [historialPagosFiltrados]);

  // Actualizar estatus de pago de una ODC directamente desde CxP
  const cambiarEstatusPagoOdc = async (odcId, nuevoEstatus) => {
    try {
      const { error } = await supabase
        .from('ordenes_compra')
        .update({ 
          estatus_pago: nuevoEstatus, 
          status_pago: nuevoEstatus 
        })
        .eq('id', odcId);

      if (error) throw error;

      toast.success(`Estatus de pago ODC actualizado a: ${nuevoEstatus}`);
      setOrdenesCompra(prev => prev.map(o => String(o.id) === String(odcId) ? { ...o, estatus_pago: nuevoEstatus, status_pago: nuevoEstatus } : o));
    } catch (err) {
      toast.error('Error al actualizar estatus de ODC: ' + err.message);
    }
  };

  // KPI calculations - Separando Facturas Procura de Órdenes de Compra (Crédito y Contado)
  const kpis = useMemo(() => {
    // 1. Facturas de Procura (Aparte)
    let totalFacturas = 0;
    let totalFacturasAbonado = 0;
    let totalFacturasPendiente = 0;
    let emitidos = 0;
    let parciales = 0;
    let pagados = 0;

    facturasAgrupadas.forEach(f => {
      totalFacturas += Number(f.total_factura || 0);
      totalFacturasAbonado += Number(f.total_abonado || 0);
      totalFacturasPendiente += Number(f.saldo_pendiente || 0);

      if (f.estatus === 'EMITIDO') emitidos++;
      else if (f.estatus === 'PAGADO PARCIAL') parciales++;
      else if (f.estatus === 'PAGADO') pagados++;
    });

    // 2. Órdenes de Compra a Crédito
    let totalOdcCreditoGeneral = 0;
    let totalOdcCreditoAbonado = 0;
    let totalOdcCreditoPorPagar = 0;

    odcsCredito.forEach(o => {
      totalOdcCreditoGeneral += Number(o.total_odc ?? o.total_general ?? o.total ?? 0);
      totalOdcCreditoAbonado += Number(o.total_abonado || 0);
      totalOdcCreditoPorPagar += Number(o.saldo_pendiente || 0);
    });

    // 3. Órdenes de Compra a Contado
    let totalOdcContadoGeneral = 0;
    let totalOdcContadoAbonado = 0;
    let totalOdcContadoPorPagar = 0;

    odcsContado.forEach(o => {
      totalOdcContadoGeneral += Number(o.total_odc ?? o.total_general ?? o.total ?? 0);
      totalOdcContadoAbonado += Number(o.total_abonado || 0);
      totalOdcContadoPorPagar += Number(o.saldo_pendiente || 0);
    });

    // 4. Totales Combinados ODC
    const totalOdcGeneral = totalOdcCreditoGeneral + totalOdcContadoGeneral;
    const totalOdcAbonado = totalOdcCreditoAbonado + totalOdcContadoAbonado;
    const totalOdcPendiente = totalOdcCreditoPorPagar + totalOdcContadoPorPagar;

    // 5. Total Pendiente CxP Global
    const totalPendienteGlobal = totalFacturasPendiente + totalOdcCreditoPorPagar + totalOdcContadoPorPagar;
    const totalAbonadoGlobal = totalFacturasAbonado + totalOdcAbonado;

    return { 
      // Facturas Procura
      totalFacturas, 
      totalFacturasAbonado, 
      totalFacturasPendiente, 
      totalPendiente: totalFacturasPendiente, // retrocompatibilidad
      totalAbonado: totalFacturasAbonado, // retrocompatibilidad
      // ODC Crédito
      totalOdcCreditoGeneral,
      totalOdcCreditoAbonado,
      totalOdcCreditoPorPagar,
      totalOdcCreditoMonto: totalOdcCreditoPorPagar,
      // ODC Contado
      totalOdcContadoGeneral,
      totalOdcContadoAbonado,
      totalOdcContadoPorPagar,
      totalOdcContadoMonto: totalOdcContadoPorPagar,
      // ODCs Consolidadas
      totalOdcGeneral,
      totalOdcAbonado,
      totalOdcPendiente,
      // Resumen Global
      totalPendienteGlobal,
      totalAbonadoGlobal,
      // Contadores
      emitidos, 
      parciales, 
      pagados,
      odcsPendientesCount: odcsCreditoPendientes.length + odcsContadoPendientes.length
    };
  }, [facturasAgrupadas, odcsCredito, odcsContado, odcsCreditoPendientes, odcsContadoPendientes]);

  // Prepare and open abono registration modal for Facturas
  const abrirRegistrarAbono = (invoice) => {
    setAbonoForm({
      es_odc: false,
      factura_num: invoice.doc_numero,
      proveedor_nombre: invoice.proveedor_nombre,
      monto: invoice.saldo_pendiente.toFixed(2), // prefill with remaining balance
      referencia: '',
      banco_id: '',
      moneda: '$ / $',
      files: []
    });
    setShowAbonoModal(true);
  };

  // Prepare and open abono registration modal for ODC
  const abrirRegistrarAbonoOdc = (odc) => {
    const totalVal = Number(odc.total_general ?? odc.total ?? 0);
    const abonosExistentes = obtenerAbonosOdc(odc);
    const sumaAbonos = abonosExistentes.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
    const saldoPend = Math.max(0, totalVal - sumaAbonos);

    setAbonoForm({
      es_odc: true,
      odc_id: odc.id,
      numero_odc: odc.numero_odc,
      factura_num: odc.numero_odc,
      proveedor_nombre: odc.proveedor_nombre || 'Proveedor',
      monto: (saldoPend > 0 ? saldoPend : totalVal).toFixed(2),
      referencia: '',
      banco_id: '',
      moneda: odc.moneda === 'BS' ? '$ / BS' : '$ / $',
      files: []
    });
    setShowAbonoModal(true);
  };

  const uploadSoporteUnificado = useCallback(async (fileObj, prefix = 'abono') => {
    const file = fileObj.file;
    if (!file) return { name: fileObj.label || 'Soporte', url: fileObj.url || '' };
    const customLabel = fileObj.label || file.name.split('.')[0] || 'Abono';

    try {
      // Subida a VPS Linux con nomenclatura sanitaria
      const uploadRes = await subirArchivoAVps(file, {
        requisicionId: prefix || 'ODC',
        nroFactura: 'ABONO',
        nombreArticulo: customLabel
      });

      return {
        name: customLabel,
        url: uploadRes.url
      };
    } catch (storageErr) {
      console.warn('VPS upload no disponible, usando fallback base64:', storageErr.message);
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve({
          name: customLabel,
          url: reader.result
        });
      };
      reader.readAsDataURL(file);
    });
  }, []);

  const handleConfirmAbono = async () => {
    const montoNum = Number(abonoForm.monto);
    if (!abonoForm.referencia.trim()) {
      toast.error('El número de referencia es obligatorio.');
      return;
    }
    if (isNaN(montoNum) || montoNum <= 0) {
      toast.error('El monto del abono debe ser mayor a cero.');
      return;
    }
    if (!abonoForm.banco_id) {
      toast.error('Debe seleccionar un banco de origen.');
      return;
    }
    if (!abonoForm.files || abonoForm.files.length === 0) {
      toast.error('Debe adjuntar al menos un soporte de transferencia.');
      return;
    }

    setSubiendoAbono(true);
    try {
      // 1. Upload all transfer proofs with fast compression & fallback
      const uploadPromises = abonoForm.files.map(fileObj => uploadSoporteUnificado(fileObj, 'abono'));
      const uploadedFiles = await Promise.all(uploadPromises);

      // 2. Build abono object
      const abonoId = `ab_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const bancoNombre = bancos.find(b => b.id === abonoForm.banco_id)?.nombre || 'Desconocido';
      const targetOdcFound = abonoForm.es_odc ? ordenesCompra.find(o => String(o.id) === String(abonoForm.odc_id)) : null;
      const targetInvoiceFound = !abonoForm.es_odc ? facturasAgrupadas.find(f => f.doc_numero?.trim().toUpperCase() === abonoForm.factura_num?.trim().toUpperCase()) : null;
      const usuarioActualNombre = currentUser ? `${currentUser.nombre} ${currentUser.apellido}`.trim() : 'Finanzas';

      const nuevoAbono = {
        abono_id: abonoId,
        url: uploadedFiles[0]?.url || null,
        urls: uploadedFiles,
        name: uploadedFiles.map(f => f.name).join(', '),
        tipo: 'abono',
        monto: montoNum,
        fecha: new Date().toISOString(),
        banco_id: abonoForm.banco_id,
        banco_nombre: bancoNombre,
        moneda: abonoForm.moneda,
        referencia: abonoForm.referencia.trim(),
        factura_num: abonoForm.factura_num.trim(),
        proveedor_nombre: (abonoForm.proveedor_nombre || targetOdcFound?.proveedor_nombre || targetInvoiceFound?.proveedor_nombre || '').trim(),
        tipo_pago: abonoForm.es_odc ? (targetOdcFound?.tipo_pago || 'CONTADO') : (targetInvoiceFound?.es_credito ? 'CREDITO' : 'CONTADO'),
        estatus: 'PAGADO',
        usuario_nombre: usuarioActualNombre
      };

      // Si es un abono/pago de ODC
      if (abonoForm.es_odc) {
        const targetOdc = targetOdcFound || ordenesCompra.find(o => String(o.id) === String(abonoForm.odc_id));
        if (!targetOdc) throw new Error('No se encontró la Órden de Compra a abonar.');

        nuevoAbono.odc_id = targetOdc.id;
        nuevoAbono.numero_odc = targetOdc.numero_odc;
        nuevoAbono.factura_num = targetOdc.numero_odc || abonoForm.factura_num;

        const abonosExistentes = obtenerAbonosOdc(targetOdc, requisiciones, abonosGlobales);
        const nuevosAbonos = [...abonosExistentes, nuevoAbono];
        const sumaTotalAbonos = nuevosAbonos.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const totalOdcVal = Number(targetOdc.total_general ?? targetOdc.total ?? 0);
        const saldoRemanente = totalOdcVal - sumaTotalAbonos;

        const estatusFinal = saldoRemanente <= 0.01 ? 'PAGADO' : 'PAGADO PARCIAL';
        nuevoAbono.estatus = estatusFinal;
        nuevoAbono.tipo_pago = targetOdc.tipo_pago || 'CONTADO';
        nuevoAbono.proveedor_nombre = targetOdc.proveedor_nombre || nuevoAbono.proveedor_nombre;

        // Persistir inmediatamente en localStorage
        localStorage.setItem(`odc_abonos_${targetOdc.id}`, JSON.stringify(nuevosAbonos));
        if (targetOdc.numero_odc) {
          localStorage.setItem(`odc_abonos_${targetOdc.numero_odc}`, JSON.stringify(nuevosAbonos));
        }

        // Actualización optimista inmediata en memoria de ODC
        setOrdenesCompra(prev => prev.map(o => {
          if (String(o.id) === String(targetOdc.id)) {
            return {
              ...o,
              estatus_pago: estatusFinal,
              status_pago: estatusFinal,
              detalles_pago: nuevosAbonos,
              datos_pago: nuevosAbonos,
              banco_destino: bancoNombre,
              orden_pago_ref: abonoForm.referencia.trim()
            };
          }
          return o;
        }));

        if (showOdcPreviewModal && odcPreviewSeleccionada && String(odcPreviewSeleccionada.id) === String(targetOdc.id)) {
          setOdcPreviewSeleccionada(prev => ({
            ...prev,
            estatus_pago: estatusFinal,
            status_pago: estatusFinal,
            detalles_pago: nuevosAbonos,
            datos_pago: nuevosAbonos,
            banco_destino: bancoNombre,
            orden_pago_ref: abonoForm.referencia.trim()
          }));
        }

        setShowAbonoModal(false);
        setSubiendoAbono(false);
        toast.success(`Pago de $ ${montoNum.toLocaleString('de-DE', { minimumFractionDigits: 2 })} registrado exitosamente para la ODC ${targetOdc.numero_odc}`);

        // Sincronizar en segundo plano con Supabase (únicamente en ordenes_compra para no duplicar en facturas de requisición)
        const payloadOdcUpdate = {
          estatus_pago: estatusFinal,
          status_pago: estatusFinal,
          detalles_pago: nuevosAbonos,
          datos_pago: nuevosAbonos,
          banco_destino: bancoNombre,
          orden_pago_ref: abonoForm.referencia.trim()
        };

        safeSupabaseUpdate(supabase, 'ordenes_compra', payloadOdcUpdate, 'id', targetOdc.id)
          .catch(err => console.warn('safeSupabaseUpdate ODC background error:', err));

        return;
      }

      // 3. Find parent requisitions sharing this invoice
      const normalizarDoc = (str) => String(str || '').trim().toUpperCase().replace(/^0+/, '').replace(/[^\w]/g, '');
      const normalizarTexto = (str) => String(str || '').trim().toUpperCase().replace(/[.,/#!$%^&*;:{}=\-_`~()]/g, '').replace(/\s+/g, ' ');

      const targetInvoice = facturasAgrupadas.find(f => {
        const docMatches = normalizarDoc(f.doc_numero) === normalizarDoc(abonoForm.factura_num) ||
                           f.doc_numero.trim().toUpperCase() === abonoForm.factura_num.trim().toUpperCase();
        const provMatches = normalizarTexto(f.proveedor_nombre) === normalizarTexto(abonoForm.proveedor_nombre) ||
                            sonProveedoresCoincidentes({ razon_social: f.proveedor_nombre, id: f.proveedor_id }, { razon_social: abonoForm.proveedor_nombre });
        return docMatches && provMatches;
      }) || facturasAgrupadas.find(f => normalizarDoc(f.doc_numero) === normalizarDoc(abonoForm.factura_num));

      if (!targetInvoice) throw new Error('No se encontró la factura a abonar.');

      const reqIds = Array.from(targetInvoice.requisiciones_asociadas);

      // 4. Update each requisition concurrently
      const promises = reqIds.map(async (reqId) => {
        // Fetch current facturas_url and items to avoid overriding concurrent changes
        const { data } = await supabase
          .from('requisiciones')
          .select('facturas_url, items')
          .eq('id', reqId)
          .single();

        const currentUrls = parsearFacturaUrls(data?.facturas_url || []);
        const updatedUrls = [...currentUrls, nuevoAbono];

        // Parsear items y marcar a 'pagado' si la factura queda totalmente liquidada
        const currentItems = parsearItems(data?.items || []);
        let huboCambios = false;

        const updatedItems = currentItems.map(item => {
          if (item.estado_item === 'pagado') return item;

          let itemFactura = (item.factura_num || '').trim().toUpperCase();
          let itemProveedor = (item.proveedor || '').trim().toUpperCase();

          if (!itemFactura || !itemProveedor) {
            const comprasValidas = (item.historial_compras || []).filter(
              h => h && h.tipo !== 'JUSTIFICACION' && h.tipo !== 'ANULACION' && h.tipo !== 'DIRECTRIZ'
            );
            const ultimaCompra = comprasValidas[comprasValidas.length - 1];
            if (ultimaCompra) {
              itemFactura = (ultimaCompra.doc_numero || '').trim().toUpperCase();
              itemProveedor = (ultimaCompra.proveedor_nombre || '').trim().toUpperCase();
            }
          }

          if (
            itemFactura === abonoForm.factura_num.trim().toUpperCase() &&
            itemProveedor === abonoForm.proveedor_nombre.trim().toUpperCase()
          ) {
            const totalFactura = targetInvoice.total_factura;
            const totalAbonadoPrevio = targetInvoice.total_abonado;
            const nuevoTotalAbonado = totalAbonadoPrevio + montoNum;

            if (nuevoTotalAbonado >= totalFactura - 0.01) {
              huboCambios = true;
              return { ...item, estado_item: 'pagado' };
            }
          }
          return item;
        });

        const updatePayload = { facturas_url: updatedUrls };
        if (huboCambios) {
          updatePayload.items = updatedItems;
        }

        const { error: updateError } = await supabase
          .from('requisiciones')
          .update(updatePayload)
          .eq('id', reqId);

        if (updateError) throw updateError;
      });

      await Promise.all(promises);

      toast.success('Abono registrado con éxito.');
      setShowAbonoModal(false);
      
      // Auto-update selected invoice display if it is open
      if (invoiceSeleccionada && invoiceSeleccionada.doc_numero === abonoForm.factura_num && invoiceSeleccionada.proveedor_nombre === abonoForm.proveedor_nombre) {
        setInvoiceSeleccionada(prev => {
          if (!prev) return null;
          const updatedAbonos = [...prev.abonos, nuevoAbono];
          const newTotalAbonado = prev.total_abonado + montoNum;
          const newSaldo = Math.max(0, prev.total_factura - newTotalAbonado);
          return {
            ...prev,
            abonos: updatedAbonos,
            total_abonado: newTotalAbonado,
            saldo_pendiente: newSaldo,
            estatus: newSaldo <= 0.01 ? 'PAGADO' : 'PAGADO PARCIAL'
          };
        });
      }

      await fetchData();
    } catch (err) {
      console.error('Error al registrar abono:', err.message);
      toast.error('Error al guardar abono: ' + err.message);
    } finally {
      setSubiendoAbono(false);
    }
  };

  // Allow administrators to delete an abono
  const handleEliminarAbono = async (abonoId) => {
    if (!esAdmin) {
      toast.error('No tiene privilegios para eliminar registros de abonos.');
      return;
    }

    if (!window.confirm('¿Está seguro de anular este abono? El saldo se restaurará.')) {
      return;
    }

    setLoading(true);
    try {
      // 1. Check if this abono belongs to an ODC
      const odcWithAbono = ordenesCompra.find(o => {
        const abonos = obtenerAbonosOdc(o);
        return abonos.some(a => a.abono_id === abonoId);
      });

      if (odcWithAbono) {
        const abonos = obtenerAbonosOdc(odcWithAbono);
        const filteredAbonos = abonos.filter(a => a.abono_id !== abonoId);
        const sumaTotalAbonos = filteredAbonos.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const totalOdcVal = Number(odcWithAbono.total_general ?? odcWithAbono.total ?? 0);
        const saldoRemanente = totalOdcVal - sumaTotalAbonos;
        const estatusFinal = sumaTotalAbonos <= 0 ? 'PENDIENTE' : (saldoRemanente <= 0.01 ? 'PAGADO' : 'PAGADO PARCIAL');

        localStorage.setItem(`odc_abonos_${odcWithAbono.id}`, JSON.stringify(filteredAbonos));
        if (odcWithAbono.numero_odc) {
          localStorage.setItem(`odc_abonos_${odcWithAbono.numero_odc}`, JSON.stringify(filteredAbonos));
        }

        const payloadOdc = {
          estatus_pago: estatusFinal,
          status_pago: estatusFinal,
          detalles_pago: filteredAbonos,
          datos_pago: filteredAbonos
        };

        const { error: errOdcDel } = await safeSupabaseUpdate(supabase, 'ordenes_compra', payloadOdc, 'id', odcWithAbono.id);
        if (errOdcDel) console.warn('safeSupabaseUpdate error en eliminación:', errOdcDel);

        setOrdenesCompra(prev => prev.map(o => {
          if (String(o.id) === String(odcWithAbono.id)) {
            return {
              ...o,
              estatus_pago: estatusFinal,
              status_pago: estatusFinal,
              detalles_pago: filteredAbonos,
              datos_pago: filteredAbonos
            };
          }
          return o;
        }));

        if (showOdcPreviewModal && odcPreviewSeleccionada && String(odcPreviewSeleccionada.id) === String(odcWithAbono.id)) {
          setOdcPreviewSeleccionada(prev => ({
            ...prev,
            estatus_pago: estatusFinal,
            status_pago: estatusFinal,
            detalles_pago: filteredAbonos,
            datos_pago: filteredAbonos
          }));
        }

        toast.success('Pago de la Órden de Compra anulado con éxito.');
        setLoading(false);
        return;
      }

      // 2. Otherwise find requisitions associated with this invoice (which have this abono in facturas_url)
      const reqsWithAbono = requisiciones.filter(req => {
        const docs = parsearFacturaUrls(req.facturas_url);
        return docs.some(d => d.abono_id === abonoId);
      });

      const promises = reqsWithAbono.map(async (req) => {
        const { data } = await supabase
          .from('requisiciones')
          .select('facturas_url, items')
          .eq('id', req.id)
          .single();

        const docs = parsearFacturaUrls(data?.facturas_url || []);
        const filteredDocs = docs.filter(d => d.abono_id !== abonoId);

        const abonoAEliminar = docs.find(d => d.abono_id === abonoId);
        const docNum = abonoAEliminar?.factura_num;
        const provNombre = abonoAEliminar?.proveedor_nombre;

        const currentItems = parsearItems(data?.items || []);
        let huboCambios = false;

        const updatedItems = currentItems.map(item => {
          if (
            item.estado_item === 'pagado' &&
            docNum && provNombre &&
            (item.factura_num || '').trim().toUpperCase() === docNum.trim().toUpperCase() &&
            (item.proveedor || '').trim().toUpperCase() === provNombre.trim().toUpperCase()
          ) {
            huboCambios = true;
            return { ...item, estado_item: 'comprado' };
          }
          return item;
        });

        const updatePayload = { facturas_url: filteredDocs };
        if (huboCambios) {
          updatePayload.items = updatedItems;
        }

        const { error } = await supabase
          .from('requisiciones')
          .update(updatePayload)
          .eq('id', req.id);

        if (error) throw error;
      });

      await Promise.all(promises);

      toast.success('Abono anulado con éxito.');
      
      // Auto-update selected invoice display if open
      if (invoiceSeleccionada) {
        setInvoiceSeleccionada(prev => {
          if (!prev) return null;
          const deletedAbono = prev.abonos.find(ab => ab.abono_id === abonoId);
          const updatedAbonos = prev.abonos.filter(ab => ab.abono_id !== abonoId);
          const newTotalAbonado = Math.max(0, prev.total_abonado - (deletedAbono?.monto || 0));
          const newSaldo = prev.total_factura - newTotalAbonado;
          return {
            ...prev,
            abonos: updatedAbonos,
            total_abonado: newTotalAbonado,
            saldo_pendiente: newSaldo,
            estatus: newTotalAbonado === 0 ? 'EMITIDO' : (newSaldo <= 0.01 ? 'PAGADO' : 'PAGADO PARCIAL')
          };
        });
      }

      await fetchData();
    } catch (err) {
      console.error('Error al anular abono:', err.message);
      toast.error('Error al anular abono: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  // --- REPORTE EXCEL DE DEUDAS PENDIENTES Y ÓRDENES DE CRÉDITO POR PROVEEDOR ---
  const exportarReporteCreditoYDeudas = async () => {
    try {
      setExportandoReporte(true);
      toast.loading('Generando reporte Excel de deudas pendientes por proveedor...', { id: 'rep-deuda' });

      // Seleccionar órdenes pendientes de pago (Crédito y Contado aprobadas para CxP)
      const odcsCreditoPends = odcsCredito.filter(o => {
        const st = (o.estatus_pago || o.status_pago || 'PENDIENTE').toUpperCase();
        return st !== 'PAGADO';
      });

      const odcsContadoPends = odcsContado.filter(o => {
        const st = (o.estatus_pago || o.status_pago || 'PENDIENTE').toUpperCase();
        return st !== 'PAGADO';
      });

      // Si el usuario aplicó búsqueda o filtro de proveedor específico en pantalla, priorizarlo
      let todasPendientes = [...odcsCreditoPends, ...odcsContadoPends];
      if (filtroProveedor !== 'Todos') {
        todasPendientes = todasPendientes.filter(o => (o.proveedor_nombre || '').trim().toUpperCase() === filtroProveedor.trim().toUpperCase());
      }
      if (filtroBusqueda.trim()) {
        const q = filtroBusqueda.toLowerCase().trim();
        todasPendientes = todasPendientes.filter(o =>
          (o.numero_odc || '').toLowerCase().includes(q) ||
          (o.proveedor_nombre || '').toLowerCase().includes(q) ||
          (o.requisicion_correlativo || '').toLowerCase().includes(q) ||
          (o.centro_costo || '').toLowerCase().includes(q)
        );
      }

      if (todasPendientes.length === 0) {
        toast.dismiss('rep-deuda');
        toast.error('No se encontraron órdenes de compra pendientes con los filtros actuales.');
        setExportandoReporte(false);
        return;
      }

      // Helper para calcular info de vencimiento y plazos
      const getInfoVencimiento = (odc) => {
        const tipo = (odc.tipo_pago || 'CONTADO').toUpperCase();
        if (tipo !== 'CREDITO') {
          return {
            tipoPago: 'CONTADO',
            diasCredito: 0,
            fechaVencimiento: 'Inmediato (Contado)',
            diasRestantesTexto: 'Contado Inmediato',
            estadoAlerta: 'Contado',
            diffDays: 999
          };
        }

        let diasCred = Number(odc.dias_credito) || 0;
        if (diasCred === 0 && odc.proveedor_id) {
          const p = provMapById[String(odc.proveedor_id)];
          if (p && Number(p.dias_credito) > 0) diasCred = Number(p.dias_credito);
        }

        let fVencDate = null;
        let fechaVencStr = odc.fecha_vencimiento_credito || odc.fecha_vencimiento_pago;

        if (fechaVencStr) {
          fVencDate = new Date(fechaVencStr + (fechaVencStr.length <= 10 ? 'T12:00:00' : ''));
        } else if (odc.fecha_emision && diasCred > 0) {
          const d = new Date(odc.fecha_emision + (odc.fecha_emision.length <= 10 ? 'T12:00:00' : ''));
          if (!isNaN(d.getTime())) {
            d.setDate(d.getDate() + diasCred);
            fVencDate = d;
          }
        }

        if (!fVencDate || isNaN(fVencDate.getTime())) {
          return {
            tipoPago: 'CRÉDITO',
            diasCredito: diasCred,
            fechaVencimiento: 'No especificada',
            diasRestantesTexto: diasCred > 0 ? `${diasCred} días pactados` : 'Crédito acordado',
            estadoAlerta: 'En Plazo',
            diffDays: 999
          };
        }

        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);
        const fComp = new Date(fVencDate);
        fComp.setHours(0, 0, 0, 0);

        const diffTime = fComp.getTime() - hoy.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        const fVencFmt = fComp.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });

        if (diffDays < 0) {
          const diasMora = Math.abs(diffDays);
          return {
            tipoPago: 'CRÉDITO',
            diasCredito: diasCred,
            fechaVencimiento: fVencFmt,
            diasRestantesTexto: `🔴 Vencido (${diasMora}d mora)`,
            estadoAlerta: diasMora > 15 ? 'Mora Crítica' : 'Vencido',
            diffDays
          };
        } else if (diffDays === 0) {
          return {
            tipoPago: 'CRÉDITO',
            diasCredito: diasCred,
            fechaVencimiento: fVencFmt,
            diasRestantesTexto: `🟡 Vence hoy (0d)`,
            estadoAlerta: 'Vence Hoy',
            diffDays
          };
        } else if (diffDays <= 5) {
          return {
            tipoPago: 'CRÉDITO',
            diasCredito: diasCred,
            fechaVencimiento: fVencFmt,
            diasRestantesTexto: `🟡 Faltan ${diffDays} días (Por vencer)`,
            estadoAlerta: 'Por Vencer',
            diffDays
          };
        } else {
          return {
            tipoPago: 'CRÉDITO',
            diasCredito: diasCred,
            fechaVencimiento: fVencFmt,
            diasRestantesTexto: `🟢 Faltan ${diffDays} días (En plazo)`,
            estadoAlerta: 'En Plazo',
            diffDays
          };
        }
      };

      const getMonedaTexto = (m) => {
        const raw = String(m || '$/$').trim().toUpperCase();
        if (raw.includes('BS') || raw.includes('VES')) {
          return 'Bs (Bolívares)';
        }
        return '$ (Dólares)';
      };

      // Mapear cada ODC con toda su información
      const itemsProcesados = todasPendientes.map(odc => {
        const abonos = obtenerAbonosOdc(odc);
        const totalAbonado = abonos.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const totalOdc = Number(odc.total_general ?? odc.total ?? 0);
        const saldoPendiente = Math.max(0, totalOdc - totalAbonado);
        const vencInfo = getInfoVencimiento(odc);
        const provObj = provMapById[String(odc.proveedor_id)] || provMapById[String(odc.proveedor_nombre || '').toUpperCase()];
        const rifProv = odc.proveedor_rif || provObj?.rif || 'N/A';
        const razonSocial = odc.proveedor_nombre || provObj?.razon_social || 'Proveedor no especificado';
        const prioridadNivel = Number(odc.prioridad_pago) === 1 ? 'Nivel 1 (Emergencia)' : 'Nivel 2 (Normal)';
        const monedaTexto = getMonedaTexto(odc.moneda);
        const tieneAbonoTexto = totalAbonado > 0.01 ? `SÍ ($ ${totalAbonado.toFixed(2)})` : 'NO (Sin abonos)';

        let fechaEmisionFmt = 'N/A';
        if (odc.fecha_emision) {
          try {
            const d = new Date(odc.fecha_emision + (odc.fecha_emision.length <= 10 ? 'T12:00:00' : ''));
            if (!isNaN(d.getTime())) {
              fechaEmisionFmt = d.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' });
            }
          } catch {
            // fallback
          }
        }

        const estatusPago = saldoPendiente <= 0.01 ? 'PAGADO' : (totalAbonado > 0.01 ? 'PAGADO PARCIAL' : 'PENDIENTE');

        const abonosDetalleStr = abonos.length > 0
          ? abonos.map(a => `${formatearFechaHora(a.fecha).fecha}: $${Number(a.monto || 0).toFixed(2)} (Ref: ${a.referencia || 'S/R'})`).join(' | ')
          : 'Sin abonos registrados';

        return {
          odc,
          proveedor_nombre: razonSocial,
          proveedor_rif: rifProv,
          numero_odc: odc.numero_odc || 'S/N',
          requisicion_correlativo: odc.requisicion_correlativo || 'N/A',
          centro_costo: odc.centro_costo || 'General',
          fecha_emision_fmt: fechaEmisionFmt,
          tipo_pago: vencInfo.tipoPago,
          dias_credito: vencInfo.diasCredito,
          fecha_vencimiento_fmt: vencInfo.fechaVencimiento,
          dias_restantes_texto: vencInfo.diasRestantesTexto,
          estado_alerta: vencInfo.estadoAlerta,
          diff_days: vencInfo.diffDays,
          prioridad_nivel: prioridadNivel,
          es_prioridad_1: Number(odc.prioridad_pago) === 1,
          moneda_texto: monedaTexto,
          total_odc: totalOdc,
          total_abonado: totalAbonado,
          saldo_pendiente: saldoPendiente,
          tiene_abono_texto: tieneAbonoTexto,
          estatus_pago: estatusPago,
          abonos_detalle_str: abonosDetalleStr
        };
      });

      // Ordenar detalle: Nivel 1 primero, luego créditos por vencimiento, luego contados
      itemsProcesados.sort((a, b) => {
        if (a.es_prioridad_1 !== b.es_prioridad_1) return a.es_prioridad_1 ? -1 : 1;
        if (a.tipo_pago !== b.tipo_pago) return a.tipo_pago === 'CRÉDITO' ? -1 : 1;
        return a.diff_days - b.diff_days;
      });

      // Agrupar por proveedor para la Hoja de Resumen
      const agrupadoProveedores = {};
      itemsProcesados.forEach(it => {
        const key = it.proveedor_nombre.trim().toUpperCase();
        if (!agrupadoProveedores[key]) {
          agrupadoProveedores[key] = {
            proveedor_nombre: it.proveedor_nombre,
            proveedor_rif: it.proveedor_rif,
            odcs_credito_count: 0,
            odcs_contado_count: 0,
            total_credito_monto: 0,
            total_contado_monto: 0,
            total_facturado: 0,
            total_abonado: 0,
            saldo_pendiente: 0,
            tiene_vencidos: false,
            tiene_por_vencer: false,
            tiene_nivel_1: false
          };
        }
        const grp = agrupadoProveedores[key];
        if (it.tipo_pago === 'CRÉDITO') {
          grp.odcs_credito_count += 1;
          grp.total_credito_monto += it.total_odc;
        } else {
          grp.odcs_contado_count += 1;
          grp.total_contado_monto += it.total_odc;
        }
        grp.total_facturado += it.total_odc;
        grp.total_abonado += it.total_abonado;
        grp.saldo_pendiente += it.saldo_pendiente;

        if (it.estado_alerta === 'Vencido' || it.estado_alerta === 'Mora Crítica') grp.tiene_vencidos = true;
        if (it.estado_alerta === 'Por Vencer' || it.estado_alerta === 'Vence Hoy') grp.tiene_por_vencer = true;
        if (it.es_prioridad_1) grp.tiene_nivel_1 = true;
      });

      const listaResumenProveedores = Object.values(agrupadoProveedores).sort((a, b) => b.saldo_pendiente - a.saldo_pendiente);

      // Crear Libro de Trabajo Excel
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Total Clean C.A. - Cuentas por Pagar';
      workbook.created = new Date();

      const ahoraFmt = new Date().toLocaleString('es-VE', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: true
      });

      // ==========================================
      // HOJA 1: RESUMEN DEUDAS POR PROVEEDOR
      // ==========================================
      const wsResumen = workbook.addWorksheet('Resumen Deudas por Proveedor', {
        views: [{ showGridLines: true }]
      });

      wsResumen.mergeCells('A1:J1');
      const rTitle = wsResumen.getCell('A1');
      rTitle.value = 'TOTAL CLEAN C.A. - REPORTE CONSOLIDADO DE DEUDAS POR PROVEEDOR';
      rTitle.font = { name: 'Arial Black', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
      rTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      rTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      wsResumen.getRow(1).height = 36;

      wsResumen.mergeCells('A2:J2');
      const rSubTitle = wsResumen.getCell('A2');
      rSubTitle.value = `Cuentas por Pagar | Saldos Pendientes a Crédito y Contado | Generado el: ${ahoraFmt}`;
      rSubTitle.font = { name: 'Arial', size: 9.5, italic: true, color: { argb: 'FFE2E8F0' } };
      rSubTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      rSubTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      wsResumen.getRow(2).height = 24;

      const headersResumen = [
        'PROVEEDOR (RAZÓN SOCIAL)',
        'RIF',
        'ODCs CRÉDITO',
        'ODCs CONTADO',
        'TOTAL CRÉDITO ($)',
        'TOTAL CONTADO ($)',
        'TOTAL COMPRAS ($)',
        'TOTAL ABONADO ($)',
        'SALDO DEUDA ($)',
        'ESTADO DE CRÉDITO / ALERTA'
      ];
      wsResumen.addRow(headersResumen);
      const hRowRes = wsResumen.getRow(3);
      hRowRes.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9.5 };
      hRowRes.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } };
      hRowRes.alignment = { horizontal: 'center', vertical: 'middle' };
      wsResumen.getRow(3).height = 26;

      listaResumenProveedores.forEach((p, idx) => {
        let estadoTxt = '🟢 En Plazo / Al día';
        let estadoColor = 'FF065F46';
        let estadoBg = 'FFD1FAE5';

        if (p.tiene_vencidos) {
          estadoTxt = '🔴 TIENE ÓRDENES VENCIDAS (MORA)';
          estadoColor = 'FF991B1B';
          estadoBg = 'FFFEE2E2';
        } else if (p.tiene_por_vencer) {
          estadoTxt = '🟡 ÓRDENES POR VENCER (≤5d)';
          estadoColor = 'FF854D0E';
          estadoBg = 'FFFEF9C3';
        } else if (p.odcs_credito_count === 0 && p.odcs_contado_count > 0) {
          estadoTxt = '💵 CONTADO PENDIENTE DE PAGO';
          estadoColor = 'FF0369A1';
          estadoBg = 'FFE0F2FE';
        }

        const row = wsResumen.addRow([
          p.proveedor_nombre,
          p.proveedor_rif,
          p.odcs_credito_count,
          p.odcs_contado_count,
          p.total_credito_monto,
          p.total_contado_monto,
          p.total_facturado,
          p.total_abonado,
          p.saldo_pendiente,
          estadoTxt
        ]);

        const bgZebra = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgZebra } };
        row.height = 22;

        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).numFmt = '"$"#,##0.00';
        row.getCell(6).numFmt = '"$"#,##0.00';
        row.getCell(7).numFmt = '"$"#,##0.00';
        row.getCell(8).numFmt = '"$"#,##0.00';
        row.getCell(9).numFmt = '"$"#,##0.00';

        row.getCell(9).font = { bold: true, color: { argb: 'FFDC2626' } };
        row.getCell(10).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(10).font = { bold: true, color: { argb: estadoColor }, size: 9 };
        row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: estadoBg } };

        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
        });
      });

      // Fila de Totales Hoja 1
      const totalCreditoSuma = listaResumenProveedores.reduce((s, p) => s + p.total_credito_monto, 0);
      const totalContadoSuma = listaResumenProveedores.reduce((s, p) => s + p.total_contado_monto, 0);
      const totalFacturadoSuma = listaResumenProveedores.reduce((s, p) => s + p.total_facturado, 0);
      const totalAbonadoSuma = listaResumenProveedores.reduce((s, p) => s + p.total_abonado, 0);
      const totalSaldoDeudaSuma = listaResumenProveedores.reduce((s, p) => s + p.saldo_pendiente, 0);
      const totalOdcCredCount = listaResumenProveedores.reduce((s, p) => s + p.odcs_credito_count, 0);
      const totalOdcContCount = listaResumenProveedores.reduce((s, p) => s + p.odcs_contado_count, 0);

      const totalRowRes = wsResumen.addRow([
        'TOTAL GENERAL DEUDAS CXP:',
        `${listaResumenProveedores.length} Proveedores`,
        totalOdcCredCount,
        totalOdcContCount,
        totalCreditoSuma,
        totalContadoSuma,
        totalFacturadoSuma,
        totalAbonadoSuma,
        totalSaldoDeudaSuma,
        'SALDO TOTAL COMPROMETIDO'
      ]);
      totalRowRes.height = 28;
      totalRowRes.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      totalRowRes.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      totalRowRes.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
      totalRowRes.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      totalRowRes.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
      totalRowRes.getCell(5).numFmt = '"$"#,##0.00';
      totalRowRes.getCell(6).numFmt = '"$"#,##0.00';
      totalRowRes.getCell(7).numFmt = '"$"#,##0.00';
      totalRowRes.getCell(8).numFmt = '"$"#,##0.00';
      totalRowRes.getCell(9).numFmt = '"$"#,##0.00';
      totalRowRes.getCell(9).font = { bold: true, color: { argb: 'FFF87171' }, size: 11 };
      totalRowRes.getCell(10).alignment = { horizontal: 'center', vertical: 'middle' };

      wsResumen.columns = [
        { width: 38 }, // Proveedor
        { width: 16 }, // RIF
        { width: 15 }, // ODCs Crédito
        { width: 15 }, // ODCs Contado
        { width: 18 }, // Total Crédito
        { width: 18 }, // Total Contado
        { width: 20 }, // Total Compras
        { width: 18 }, // Total Abonado
        { width: 22 }, // Saldo Deuda
        { width: 34 }  // Estado Alerta
      ];

      // ==========================================
      // HOJA 2: DETALLE ÓRDENES PENDIENTES
      // ==========================================
      const wsDetalle = workbook.addWorksheet('Detalle Órdenes Pendientes', {
        views: [{ showGridLines: true }]
      });

      wsDetalle.mergeCells('A1:R1');
      const dTitle = wsDetalle.getCell('A1');
      dTitle.value = 'TOTAL CLEAN C.A. - DETALLE DE ÓRDENES DE COMPRA PENDIENTES DE PAGO';
      dTitle.font = { name: 'Arial Black', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
      dTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      dTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      wsDetalle.getRow(1).height = 36;

      wsDetalle.mergeCells('A2:R2');
      const dSubTitle = wsDetalle.getCell('A2');
      dSubTitle.value = `Control Renglón por Renglón: Modalidad (Crédito/Contado), Días Restantes, Prioridad, Moneda ($/Bs) y Abonos Realizados | ${ahoraFmt}`;
      dSubTitle.font = { name: 'Arial', size: 9.5, italic: true, color: { argb: 'FFE2E8F0' } };
      dSubTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      dSubTitle.alignment = { vertical: 'middle', horizontal: 'center' };
      wsDetalle.getRow(2).height = 24;

      const headersDetalle = [
        'PROVEEDOR',
        'RIF',
        'N° ODC',
        'REQUISICIÓN',
        'CENTRO DE COSTO',
        'FECHA EMISIÓN',
        'MODALIDAD',
        'DÍAS PACTADOS',
        'FECHA VENCIMIENTO',
        'DÍAS FALTANTES / PLAZO',
        'PRIORIDAD',
        'MONEDA PAGO',
        'TOTAL ODC ($)',
        'TOTAL ABONADO ($)',
        'SALDO PENDIENTE ($)',
        '¿TIENE ABONO?',
        'ESTATUS PAGO',
        'DETALLE DE ABONOS REGISTRADOS'
      ];
      wsDetalle.addRow(headersDetalle);
      const hRowDet = wsDetalle.getRow(3);
      hRowDet.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 9 };
      hRowDet.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
      hRowDet.alignment = { horizontal: 'center', vertical: 'middle' };
      wsDetalle.getRow(3).height = 26;

      itemsProcesados.forEach((it, idx) => {
        const row = wsDetalle.addRow([
          it.proveedor_nombre,
          it.proveedor_rif,
          it.numero_odc,
          it.requisicion_correlativo,
          it.centro_costo,
          it.fecha_emision_fmt,
          it.tipo_pago,
          it.dias_credito > 0 ? `${it.dias_credito} días` : (it.tipo_pago === 'CONTADO' ? 'Inmediato' : '0 días'),
          it.fecha_vencimiento_fmt,
          it.dias_restantes_texto,
          it.prioridad_nivel,
          it.moneda_texto,
          it.total_odc,
          it.total_abonado,
          it.saldo_pendiente,
          it.tiene_abono_texto,
          it.estatus_pago,
          it.abonos_detalle_str
        ]);

        row.height = 22;

        let bgRow = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
        if (it.estado_alerta === 'Vencido' || it.estado_alerta === 'Mora Crítica') {
          bgRow = 'FFFFF1F2';
        } else if (it.estado_alerta === 'Por Vencer' || it.estado_alerta === 'Vence Hoy') {
          bgRow = 'FFFFFBEB';
        }

        row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgRow } };

        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(7).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(8).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(9).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(10).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(11).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(12).alignment = { horizontal: 'center', vertical: 'middle' };

        row.getCell(13).numFmt = '"$"#,##0.00';
        row.getCell(14).numFmt = '"$"#,##0.00';
        row.getCell(15).numFmt = '"$"#,##0.00';
        row.getCell(15).font = { bold: true, color: { argb: 'FFDC2626' } };

        if (it.es_prioridad_1) {
          row.getCell(11).font = { bold: true, color: { argb: 'FFDC2626' } };
          row.getCell(11).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
        } else {
          row.getCell(11).font = { color: { argb: 'FF475569' } };
        }

        if (it.tipo_pago === 'CRÉDITO') {
          row.getCell(7).font = { bold: true, color: { argb: 'FF0284C7' } };
        } else {
          row.getCell(7).font = { bold: true, color: { argb: 'FF16A34A' } };
        }

        row.getCell(16).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(17).alignment = { horizontal: 'center', vertical: 'middle' };
        if (it.total_abonado > 0.01) {
          row.getCell(16).font = { bold: true, color: { argb: 'FF15803D' } };
          row.getCell(17).font = { bold: true, color: { argb: 'FF92400E' } };
        } else {
          row.getCell(16).font = { color: { argb: 'FF64748B' } };
          row.getCell(17).font = { bold: true, color: { argb: 'FFDC2626' } };
        }

        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
        });
      });

      // Total general detalle
      const totRowDet = wsDetalle.addRow([
        'TOTAL PENDIENTES EN DETALLE:',
        `${itemsProcesados.length} Órdenes`,
        '', '', '', '', '', '', '', '', '', '',
        itemsProcesados.reduce((s, it) => s + it.total_odc, 0),
        itemsProcesados.reduce((s, it) => s + it.total_abonado, 0),
        itemsProcesados.reduce((s, it) => s + it.saldo_pendiente, 0),
        '', '', ''
      ]);
      totRowDet.height = 28;
      totRowDet.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      totRowDet.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
      totRowDet.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
      totRowDet.getCell(13).numFmt = '"$"#,##0.00';
      totRowDet.getCell(14).numFmt = '"$"#,##0.00';
      totRowDet.getCell(15).numFmt = '"$"#,##0.00';
      totRowDet.getCell(15).font = { bold: true, color: { argb: 'FFF87171' }, size: 11 };

      wsDetalle.columns = [
        { width: 34 }, // Proveedor
        { width: 15 }, // RIF
        { width: 16 }, // N° ODC
        { width: 16 }, // Requisición
        { width: 24 }, // Centro de Costo
        { width: 15 }, // Fecha Emisión
        { width: 14 }, // Modalidad
        { width: 15 }, // Días Pactados
        { width: 18 }, // Fecha Vencimiento
        { width: 28 }, // Días Faltantes / Plazo
        { width: 22 }, // Prioridad
        { width: 16 }, // Moneda Pago
        { width: 18 }, // Total ODC
        { width: 18 }, // Total Abonado
        { width: 20 }, // Saldo Pendiente
        { width: 18 }, // Tiene Abono
        { width: 18 }, // Estatus Pago
        { width: 45 }  // Detalle Abonos
      ];

      // Descargar archivo
      const buffer = await workbook.xlsx.writeBuffer();
      const fechaArchivo = new Date().toISOString().split('T')[0];
      saveAs(new Blob([buffer]), `Reporte_Deudas_Pendientes_CxP_${fechaArchivo}.xlsx`);

      toast.dismiss('rep-deuda');
      toast.success('¡Reporte de deudas y órdenes de crédito descargado exitosamente!');
    } catch (err) {
      console.error('Error al exportar reporte de deudas CxP:', err);
      toast.dismiss('rep-deuda');
      toast.error('Error al generar el reporte Excel: ' + err.message);
    } finally {
      setExportandoReporte(false);
    }
  };

  // ============================================================================
  // CARGADOR COMPLETO SIN LÍMITE DE ODCs + ÍTEMS + REQUISICIONES VINCULADAS
  // ============================================================================
  const cargarDatasetCompletoODCs = async () => {
    const fetchAllPaginated = async (tabla, selectCols, orderCol = 'id') => {
      const PAGE_SIZE = 1000;
      const all = [];
      let page = 0;
      while (true) {
        const from = page * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data: chunk, error } = await supabase
          .from(tabla)
          .select(selectCols)
          .order(orderCol, { ascending: true })
          .range(from, to);
        if (error) throw error;
        if (chunk && chunk.length > 0) all.push(...chunk);
        if (!chunk || chunk.length < PAGE_SIZE) break;
        page += 1;
      }
      return all;
    };

    const [todasOdcs, todosItems, todasReqs] = await Promise.all([
      fetchAllPaginated('ordenes_compra', '*', 'id'),
      fetchAllPaginated(
        'ordenes_compra_items',
        'id, orden_compra_id, item_numero, descripcion, cantidad, unidad, precio_unitario, total_fila',
        'id'
      ).catch(() => []),
      fetchAllPaginated(
        'requisiciones',
        'id, correlativo_req, centro_costo, gerencia, justificacion, solicitante, fecha_emision',
        'id'
      ).catch(() => []),
    ]);

    // Indexar requisiciones tanto por id como por correlativo_req
    const reqsById = new Map();
    const reqsByCorrel = new Map();
    todasReqs.forEach(r => {
      if (r.id !== undefined && r.id !== null) reqsById.set(String(r.id).trim(), r);
      const c = String(r.correlativo_req || '').replace(/^REQ-?/i, '').trim().toUpperCase();
      if (c) reqsByCorrel.set(c, r);
    });

    // Agrupar ítems por orden_compra_id
    const itemsByOdcId = new Map();
    todosItems.forEach(it => {
      if (!it.orden_compra_id) return;
      const k = String(it.orden_compra_id);
      if (!itemsByOdcId.has(k)) itemsByOdcId.set(k, []);
      itemsByOdcId.get(k).push(it);
    });

    const parseCorrelativoKey = (numOdc, fallbackId) => {
      const str = String(numOdc || '').trim().toUpperCase();
      const match = str.match(/(\d{2,4})[-/](\d+)$/);
      if (match) {
        const anio = parseInt(match[1], 10);
        const seq = parseInt(match[2], 10);
        return { anio: anio < 100 ? 2000 + anio : anio, seq, raw: str };
      }
      const onlyDigits = str.match(/(\d+)$/);
      return {
        anio: 2026,
        seq: onlyDigits ? parseInt(onlyDigits[1], 10) : (Number(fallbackId) || 9999999),
        raw: str
      };
    };

    const limpiarTextoMotivo = (val) => {
      if (!val) return '';
      const s = String(val).trim();
      if (!s || s === '[]' || s === '{}') return '';
      if (s.startsWith('[')) {
        try {
          const parsed = JSON.parse(s);
          if (Array.isArray(parsed)) {
            return parsed.map(x => (typeof x === 'string' ? x : (x?.text || x?.comentario || ''))).filter(Boolean).join(' | ');
          }
        } catch {
          // ignore
        }
      }
      return s;
    };

    const dataset = [];
    todasOdcs.forEach(o => {
      const stOrden = String(o.estatus_orden || o.estatus || o.status || '').toUpperCase().trim();
      const stPagoRaw = String(o.estatus_pago || o.status_pago || 'PENDIENTE').toUpperCase().trim();
      const stAprob = String(o.estado_aprobacion_precio || o.estatus_aprobacion_compras || '').toLowerCase().trim();
      const tieneRechazoEnComentario =
        typeof o.carlos_comentario_aprobacion === 'string' &&
        o.carlos_comentario_aprobacion.startsWith('[RECHAZADO]:');

      if (
        stOrden === 'ANULADA' ||
        stPagoRaw === 'ANULADA' ||
        stOrden === 'RECHAZADA' ||
        stAprob === 'rechazado' ||
        tieneRechazoEnComentario
      ) {
        return;
      }

      // Buscar requisición vinculada por ID o por correlativo
      const rawReqId = String(o.requisicion_id || '').trim();
      const cleanReq = String(o.numero_req || o.correlativo_req || o.requisicion_correlativo || rawReqId || '')
        .replace(/^REQ-?/i, '')
        .trim()
        .toUpperCase();
      const linkedReq =
        (rawReqId && reqsById.get(rawReqId)) ||
        (cleanReq && reqsByCorrel.get(cleanReq)) ||
        (cleanReq && reqsById.get(cleanReq)) ||
        null;

      const abonos = obtenerAbonosOdc(o, todasReqs, typeof abonosGlobales !== 'undefined' ? abonosGlobales : []);

      const totalVal = Number(o.total_general ?? o.total ?? o.monto_total ?? 0);
      const totalAbonado = abonos.reduce((acc, a) => acc + (Number(a.monto) || 0), 0);
      const saldoPendiente = stPagoRaw === 'PAGADO' ? 0 : Math.max(0, totalVal - totalAbonado);

      let estatusCalculado = stPagoRaw || 'PENDIENTE';
      if (stPagoRaw === 'PAGADO' || (totalVal > 0 && saldoPendiente <= 0.01 && totalAbonado > 0)) {
        estatusCalculado = 'PAGADO';
      } else if (totalAbonado > 0) {
        estatusCalculado = 'PAGADO PARCIAL';
      } else {
        estatusCalculado = 'PENDIENTE';
      }

      const estaPagada = estatusCalculado === 'PAGADO';
      const aprobadaCxp = odcEstaAprobadaParaCxp(o);
      const estadoFlujo = estaPagada
        ? 'Saldada'
        : (aprobadaCxp ? 'Aprobada en CxP' : 'Pendiente Firma / Revisión');

      // Construir resumen breve de ítems/filas de la ODC
      const odcItems = (itemsByOdcId.get(String(o.id)) || [])
        .slice()
        .sort((a, b) => (Number(a.item_numero) || 0) - (Number(b.item_numero) || 0));
      const fallbackItems = odcItems.length === 0 ? parsearItems(o.items || o.renglones || []) : [];
      const listaItems = odcItems.length > 0 ? odcItems : fallbackItems;

      const resumenItems = listaItems.length > 0
        ? listaItems
            .map(it => {
              const cant = Number(it.cantidad ?? it.cant ?? 0);
              const uni = String(it.unidad || it.uni || '').trim();
              const desc = String(it.descripcion || it.desc || '').trim();
              if (!desc) return null;
              return cant > 0 ? `• ${cant}${uni ? ` ${uni}` : ''} - ${desc}` : `• ${desc}`;
            })
            .filter(Boolean)
            .join('\n')
        : '—';

      const motivoOdc =
        limpiarTextoMotivo(o.motivo) ||
        limpiarTextoMotivo(o.justificacion) ||
        limpiarTextoMotivo(o.concepto) ||
        limpiarTextoMotivo(linkedReq?.justificacion) ||
        limpiarTextoMotivo(o.observaciones) ||
        (listaItems[0]?.descripcion ? String(listaItems[0].descripcion).trim() : '—');

      const nroReqFinal =
        linkedReq?.correlativo_req ||
        o.numero_req ||
        o.correlativo_req ||
        o.requisicion_correlativo ||
        (rawReqId && !/^[0-9a-f-]{20,}$/i.test(rawReqId) ? rawReqId : 'Sin Req.');

      const centroCostoFinal =
        o.centro_costo ||
        linkedReq?.centro_costo ||
        o.obra ||
        o.lugar_entrega ||
        '—';

      const gerenciaFinal =
        o.gerencia ||
        o.departamento ||
        linkedReq?.gerencia ||
        '—';

      const refsDetalle = abonos
        .map(a => {
          const fStr = a.fecha ? String(a.fecha).split('T')[0] : '';
          const montoStr = `$${(Number(a.monto) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          return [a.banco_nombre || null, a.referencia ? `Ref: ${a.referencia}` : null, montoStr, fStr || null]
            .filter(Boolean)
            .join(' | ');
        })
        .join(' ; ');

      const ultimaFechaPago = abonos.length > 0
        ? abonos[abonos.length - 1]?.fecha || o.fecha_pago || ''
        : (o.fecha_pago || '');

      dataset.push({
        numero_odc: o.numero_odc || `ODC-${String(o.id).padStart(6, '0')}`,
        fecha_emision: o.fecha_emision || o.created_at || '',
        numero_req: nroReqFinal,
        proveedor: String(o.proveedor_nombre || 'Sin Proveedor').trim(),
        rif: String(o.proveedor_rif || '—').trim(),
        condicion: o.tipo_pago === 'CREDITO' ? 'CRÉDITO' : 'CONTADO',
        centro_costo: centroCostoFinal,
        gerencia: gerenciaFinal,
        motivo: motivoOdc,
        resumen_items: resumenItems,
        cant_items: listaItems.length,
        total: totalVal,
        abonado: estaPagada && totalAbonado === 0 ? totalVal : totalAbonado,
        saldo: saldoPendiente,
        estatus: estatusCalculado,
        esta_pagada: estaPagada,
        estado_flujo: estadoFlujo,
        fecha_ref: estaPagada
          ? (ultimaFechaPago || o.updated_at || o.fecha_emision || '')
          : (o.fecha_vencimiento_credito || o.fecha_vencimiento_pago || ''),
        detalle_pagos: refsDetalle || (o.orden_pago_ref ? `Ref: ${o.orden_pago_ref}` : '—'),
        _sort: parseCorrelativoKey(o.numero_odc, o.id)
      });
    });

    // Ordenar estrictamente por correlativo ascendente
    dataset.sort((a, b) => {
      if (a._sort.anio !== b._sort.anio) return a._sort.anio - b._sort.anio;
      if (a._sort.seq !== b._sort.seq) return a._sort.seq - b._sort.seq;
      return a._sort.raw.localeCompare(b._sort.raw);
    });

    return dataset;
  };

  // Helper: calcula altura dinámica de fila en Excel para que el texto con wrapText nunca se corte
  const calcularAlturaFilaExcel = (celdasConAncho, minHeight = 24, lineHeight = 16.5, padding = 10) => {
    let maxLineas = 1;
    celdasConAncho.forEach(({ text, width }) => {
      if (text === null || text === undefined) return;
      const str = String(text).trim();
      if (!str || str === '—') return;
      // Factor conservador (0.82) porque gran parte de los textos están en MAYÚSCULAS
      const charsPorLinea = Math.max(8, Math.floor((Number(width) || 20) * 0.82));
      let lineasCelda = 0;
      str.split(/\r?\n/).forEach(parrafo => {
        const palabras = parrafo.trim().split(/\s+/).filter(Boolean);
        if (palabras.length === 0) {
          lineasCelda += 1;
          return;
        }
        let anchoActual = 0;
        let lineasParrafo = 1;
        palabras.forEach(pal => {
          if (pal.length > charsPorLinea) {
            if (anchoActual > 0) {
              lineasParrafo += 1;
              anchoActual = 0;
            }
            lineasParrafo += Math.ceil(pal.length / charsPorLinea) - 1;
            anchoActual = pal.length % charsPorLinea || charsPorLinea;
          } else if (anchoActual === 0) {
            anchoActual = pal.length;
          } else if (anchoActual + 1 + pal.length <= charsPorLinea) {
            anchoActual += 1 + pal.length;
          } else {
            lineasParrafo += 1;
            anchoActual = pal.length;
          }
        });
        lineasCelda += lineasParrafo;
      });
      if (lineasCelda > maxLineas) maxLineas = lineasCelda;
    });
    // Límite máximo permitido por Excel es 409 pt
    return Math.min(409, Math.max(minHeight, Math.ceil(maxLineas * lineHeight + padding)));
  };

  // ============================================================================
  // REPORTES EXCEL DE ÓRDENES DE COMPRA (PENDIENTES vs PAGADAS) — DESDE LA 1RA HASTA LA ACTUAL
  // ============================================================================
  const exportarReporteODCPorEstado = async (modo = 'pendientes') => {
    const esPagadas = modo === 'pagadas';
    const toastId = `rep-odc-${modo}`;
    setExportandoReporte(true);
    toast.loading(
      esPagadas
        ? 'Consultando todas las ODC pagadas y sus ítems (sin límite)...'
        : 'Consultando todas las ODC pendientes por pagar y sus ítems (sin límite)...',
      { id: toastId }
    );

    try {
      const dataset = await cargarDatasetCompletoODCs();
      const procesadas = dataset.filter(d => (esPagadas ? d.esta_pagada : !d.esta_pagada));

      if (procesadas.length === 0) {
        toast.dismiss(toastId);
        toast.error(
          esPagadas
            ? 'No se encontraron Órdenes de Compra pagadas.'
            : 'No se encontraron Órdenes de Compra pendientes por pagar.'
        );
        return;
      }

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Total Clean C.A. - Cuentas por Pagar';
      workbook.created = new Date();

      const sheetName = esPagadas ? 'ODC Pagadas' : 'ODC Pendientes por Pagar';
      const ws = workbook.addWorksheet(sheetName);
      const fechaHoy = new Date().toISOString().split('T')[0];

      ws.mergeCells('A1:Q1');
      const titleCell = ws.getCell('A1');
      titleCell.value = esPagadas
        ? 'TOTAL CLEAN, C.A. — REPORTE DE ÓRDENES DE COMPRA PAGADAS / SALDADAS (POR CORRELATIVO)'
        : 'TOTAL CLEAN, C.A. — REPORTE DE ÓRDENES DE COMPRA PENDIENTES POR PAGAR (POR CORRELATIVO)';
      titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: esPagadas ? 'FF0F766E' : 'FFD97706' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 34;

      ws.mergeCells('A2:Q2');
      const subCell = ws.getCell('A2');
      subCell.value = `Cuentas por Pagar | Ordenado de la primera ODC (${procesadas[0].numero_odc}) hasta la actual (${procesadas[procesadas.length - 1].numero_odc}) | Total registros: ${procesadas.length} | Generado: ${fechaHoy}`;
      subCell.font = { name: 'Arial', size: 9.5, italic: true, color: { argb: 'FF334155' } };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      subCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(2).height = 22;

      const headers = [
        'N° ODC',
        'FECHA ODC',
        'N° REQUISICIÓN',
        'PROVEEDOR',
        'RIF',
        'CONDICIÓN',
        'CENTRO DE COSTO',
        'GERENCIA',
        'MOTIVO / CONCEPTO',
        'RESUMEN DE ÍTEMS / FILAS',
        'MONTO TOTAL ($)',
        'TOTAL ABONADO ($)',
        'SALDO PENDIENTE ($)',
        'ESTATUS PAGO',
        'APROBACIÓN / FLUJO',
        esPagadas ? 'FECHA DE PAGO' : 'VENCIMIENTO',
        'DETALLE / REFERENCIAS DE PAGO'
      ];
      ws.addRow(headers);
      const hdrRow = ws.getRow(3);
      hdrRow.height = 26;
      hdrRow.eachCell(cell => {
        cell.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF0F172A' } },
          bottom: { style: 'thin', color: { argb: 'FF0F172A' } },
          left: { style: 'thin', color: { argb: 'FF334155' } },
          right: { style: 'thin', color: { argb: 'FF334155' } }
        };
      });

      let sumTotal = 0;
      let sumAbonado = 0;
      let sumSaldo = 0;

      const parseExcelDate = (val) => {
        if (!val) return '—';
        const iso = String(val).split('T')[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
          return new Date(`${iso}T12:00:00`);
        }
        return String(val);
      };

      procesadas.forEach((item, idx) => {
        sumTotal += item.total;
        sumAbonado += item.abonado;
        sumSaldo += item.saldo;

        const fechaEm = parseExcelDate(item.fecha_emision);
        const fechaRef = parseExcelDate(item.fecha_ref);

        const row = ws.addRow([
          item.numero_odc,
          fechaEm,
          item.numero_req,
          item.proveedor,
          item.rif,
          item.condicion,
          item.centro_costo,
          item.gerencia,
          item.motivo,
          item.resumen_items,
          item.total,
          item.abonado,
          item.saldo,
          item.estatus,
          item.estado_flujo,
          fechaRef,
          item.detalle_pagos
        ]);

        row.height = calcularAlturaFilaExcel([
          { text: item.proveedor, width: 32 },
          { text: item.centro_costo, width: 22 },
          { text: item.gerencia, width: 20 },
          { text: item.motivo, width: 44 },
          { text: item.resumen_items, width: 58 },
          { text: item.detalle_pagos, width: 42 }
        ]);
        const zebraFill = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';

        row.eachCell((cell, colNumber) => {
          cell.font = { size: 9.5, color: { argb: 'FF0F172A' }, bold: colNumber === 1 || colNumber === 13 };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
          cell.alignment = { vertical: 'middle' };
        });

        row.getCell(1).numFmt = '@';
        row.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        if (fechaEm instanceof Date) row.getCell(2).numFmt = 'dd/mm/yyyy';
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { wrapText: true, vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(7).alignment = { wrapText: true, vertical: 'middle' };
        row.getCell(8).alignment = { wrapText: true, vertical: 'middle' };
        row.getCell(9).alignment = { wrapText: true, vertical: 'middle' };
        row.getCell(10).alignment = { wrapText: true, vertical: 'middle' };
        row.getCell(11).numFmt = '"$"#,##0.00';
        row.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(12).numFmt = '"$"#,##0.00';
        row.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(13).numFmt = '"$"#,##0.00';
        row.getCell(13).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(13).font = { size: 9.5, bold: true, color: { argb: item.saldo > 0.01 ? 'FFB45309' : 'FF15803D' } };
        row.getCell(14).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(15).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(16).alignment = { horizontal: 'center', vertical: 'middle' };
        if (fechaRef instanceof Date) row.getCell(16).numFmt = 'dd/mm/yyyy';
        row.getCell(17).alignment = { wrapText: true, vertical: 'middle' };
      });

      const totRow = ws.addRow([
        'TOTALES',
        `${procesadas.length} ODCs`,
        '', '', '', '', '', '', '', '',
        sumTotal,
        sumAbonado,
        sumSaldo,
        '', '', '', ''
      ]);
      totRow.height = 26;
      totRow.eachCell((cell) => {
        cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
        cell.alignment = { vertical: 'middle' };
      });
      totRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };
      totRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
      totRow.getCell(11).numFmt = '"$"#,##0.00';
      totRow.getCell(11).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(12).numFmt = '"$"#,##0.00';
      totRow.getCell(12).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(13).numFmt = '"$"#,##0.00';
      totRow.getCell(13).alignment = { horizontal: 'right', vertical: 'middle' };

      ws.columns = [
        { width: 18 }, // N° ODC
        { width: 14 }, // Fecha ODC
        { width: 18 }, // Requisición
        { width: 32 }, // Proveedor
        { width: 15 }, // RIF
        { width: 13 }, // Condición
        { width: 22 }, // Centro de Costo
        { width: 20 }, // Gerencia
        { width: 44 }, // Motivo / Concepto
        { width: 58 }, // Resumen de Ítems / Filas
        { width: 17 }, // Monto Total
        { width: 17 }, // Total Abonado
        { width: 18 }, // Saldo Pendiente
        { width: 16 }, // Estatus Pago
        { width: 22 }, // Aprobación / Flujo
        { width: 15 }, // Fecha Pago / Vencimiento
        { width: 42 }  // Detalle Pagos
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      const nombreArchivo = esPagadas
        ? `ODC_Pagadas_Correlativo_${fechaHoy}.xlsx`
        : `ODC_Pendientes_Por_Pagar_Correlativo_${fechaHoy}.xlsx`;
      saveAs(new Blob([buffer]), nombreArchivo);

      toast.dismiss(toastId);
      toast.success(
        esPagadas
          ? `Excel de ${procesadas.length} ODC pagadas descargado.`
          : `Excel de ${procesadas.length} ODC pendientes por pagar descargado.`
      );
    } catch (err) {
      console.error('Error al exportar reporte ODC por estado:', err);
      toast.dismiss(toastId);
      toast.error('Error al generar el reporte Excel: ' + err.message);
    } finally {
      setExportandoReporte(false);
    }
  };

  // ============================================================================
  // REPORTE EXCEL RESUMEN: DEUDA TOTAL POR PROVEEDOR (CON CANTIDAD DE ODCs)
  // ============================================================================
  const exportarDeudaPorProveedorExcel = async () => {
    const toastId = 'rep-deuda-prov';
    setExportandoReporte(true);
    toast.loading('Calculando deuda consolidada por proveedor (todas las ODC pendientes)...', { id: toastId });

    try {
      const dataset = await cargarDatasetCompletoODCs();
      const pendientes = dataset.filter(d => !d.esta_pagada);

      if (pendientes.length === 0) {
        toast.dismiss(toastId);
        toast.error('No hay Órdenes de Compra pendientes por pagar.');
        return;
      }

      const mapProv = new Map();
      pendientes.forEach(item => {
        const rifClean = String(item.rif || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
        const nomClean = String(item.proveedor || 'SIN PROVEEDOR').trim().toUpperCase();
        const key = rifClean && rifClean.length >= 6 ? rifClean : nomClean;

        if (!mapProv.has(key)) {
          mapProv.set(key, {
            proveedor: item.proveedor,
            rif: item.rif,
            cantidad_odc: 0,
            odcs_credito: 0,
            odcs_contado: 0,
            total_odc: 0,
            total_abonado: 0,
            total_adeudado: 0,
            lista_odcs: [],
            detalle_odcs: []
          });
        }
        const entry = mapProv.get(key);
        entry.cantidad_odc += 1;
        if (item.condicion === 'CRÉDITO') entry.odcs_credito += 1;
        else entry.odcs_contado += 1;
        entry.total_odc += item.total;
        entry.total_abonado += item.abonado;
        entry.total_adeudado += item.saldo;
        entry.lista_odcs.push(item.numero_odc);
        entry.detalle_odcs.push(item);
      });

      const resumen = Array.from(mapProv.values()).sort((a, b) => b.total_adeudado - a.total_adeudado);

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Total Clean C.A. - Cuentas por Pagar';
      workbook.created = new Date();

      const ws = workbook.addWorksheet('Deuda por Proveedor', {
        properties: {
          outlineLevelRow: 1,
          outlineProperties: { summaryBelow: false, summaryRight: false }
        }
      });
      const fechaHoy = new Date().toISOString().split('T')[0];

      ws.mergeCells('A1:I1');
      const titleCell = ws.getCell('A1');
      titleCell.value = 'TOTAL CLEAN, C.A. — DEUDA CONSOLIDADA POR PROVEEDOR (ÓRDENES DE COMPRA PENDIENTES)';
      titleCell.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
      titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(1).height = 34;

      ws.mergeCells('A2:I2');
      const subCell = ws.getCell('A2');
      subCell.value = `Total Proveedores con saldo pendiente: ${resumen.length} | Total ODCs pendientes: ${pendientes.length} | Haz clic en [+] a la izquierda para expandir el detalle de ODCs | Generado: ${fechaHoy}`;
      subCell.font = { name: 'Arial', size: 9.5, italic: true, color: { argb: 'FF334155' } };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
      subCell.alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getRow(2).height = 22;

      const headers = [
        'PROVEEDOR',
        'RIF',
        'CANT. ODC PENDIENTES',
        'ODC CRÉDITO',
        'ODC CONTADO',
        'MONTO TOTAL ODC ($)',
        'TOTAL ABONADO ($)',
        'TOTAL ADEUDADO ($)',
        'CORRELATIVOS DE ODC PENDIENTES (EXPANDIR [+])'
      ];
      ws.addRow(headers);
      const hdrRow = ws.getRow(3);
      hdrRow.height = 32;
      hdrRow.eachCell(cell => {
        cell.font = { bold: true, size: 9.5, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      });

      const fmtFechaCorta = (val) => {
        if (!val) return '—';
        const iso = String(val).split('T')[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
          const [y, m, d] = iso.split('-');
          return `${d}/${m}/${y}`;
        }
        return iso;
      };

      let gCant = 0;
      let gCred = 0;
      let gCont = 0;
      let gTot = 0;
      let gAbon = 0;
      let gDeuda = 0;

      resumen.forEach((p, idx) => {
        gCant += p.cantidad_odc;
        gCred += p.odcs_credito;
        gCont += p.odcs_contado;
        gTot += p.total_odc;
        gAbon += p.total_abonado;
        gDeuda += p.total_adeudado;

        const correlativosPreview =
          p.lista_odcs.length <= 3
            ? p.lista_odcs.join(', ')
            : `${p.lista_odcs.slice(0, 2).join(', ')} ... (+${p.lista_odcs.length - 2} más — clic en [+])`;

        const row = ws.addRow([
          p.proveedor,
          p.rif,
          p.cantidad_odc,
          p.odcs_credito,
          p.odcs_contado,
          p.total_odc,
          p.total_abonado,
          p.total_adeudado,
          correlativosPreview
        ]);
        // Fila compacta y uniforme para priorizar los datos principales
        row.height = 24;
        row.outlineLevel = 0;
        const zebraFill = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
        row.eachCell((cell, col) => {
          cell.font = { size: 9.5, color: { argb: 'FF0F172A' }, bold: col === 1 || col === 3 || col === 8 };
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraFill } };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
          };
          cell.alignment = { vertical: 'middle' };
        });

        row.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
        row.getCell(6).numFmt = '"$"#,##0.00';
        row.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(7).numFmt = '"$"#,##0.00';
        row.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(8).numFmt = '"$"#,##0.00';
        row.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
        row.getCell(8).font = { size: 10, bold: true, color: { argb: 'FFB91C1C' } };
        row.getCell(9).alignment = { wrapText: false, vertical: 'middle' };

        // Filas hijas agrupadas y colapsadas por defecto (el usuario presiona [+] en Excel para ver cada ODC)
        p.detalle_odcs.forEach(odc => {
          const childRow = ws.addRow([
            `   ↳ ${odc.numero_odc}`,
            fmtFechaCorta(odc.fecha_emision),
            odc.numero_req || '—',
            odc.condicion === 'CRÉDITO' ? 'CRÉDITO' : '—',
            odc.condicion === 'CONTADO' ? 'CONTADO' : '—',
            odc.total,
            odc.abonado,
            odc.saldo,
            odc.motivo || '—'
          ]);
          childRow.height = 20;
          childRow.outlineLevel = 1;
          childRow.hidden = true;
          childRow.eachCell(cell => {
            cell.font = { size: 8.5, italic: true, color: { argb: 'FF334155' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
            cell.border = {
              top: { style: 'hair', color: { argb: 'FFCBD5E1' } },
              bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } },
              left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
              right: { style: 'thin', color: { argb: 'FFE2E8F0' } }
            };
            cell.alignment = { vertical: 'middle' };
          });
          childRow.getCell(2).alignment = { horizontal: 'center', vertical: 'middle' };
          childRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
          childRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
          childRow.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
          childRow.getCell(6).numFmt = '"$"#,##0.00';
          childRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
          childRow.getCell(7).numFmt = '"$"#,##0.00';
          childRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
          childRow.getCell(8).numFmt = '"$"#,##0.00';
          childRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };
          childRow.getCell(8).font = { size: 8.5, bold: true, color: { argb: 'FF991B1B' } };
        });
      });

      const totRow = ws.addRow([
        `TOTAL GENERAL (${resumen.length} PROVEEDORES)`,
        '',
        gCant,
        gCred,
        gCont,
        gTot,
        gAbon,
        gDeuda,
        ''
      ]);
      totRow.height = 26;
      totRow.eachCell(cell => {
        cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
        cell.alignment = { vertical: 'middle' };
      });
      totRow.getCell(3).alignment = { horizontal: 'center', vertical: 'middle' };
      totRow.getCell(4).alignment = { horizontal: 'center', vertical: 'middle' };
      totRow.getCell(5).alignment = { horizontal: 'center', vertical: 'middle' };
      totRow.getCell(6).numFmt = '"$"#,##0.00';
      totRow.getCell(6).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(7).numFmt = '"$"#,##0.00';
      totRow.getCell(7).alignment = { horizontal: 'right', vertical: 'middle' };
      totRow.getCell(8).numFmt = '"$"#,##0.00';
      totRow.getCell(8).alignment = { horizontal: 'right', vertical: 'middle' };

      ws.columns = [
        { width: 36 }, // Proveedor
        { width: 16 }, // RIF
        { width: 18 }, // Cant ODC Pendientes
        { width: 14 }, // ODC Crédito
        { width: 14 }, // ODC Contado
        { width: 19 }, // Monto Total ODC
        { width: 18 }, // Total Abonado
        { width: 20 }, // Total Adeudado
        { width: 55 }  // Correlativos
      ];

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer]), `Deuda_Total_Por_Proveedor_${fechaHoy}.xlsx`);

      toast.dismiss(toastId);
      toast.success(`Excel consolidado de ${resumen.length} proveedores (${pendientes.length} ODCs) descargado.`);
    } catch (err) {
      console.error('Error al exportar deuda por proveedor:', err);
      toast.dismiss(toastId);
      toast.error('Error al generar el reporte de proveedores: ' + err.message);
    } finally {
      setExportandoReporte(false);
    }
  };

  return (
    <div className="liquidacion-container">
      {/* HEADER SECTION */}
      <div className="liquidacion-header-section" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div className="liquidacion-title-group">
          <h1>Gestión Cuentas Por Pagar</h1>
          <p>Control de Facturas, Órdenes de Compra y Programación de Pagos</p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <button
            onClick={exportarReporteCreditoYDeudas}
            disabled={exportandoReporte}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              backgroundColor: '#059669',
              color: '#ffffff',
              border: '1.5px solid #047857',
              borderRadius: '11px',
              cursor: exportandoReporte ? 'wait' : 'pointer',
              fontSize: '12.5px',
              fontWeight: '800',
              boxShadow: '0 4px 12px rgba(5, 150, 105, 0.2)',
              transition: 'all 0.15s ease',
              opacity: exportandoReporte ? 0.8 : 1
            }}
            title="Descargar reporte Excel de deudas pendientes por proveedor, plazos de crédito, nivel de prioridad y abonos"
          >
            <FileSpreadsheet size={15} color="#ffffff" />
            <span>{exportandoReporte ? 'Generando...' : 'Reporte Deudas Proveedores'}</span>
          </button>

          <button
            onClick={() => {
              setShowModalBancos(true);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              border: '1.5px solid #cbd5e1',
              borderRadius: '11px',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: '800',
              boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
              transition: 'all 0.15s ease'
            }}
          >
            <Landmark size={15} color="#0284c7" />
            <span>Gestionar Bancos</span>
          </button>

          <button
            onClick={() => {
              setShowModalAsignarFondo(true);
              fetchHistorialFondosCxp();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '9px 16px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: '1.5px solid #0f172a',
              borderRadius: '11px',
              cursor: 'pointer',
              fontSize: '12.5px',
              fontWeight: '800',
              boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
              transition: 'all 0.15s ease'
            }}
          >
            <DollarSign size={15} color="#38bdf8" />
            <span>Asignar Fondo a Compras</span>
          </button>
        </div>
      </div>

      {/* FINANCIAL KPIS - REFINED EXECUTIVE PALETTE */}
      <div className="liquidacion-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '18px' }}>
        {/* KPI 1: TOTAL FACTURAS PROCURA (APARTE) */}
        <div className="liquidacion-kpi-card" style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #0f172a', borderRadius: '16px', padding: '16px 18px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div>
            <span className="liquidacion-kpi-label" style={{ fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Facturas Procura</span>
            <h3 className="liquidacion-kpi-value" style={{ fontSize: '1.4rem', fontWeight: '950', color: '#0f172a', margin: '4px 0 2px 0' }}>$ {(kpis.totalFacturas || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</h3>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
              Por Pagar: <strong style={{ color: '#dc2626' }}>${(kpis.totalFacturasPendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> | Abonado: <strong style={{ color: '#16a34a' }}>${(kpis.totalFacturasAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          <div className="liquidacion-kpi-icon" style={{ backgroundColor: '#f8fafc', color: '#475569', border: '1px solid #e2e8f0', borderRadius: '10px', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <FileText size={19} />
          </div>
        </div>

        {/* KPI 2: TOTAL CRÉDITO ODC POR PAGAR */}
        <div className="liquidacion-kpi-card" style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #0284c7', borderRadius: '16px', padding: '16px 18px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div>
            <span className="liquidacion-kpi-label" style={{ fontSize: '10px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Crédito ODC por Pagar</span>
            <h3 className="liquidacion-kpi-value" style={{ fontSize: '1.4rem', fontWeight: '950', color: '#0284c7', margin: '4px 0 2px 0' }}>$ {(kpis.totalOdcCreditoPorPagar || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</h3>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
              Total: <strong>${(kpis.totalOdcCreditoGeneral || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> | Abonado: <strong style={{ color: '#16a34a' }}>${(kpis.totalOdcCreditoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          <div className="liquidacion-kpi-icon" style={{ backgroundColor: '#f0f9ff', color: '#0284c7', border: '1px solid #bae6fd', borderRadius: '10px', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <CreditCard size={19} />
          </div>
        </div>

        {/* KPI 3: TOTAL CONTADO A PAGAR (ODC) */}
        <div className="liquidacion-kpi-card" style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #059669', borderRadius: '16px', padding: '16px 18px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div>
            <span className="liquidacion-kpi-label" style={{ fontSize: '10px', fontWeight: '800', color: '#059669', textTransform: 'uppercase', letterSpacing: '0.5px' }}>TOTAL CONTADO A PAGAR (ODC)</span>
            <h3 className="liquidacion-kpi-value" style={{ fontSize: '1.4rem', fontWeight: '950', color: '#059669', margin: '4px 0 2px 0' }}>$ {(kpis.totalOdcContadoPorPagar || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</h3>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
              Total: <strong>${(kpis.totalOdcContadoGeneral || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> | Abonado: <strong style={{ color: '#16a34a' }}>${(kpis.totalOdcContadoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          <div className="liquidacion-kpi-icon" style={{ backgroundColor: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', borderRadius: '10px', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <DollarSign size={19} />
          </div>
        </div>

        {/* KPI 4: TOTAL ABONADO ODC */}
        <div className="liquidacion-kpi-card" style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #7c3aed', borderRadius: '16px', padding: '16px 18px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div>
            <span className="liquidacion-kpi-label" style={{ fontSize: '10px', fontWeight: '800', color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Abonado ODC</span>
            <h3 className="liquidacion-kpi-value" style={{ fontSize: '1.4rem', fontWeight: '950', color: '#7c3aed', margin: '4px 0 2px 0' }}>$ {(kpis.totalOdcAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</h3>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
              Crédito: <strong style={{ color: '#0284c7' }}>${(kpis.totalOdcCreditoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> | Contado: <strong style={{ color: '#059669' }}>${(kpis.totalOdcContadoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          <div className="liquidacion-kpi-icon" style={{ backgroundColor: '#f5f3ff', color: '#7c3aed', border: '1px solid #ddd6fe', borderRadius: '10px', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <TrendingUp size={19} />
          </div>
        </div>

        {/* KPI 5: SALDO PENDIENTE CxP TOTAL (GLOBAL) */}
        <div className="liquidacion-kpi-card" style={{ border: '1px solid #e2e8f0', borderTop: '3px solid #dc2626', borderRadius: '16px', padding: '16px 18px', backgroundColor: '#ffffff', boxShadow: '0 1px 3px rgba(0,0,0,0.03)' }}>
          <div>
            <span className="liquidacion-kpi-label" style={{ fontSize: '10px', fontWeight: '800', color: '#dc2626', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Saldo Pendiente CxP Total</span>
            <h3 className="liquidacion-kpi-value" style={{ fontSize: '1.4rem', fontWeight: '950', color: '#dc2626', margin: '4px 0 2px 0' }}>$ {(kpis.totalPendienteGlobal || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</h3>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: '600' }}>
              Facturas: <strong>${(kpis.totalFacturasPendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong> + ODCs: <strong>${(kpis.totalOdcPendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
            </div>
          </div>
          <div className="liquidacion-kpi-icon" style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', borderRadius: '10px', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Clock size={19} />
          </div>
        </div>
      </div>

      {/* SUBTAB NAVIGATION BAR - UNIFIED CORPORATE SLATE/NAVY PALETTE */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', flexWrap: 'wrap' }}>
        {[
          { id: 'todas', icon: '🔍', label: 'Cuentas por Pagar Consolidadas', count: facturasFiltradas.length + odcsCreditoFiltradas.length + odcsContadoFiltradas.length },
          { id: 'retenciones', icon: '⚖️', label: 'Cálculo de Retenciones (IVA e ISLR) y Tasas', count: null },
          { id: 'facturas', icon: '📜', label: 'Facturas de Procura', count: facturasFiltradas.length },
          { id: 'odc_credito', icon: '💳', label: 'Órdenes a Crédito', count: odcsCreditoFiltradas.length },
          { id: 'odc_contado', icon: '💵', label: 'Órdenes a Contado', count: odcsContadoFiltradas.length },
          { id: 'historico', icon: '✅', label: 'Histórico de Pagos Realizados', count: pagadosConsolidados.total }
        ].map(tab => {
          const isActive = subtabCxp === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setSubtabCxp(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: '800',
                fontSize: '0.84rem',
                padding: '9px 16px',
                borderRadius: '10px',
                border: isActive ? '1px solid #0f172a' : '1px solid #cbd5e1',
                backgroundColor: isActive ? '#0f172a' : '#ffffff',
                color: isActive ? '#ffffff' : '#475569',
                cursor: 'pointer',
                boxShadow: isActive ? '0 3px 10px rgba(15, 23, 42, 0.18)' : '0 1px 2px rgba(0,0,0,0.02)',
                transition: 'all 0.15s ease'
              }}
            >
              <span>{tab.icon} {tab.label}</span>
              {tab.count !== null && tab.count !== undefined && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: '900',
                    padding: '2px 7px',
                    borderRadius: '10px',
                    backgroundColor: isActive ? 'rgba(255, 255, 255, 0.2)' : '#f1f5f9',
                    color: isActive ? '#ffffff' : '#334155'
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            onClick={() => exportarReporteODCPorEstado('pendientes')}
            disabled={exportandoReporte}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontWeight: '800',
              fontSize: '0.8rem',
              padding: '9px 13px',
              borderRadius: '10px',
              border: '1px solid #d97706',
              backgroundColor: '#d97706',
              color: '#ffffff',
              cursor: exportandoReporte ? 'wait' : 'pointer',
              boxShadow: '0 3px 10px rgba(217, 119, 6, 0.22)',
              opacity: exportandoReporte ? 0.75 : 1
            }}
            title="Descargar Excel con todas las Órdenes de Compra pendientes por pagar, desde la primera hasta la actual, ordenadas por correlativo"
          >
            <FileSpreadsheet size={15} />
            <span>ODC Pendientes (Excel)</span>
          </button>

          <button
            onClick={() => exportarReporteODCPorEstado('pagadas')}
            disabled={exportandoReporte}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontWeight: '800',
              fontSize: '0.8rem',
              padding: '9px 13px',
              borderRadius: '10px',
              border: '1px solid #0f766e',
              backgroundColor: '#0f766e',
              color: '#ffffff',
              cursor: exportandoReporte ? 'wait' : 'pointer',
              boxShadow: '0 3px 10px rgba(15, 118, 110, 0.22)',
              opacity: exportandoReporte ? 0.75 : 1
            }}
            title="Descargar Excel con todas las Órdenes de Compra pagadas/saldadas, desde la primera hasta la actual, ordenadas por correlativo"
          >
            <FileSpreadsheet size={15} />
            <span>ODC Pagadas (Excel)</span>
          </button>

          <button
            onClick={exportarDeudaPorProveedorExcel}
            disabled={exportandoReporte}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontWeight: '800',
              fontSize: '0.8rem',
              padding: '9px 13px',
              borderRadius: '10px',
              border: '1px solid #1d4ed8',
              backgroundColor: '#1d4ed8',
              color: '#ffffff',
              cursor: exportandoReporte ? 'wait' : 'pointer',
              boxShadow: '0 3px 10px rgba(29, 78, 216, 0.22)',
              opacity: exportandoReporte ? 0.75 : 1
            }}
            title="Descargar Excel consolidado con el total adeudado a cada proveedor y la cantidad de ODC pendientes"
          >
            <FileSpreadsheet size={15} />
            <span>Deuda por Proveedor</span>
          </button>

          <button
            onClick={exportarReporteCreditoYDeudas}
            disabled={exportandoReporte}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              fontWeight: '800',
              fontSize: '0.8rem',
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid #059669',
              backgroundColor: '#059669',
              color: '#ffffff',
              cursor: exportandoReporte ? 'wait' : 'pointer',
              boxShadow: '0 3px 10px rgba(5, 150, 105, 0.25)',
              transition: 'all 0.15s ease',
              opacity: exportandoReporte ? 0.8 : 1
            }}
            title="Descargar reporte Excel de deudas pendientes por proveedor, plazos y semáforos de crédito"
          >
            <FileSpreadsheet size={15} />
            <span>{exportandoReporte ? 'Generando...' : 'Reporte Deudas Excel'}</span>
          </button>
        </div>
      </div>

      {/* FILTER CONTROLS */}
      {subtabCxp !== 'retenciones' && (
      <div className="liquidacion-filters-card">
        <div className="liquidacion-search-wrapper">
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            className="liquidacion-search-input"
            placeholder="Buscar por N° ODC, Factura, Orden de Pago, Ref. Cotización o Proveedor..."
            value={filtroBusqueda}
            onChange={(e) => setFiltroBusqueda(e.target.value)}
          />
        </div>

        <div className="liquidacion-filters-group">
          {/* Filtro Semáforo de Crédito */}
          {(subtabCxp === 'todas' || subtabCxp === 'odc_credito') && (
            <select
              className="liquidacion-select-filter"
              style={{ border: '1.5px solid #f59e0b', backgroundColor: '#fffbeb', fontWeight: '700', color: '#b45309' }}
              value={filtroSemaforo}
              onChange={(e) => setFiltroSemaforo(e.target.value)}
            >
              <option value="Todos">Todos los Plazos</option>
              <option value="En Plazo">🟢 En Plazo</option>
              <option value="Por Vencer">🟡 Por Vencer (≤5d)</option>
              <option value="Vencidos">🔴 Vencidos / En Mora</option>
            </select>
          )}

          {/* Filtro Tipo de Proveedor */}
          <select
            className="liquidacion-select-filter"
            value={filtroTipoProveedor}
            onChange={(e) => setFiltroTipoProveedor(e.target.value)}
          >
            <option value="Todos">Todos los Rubros/Tipos</option>
            {categoriasDeFacturas.map(cat => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>

          {/* Filtro Proveedor */}
          <select
            className="liquidacion-select-filter"
            value={filtroProveedor}
            onChange={(e) => setFiltroProveedor(e.target.value)}
          >
            <option value="Todos">Todos los Proveedores</option>
            {proveedoresDeFacturas.map(prov => (
              <option key={prov} value={prov}>{prov}</option>
            ))}
          </select>

          {/* Filtro Estatus */}
          <select
            className="liquidacion-select-filter"
            value={filtroEstatus}
            onChange={(e) => setFiltroEstatus(e.target.value)}
          >
            <option value="Todos">Todos los Estados</option>
            <option value="EMITIDO">Emitido (Pendiente)</option>
            <option value="PAGADO PARCIAL">Pagado Parcial</option>
            <option value="PAGADO">Pagado</option>
          </select>

          {/* Filtro Prioridad ODC (Nivel 1 / Nivel 2) */}
          {(subtabCxp === 'todas' || subtabCxp === 'odc_credito' || subtabCxp === 'odc_contado') && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#f8fafc', padding: '4px 8px', borderRadius: '10px', border: '1px solid #cbd5e1' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: '800', color: '#475569' }}>Prioridad:</span>
              <button
                type="button"
                onClick={() => setFiltroPrioridadOdc('todas')}
                style={{
                  padding: '4px 8px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: filtroPrioridadOdc === 'todas' ? '#0f172a' : 'transparent',
                  color: filtroPrioridadOdc === 'todas' ? '#fff' : '#64748b'
                }}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setFiltroPrioridadOdc('1')}
                style={{
                  padding: '4px 8px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: filtroPrioridadOdc === '1' ? '#dc2626' : '#fee2e2',
                  color: filtroPrioridadOdc === '1' ? '#fff' : '#991b1b'
                }}
              >
                🔴 Nivel 1 (Máxima)
              </button>
              <button
                type="button"
                onClick={() => setFiltroPrioridadOdc('2')}
                style={{
                  padding: '4px 8px',
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: filtroPrioridadOdc === '2' ? '#2563eb' : '#dbeafe',
                  color: filtroPrioridadOdc === '2' ? '#fff' : '#1e40af'
                }}
              >
                🔵 Nivel 2 (Normal)
              </button>
            </div>
          )}
        </div>
      </div>
      )}

      {/* MAIN DATA TABLES */}
      {(subtabCxp === 'todas' || subtabCxp === 'odc_credito') && (
        <div className="liquidacion-table-wrapper" style={{ marginBottom: '25px' }}>
          <div style={{ padding: '16px 20px', backgroundColor: '#f0f9ff', borderBottom: '1px solid #bae6fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontWeight: '900', color: '#0369a1', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CreditCard size={18} /> Órdenes de Compra a Crédito por Pagar ({odcsCreditoFiltradas.length})
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: '800', color: '#475569', fontSize: '0.82rem' }}>
                Total: <strong>${(kpis.totalOdcCreditoGeneral || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
              </span>
              <span style={{ fontWeight: '800', color: '#16a34a', fontSize: '0.82rem' }}>
                Abonado: <strong>${(kpis.totalOdcCreditoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
              </span>
              <span style={{ fontWeight: '950', color: '#0284c7', fontSize: '0.9rem', backgroundColor: '#e0f2fe', padding: '4px 10px', borderRadius: '8px', border: '1px solid #bae6fd' }}>
                Por Pagar: ${(kpis.totalOdcCreditoPorPagar || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
              </span>
              <button
                onClick={exportarReporteCreditoYDeudas}
                disabled={exportandoReporte}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 14px',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  border: '1px solid #0369a1',
                  borderRadius: '9px',
                  fontWeight: '800',
                  fontSize: '0.78rem',
                  cursor: exportandoReporte ? 'wait' : 'pointer',
                  boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
                }}
                title="Descargar reporte de deudas y créditos en Excel"
              >
                <FileSpreadsheet size={14} />
                <span>Exportar Reporte Excel</span>
              </button>
            </div>
          </div>

          {odcsCreditoFiltradas.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '0.85rem', fontWeight: '700' }}>
              No hay Órdenes de Compra a crédito pendientes registradas con los filtros aplicados.
            </div>
          ) : (
            <table className="liquidacion-table">
              <thead>
                <tr>
                  <th>Correlativo ODC</th>
                  <th>Prioridad ODC</th>
                  <th>Proveedor</th>
                  <th>Requisición / Solicitante / C. Costo</th>
                  <th>Plazo / Semaforización Crédito</th>
                  <th>Total ODC</th>
                  <th>Total Abonado</th>
                  <th>Saldo por Pagar</th>
                  <th>Estatus Pago</th>
                  <th style={{ textAlign: 'center' }}>Gestión de Pago</th>
                </tr>
              </thead>
              <tbody>
                {odcsCreditoFiltradas.map(odc => {
                  const statusActual = (odc.estatus_pago || odc.status_pago || 'PENDIENTE').toUpperCase();
                  const isPagado = statusActual === 'PAGADO' || odc.estatus_calculado === 'PAGADO' || (odc.saldo_pendiente <= 0.01 && odc.total_abonado > 0);
                  const sem = calcularSemaforoCredito(odc);
                  return (
                    <tr key={odc.id} style={{ backgroundColor: isPagado ? '#f0fdf4' : (odc.prioridad_pago === 1 ? '#fff7f7' : 'transparent') }}>
                      <td>
                        <button
                          type="button"
                          onClick={() => abrirDetalleOdcPreview(odc)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#0ea5e9',
                            fontWeight: '900',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            padding: 0,
                            textDecoration: 'underline'
                          }}
                          title="Haga clic para abrir vista previa y renglones de la ODC"
                        >
                          {odc.numero_odc}
                        </button>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '600', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          <User size={10} color="#0284c7" />
                          <span>Emitido: <strong>{odc.elaborado_por_nombre || odc.comprador_nombre || odc.usuario_nombre || 'Comprador'}</strong></span>
                        </div>
                      </td>
                      <td>
                        {odc.prioridad_pago === 1 ? (
                          <span style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '900',
                            backgroundColor: '#fee2e2',
                            color: '#b91c1c',
                            border: '1px solid #f87171',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            🔴 NIVEL 1 (MÁXIMA)
                          </span>
                        ) : (
                          <span style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #93c5fd',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            🔵 NIVEL 2 (NORMAL)
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: '700' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Building2 size={16} color="#64748b" />
                          <span>{odc.proveedor_nombre || 'N/A'}</span>
                          {odc.proveedor_es_preferencial ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '800', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                              ⭐ PREFERENCIAL
                            </span>
                          ) : (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' }}>
                              🏢 REGULAR
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: '800', fontSize: '0.82rem', color: '#0f172a' }}>
                              {odc.requisicion_correlativo || 'N/A'}
                            </span>
                            {odc.requisicion_es_emergencia ? (
                              <span style={{ padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '800', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5' }}>
                                🚨 EMERGENCIA
                              </span>
                            ) : (
                              <span style={{ padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}>
                                📋 NORMAL
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ color: '#64748b', fontWeight: '600' }}>👤 Solicitado:</span>
                            <strong style={{ color: '#0f172a' }}>{odc.solicitante || 'Total Clean C.A.'}</strong>
                          </div>
                          <div style={{ fontSize: '0.70rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span>🏢 C. Costo:</span>
                            <span style={{ color: '#334155', fontWeight: '600' }}>{odc.centro_costo || 'General'}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span style={{
                          padding: '3px 8px',
                          borderRadius: '6px',
                          fontSize: '0.72rem',
                          fontWeight: '800',
                          backgroundColor: sem.bg,
                          color: sem.color,
                          display: 'inline-block',
                          marginBottom: '4px'
                        }}>
                          {sem.texto}
                        </span>
                        <div style={{ color: '#64748b', fontSize: '0.78rem' }}>
                          <strong>{odc.dias_credito || 0} Días</strong> ({odc.fecha_vencimiento_credito || odc.fecha_emision || 'N/A'})
                        </div>
                      </td>
                      <td style={{ fontWeight: '800', color: '#0f172a' }}>
                        $ {Number(odc.total_odc ?? odc.total_general ?? odc.total ?? 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: '800', color: (Number(odc.total_abonado) || 0) > 0 ? '#16a34a' : '#94a3b8' }}>
                        $ {Number(odc.total_abonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: '950', color: (Number(odc.saldo_pendiente) || 0) <= 0.01 ? '#16a34a' : '#dc2626' }}>
                        $ {Number(odc.saldo_pendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.75rem',
                          fontWeight: '900',
                          backgroundColor: isPagado ? '#dcfce7' : (odc.total_abonado > 0 ? '#eff6ff' : '#fef3c7'),
                          color: isPagado ? '#166534' : (odc.total_abonado > 0 ? '#1d4ed8' : '#92400e'),
                          border: `1px solid ${isPagado ? '#bbf7d0' : (odc.total_abonado > 0 ? '#bfdbfe' : '#fde68a')}`
                        }}>
                          {isPagado ? '✅ PAGADO' : (odc.total_abonado > 0 ? `💳 PARCIAL ($${(Number(odc.total_abonado) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })})` : '⏳ PENDIENTE')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <button
                            className="liquidacion-action-btn view"
                            title="Ver Detalles y Renglones ODC"
                            onClick={() => abrirDetalleOdcPreview(odc)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            className="liquidacion-action-btn pay"
                            title="Registrar Pago / Abono ODC"
                            onClick={() => abrirRegistrarAbonoOdc(odc)}
                          >
                            <CreditCard size={15} />
                          </button>
                          <button
                            className="liquidacion-action-btn"
                            style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                            title="Calcular Retenciones Fiscales (IVA e ISLR) y Tipos de Cambio"
                            onClick={() => {
                              setOdcParaRetencion(odc);
                              setFacturaParaRetencion(null);
                              setSubtabCxp('retenciones');
                            }}
                          >
                            <Calculator size={15} />
                          </button>
                          <select
                            style={{ padding: '5px 8px', fontSize: '0.72rem', fontWeight: '800', borderRadius: '8px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: '#f8fafc' }}
                            value={odc.estatus_calculado || statusActual}
                            onChange={(e) => cambiarEstatusPagoOdc(odc.id, e.target.value)}
                          >
                            <option value="PENDIENTE">⏳ PENDIENTE</option>
                            <option value="PAGADO PARCIAL">🟡 PARCIAL</option>
                            <option value="PAGADO">✅ PAGADO</option>
                            <option value="VENCIDO">🔴 VENCIDO</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {(subtabCxp === 'todas' || subtabCxp === 'facturas') && (
        <div className="liquidacion-table-wrapper">
          <div style={{ padding: '16px 20px', backgroundColor: '#f0f9ff', borderBottom: '1px solid #bae6fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontWeight: '900', color: '#0369a1', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={18} /> Facturas de Procura ({facturasFiltradas.length})
            </span>
            <span style={{ fontWeight: '900', color: '#0284c7', fontSize: '0.9rem' }}>
              Pendiente Facturas: $ {(kpis.totalFacturasPendiente || kpis.totalPendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
            </span>
          </div>

          {loading && requisiciones.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '50px', fontWeight: 'bold' }}>Cargando facturas...</div>
          ) : facturasFiltradas.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '50px', color: '#94a3b8', fontSize: '0.9rem', fontWeight: 'bold' }}>
              No se encontraron facturas con los filtros aplicados.
            </div>
          ) : (
            <table className="liquidacion-table">
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>N° Factura / Control</th>
                  <th>Fecha Consolidación</th>
                  <th>Total Factura</th>
                  <th>Total Abonado</th>
                  <th>Saldo Pendiente</th>
                  <th>Estatus</th>
                  <th style={{ textAlign: 'center' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
              {facturasFiltradas.map(fac => (
                <tr key={fac.key}>
                  <td style={{ fontWeight: '700' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Building2 size={16} color="#64748b" />
                      {fac.proveedor_nombre}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '11px', backgroundColor: '#f1f5f9', padding: '3px 8px', borderRadius: '5px', fontWeight: '700', border: '1px solid #cbd5e1' }}>
                      {fac.doc_numero}
                    </span>
                  </td>
                  <td style={{ color: '#64748b' }}>
                    {fac.fecha_compra ? new Date(fac.fecha_compra).toLocaleDateString() : 'N/A'}
                  </td>
                  <td style={{ fontWeight: '700' }}>
                    $ {fac.total_factura.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{ color: '#10b981', fontWeight: '700' }}>
                    $ {fac.total_abonado.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                  </td>
                  <td style={{
                    color: fac.saldo_pendiente <= 0.01 ? '#10b981' : '#f59e0b',
                    fontWeight: '800'
                  }}>
                    $ {fac.saldo_pendiente.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                  </td>
                  <td>
                    <div className={`liquidacion-status-badge ${fac.estatus.toLowerCase().replace(/\s+/g, '')}`}>
                      {fac.estatus}
                    </div>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <button
                      className="liquidacion-action-btn view"
                      title="Ver Detalles y Abonos"
                      onClick={() => setInvoiceSeleccionada(fac)}
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      className="liquidacion-action-btn"
                      style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                      title="Calcular Retenciones Fiscales (IVA e ISLR)"
                      onClick={() => {
                        setFacturaParaRetencion(fac);
                        setOdcParaRetencion(null);
                        setSubtabCxp('retenciones');
                      }}
                    >
                      <Calculator size={15} />
                    </button>
                    {fac.saldo_pendiente > 0.01 && (
                      <button
                        className="liquidacion-action-btn pay"
                        title="Registrar Abono"
                        onClick={() => abrirRegistrarAbono(fac)}
                      >
                        <CreditCard size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      )}

      {(subtabCxp === 'todas' || subtabCxp === 'odc_contado') && (
        <div className="liquidacion-table-wrapper" style={{ marginBottom: '25px', marginTop: '25px' }}>
          <div style={{ padding: '16px 20px', backgroundColor: '#f0f9ff', borderBottom: '1px solid #bae6fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontWeight: '900', color: '#0369a1', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <DollarSign size={18} /> Órdenes de Compra a Contado por Rendir / Liquidar ({odcsContadoFiltradas.length})
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: '800', color: '#475569', fontSize: '0.82rem' }}>
                Total: <strong>${(kpis.totalOdcContadoGeneral || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
              </span>
              <span style={{ fontWeight: '800', color: '#16a34a', fontSize: '0.82rem' }}>
                Abonado: <strong>${(kpis.totalOdcContadoAbonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</strong>
              </span>
              <span style={{ fontWeight: '950', color: '#059669', fontSize: '0.9rem', backgroundColor: '#ecfdf5', padding: '4px 10px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
                TOTAL CONTADO A PAGAR: ${(kpis.totalOdcContadoPorPagar || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {odcsContadoFiltradas.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '0.85rem', fontWeight: '700' }}>
              No hay Órdenes de Compra a contado pendientes registradas con los filtros aplicados.
            </div>
          ) : (
            <table className="liquidacion-table">
              <thead>
                <tr>
                  <th>Correlativo ODC</th>
                  <th>Prioridad ODC</th>
                  <th>Proveedor</th>
                  <th>Requisición / Solicitante / C. Costo</th>
                  <th>Fecha Emisión</th>
                  <th>Total ODC</th>
                  <th>Total Abonado</th>
                  <th>Saldo por Pagar</th>
                  <th>Condición</th>
                  <th>Estatus Pago</th>
                  <th style={{ textAlign: 'center' }}>Gestión de Pago</th>
                </tr>
              </thead>
              <tbody>
                {odcsContadoFiltradas.map(odc => {
                  const statusActual = (odc.estatus_pago || odc.status_pago || 'PENDIENTE').toUpperCase();
                  const isPagado = statusActual === 'PAGADO' || odc.estatus_calculado === 'PAGADO' || (odc.saldo_pendiente <= 0.01 && odc.total_abonado > 0);
                  return (
                    <tr key={odc.id} style={{ backgroundColor: isPagado ? '#f0fdf4' : (odc.prioridad_pago === 1 ? '#fff7f7' : 'transparent') }}>
                      <td>
                        <button
                          type="button"
                          onClick={() => abrirDetalleOdcPreview(odc)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#0ea5e9',
                            fontWeight: '900',
                            fontSize: '0.85rem',
                            cursor: 'pointer',
                            padding: 0,
                            textDecoration: 'underline'
                          }}
                          title="Ver detalle y renglones ODC"
                        >
                          {odc.numero_odc}
                        </button>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: '600', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                          <User size={10} color="#0284c7" />
                          <span>Emitido: <strong>{odc.elaborado_por_nombre || odc.comprador_nombre || odc.usuario_nombre || 'Comprador'}</strong></span>
                        </div>
                      </td>
                      <td>
                        {odc.prioridad_pago === 1 ? (
                          <span style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '900',
                            backgroundColor: '#fee2e2',
                            color: '#b91c1c',
                            border: '1px solid #f87171',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            🔴 NIVEL 1 (MÁXIMA)
                          </span>
                        ) : (
                          <span style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #93c5fd',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            🔵 NIVEL 2 (NORMAL)
                          </span>
                        )}
                      </td>
                      <td style={{ fontWeight: '700' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <Building2 size={16} color="#64748b" />
                          <span>{odc.proveedor_nombre || 'N/A'}</span>
                          {odc.proveedor_es_preferencial ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '800', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                              ⭐ PREFERENCIAL
                            </span>
                          ) : (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', fontSize: '0.68rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' }}>
                              🏢 REGULAR
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: '800', fontSize: '0.82rem', color: '#0f172a' }}>
                              {odc.requisicion_correlativo || 'N/A'}
                            </span>
                            {odc.requisicion_es_emergencia ? (
                              <span style={{ padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '800', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5' }}>
                                🚨 EMERGENCIA
                              </span>
                            ) : (
                              <span style={{ padding: '1px 5px', borderRadius: '4px', fontSize: '0.65rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}>
                                📋 NORMAL
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#334155', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ color: '#64748b', fontWeight: '600' }}>👤 Solicitado:</span>
                            <strong style={{ color: '#0f172a' }}>{odc.solicitante || 'Total Clean C.A.'}</strong>
                          </div>
                          <div style={{ fontSize: '0.70rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span>🏢 C. Costo:</span>
                            <span style={{ color: '#334155', fontWeight: '600' }}>{odc.centro_costo || 'General'}</span>
                          </div>
                        </div>
                      </td>
                      <td style={{ color: '#64748b', fontSize: '0.8rem' }}>
                        {odc.fecha_emision ? new Date(odc.fecha_emision).toLocaleDateString() : 'N/A'}
                      </td>
                      <td style={{ fontWeight: '800', color: '#0f172a' }}>
                        $ {Number(odc.total_odc ?? odc.total_general ?? odc.total ?? 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: '800', color: (Number(odc.total_abonado) || 0) > 0 ? '#16a34a' : '#94a3b8' }}>
                        $ {Number(odc.total_abonado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: '950', color: (Number(odc.saldo_pendiente) || 0) <= 0.01 ? '#16a34a' : '#059669' }}>
                        $ {Number(odc.saldo_pendiente || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td>
                        <span style={{ padding: '3px 8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: '#dcfce7', color: '#15803d' }}>
                          💵 CONTADO
                        </span>
                      </td>
                      <td>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.75rem',
                          fontWeight: '900',
                          backgroundColor: isPagado ? '#dcfce7' : (odc.total_abonado > 0 ? '#eff6ff' : '#fef3c7'),
                          color: isPagado ? '#166534' : (odc.total_abonado > 0 ? '#1d4ed8' : '#92400e'),
                          border: `1px solid ${isPagado ? '#bbf7d0' : (odc.total_abonado > 0 ? '#bfdbfe' : '#fde68a')}`
                        }}>
                          {isPagado ? '✅ PAGADO' : (odc.total_abonado > 0 ? `💳 PARCIAL ($${(Number(odc.total_abonado) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })})` : '⏳ PENDIENTE')}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          <button
                            className="liquidacion-action-btn view"
                            title="Ver Detalles y Renglones ODC"
                            onClick={() => abrirDetalleOdcPreview(odc)}
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            className="liquidacion-action-btn pay"
                            title="Registrar Pago / Abono ODC"
                            onClick={() => abrirRegistrarAbonoOdc(odc)}
                          >
                            <CreditCard size={15} />
                          </button>
                          <button
                            className="liquidacion-action-btn"
                            style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}
                            title="Calcular Retenciones Fiscales (IVA e ISLR) y Tipos de Cambio"
                            onClick={() => {
                              setOdcParaRetencion(odc);
                              setFacturaParaRetencion(null);
                              setSubtabCxp('retenciones');
                            }}
                          >
                            <Calculator size={15} />
                          </button>
                          <select
                            style={{ padding: '5px 8px', fontSize: '0.72rem', fontWeight: '800', borderRadius: '8px', border: '1px solid #cbd5e1', cursor: 'pointer', backgroundColor: '#f8fafc' }}
                            value={odc.estatus_calculado || statusActual}
                            onChange={(e) => cambiarEstatusPagoOdc(odc.id, e.target.value)}
                          >
                            <option value="PENDIENTE">⏳ PENDIENTE</option>
                            <option value="PAGADO PARCIAL">🟡 PARCIAL</option>
                            <option value="PAGADO">✅ PAGADO</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subtabCxp === 'historico' && (
        <div className="liquidacion-table-wrapper" style={{ marginTop: '10px' }}>
          <div style={{ padding: '16px 20px', backgroundColor: '#f0f9ff', borderBottom: '1px solid #bae6fd', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <span style={{ fontWeight: '900', color: '#0369a1', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={18} /> Histórico de Pagos y Liquidaciones en Orden Cronológico ({pagadosConsolidados.total})
            </span>
            <span style={{ fontWeight: '900', color: '#059669', fontSize: '0.9rem', backgroundColor: '#ecfdf5', padding: '4px 12px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
              Total Pagado / Abonado: $ {(pagadosConsolidados.montoTotalPagado || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
            </span>
          </div>

          {pagadosConsolidados.total === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8', fontSize: '0.85rem', fontWeight: '700' }}>
              No hay pagos o liquidaciones registradas con los filtros seleccionados.
            </div>
          ) : (
            <table className="liquidacion-table">
              <thead>
                <tr>
                  <th>Tipo / Documento</th>
                  <th>Proveedor</th>
                  <th>Modalidad</th>
                  <th>Monto Pagado / Abonado</th>
                  <th>Banco / Referencia</th>
                  <th>Quién lo Realizó</th>
                  <th>Fecha y Hora</th>
                  <th>Estatus</th>
                  <th style={{ textAlign: 'center' }}>Soporte / Detalle</th>
                </tr>
              </thead>
              <tbody>
                {pagadosConsolidados.items.map(pago => {
                  const { fecha: fStr, hora: hStr } = formatearFechaHora(pago.fecha);
                  const isLiquidado = pago.estatus_badge === 'LIQUIDADO';

                  return (
                    <tr key={pago.id} style={{ backgroundColor: isLiquidado ? '#f0fdf4' : '#ffffff' }}>
                      <td>
                        {pago.es_odc ? (
                          <button
                            type="button"
                            onClick={() => abrirDetalleOdcPreview(pago.documento_ref)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#7e22ce',
                              fontWeight: '900',
                              fontSize: '0.85rem',
                              cursor: 'pointer',
                              padding: 0,
                              textDecoration: 'underline'
                            }}
                            title="Ver detalle y renglones de la ODC"
                          >
                            🛍️ ODC: {pago.numero_documento}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setInvoiceSeleccionada(pago.documento_ref)}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#0284c7',
                              fontWeight: '900',
                              fontSize: '0.85rem',
                              cursor: 'pointer',
                              padding: 0,
                              textDecoration: 'underline'
                            }}
                            title="Ver detalle de la Factura"
                          >
                            📜 FACTURA: {pago.numero_documento}
                          </button>
                        )}
                      </td>
                      <td style={{ fontWeight: '700' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Building2 size={16} color="#64748b" />
                          {pago.proveedor_nombre}
                        </div>
                      </td>
                      <td>
                        <span style={{ 
                          fontSize: '0.72rem', 
                          fontWeight: '800', 
                          padding: '2px 8px', 
                          borderRadius: '6px', 
                          backgroundColor: pago.modalidad === 'CREDITO' ? '#ede9fe' : '#e0f2fe', 
                          color: pago.modalidad === 'CREDITO' ? '#6d28d9' : '#0284c7',
                          border: `1px solid ${pago.modalidad === 'CREDITO' ? '#ddd6fe' : '#bae6fd'}`
                        }}>
                          {pago.modalidad === 'CREDITO' ? '💳 CRÉDITO' : '💵 CONTADO'}
                        </span>
                      </td>
                      <td style={{ fontWeight: '900', color: '#16a34a', fontSize: '0.92rem' }}>
                        $ {pago.monto.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                      </td>
                      <td>
                        <div style={{ fontSize: '0.78rem', color: '#0f172a', fontWeight: '700' }}>
                          🏦 {pago.banco_nombre}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          Ref: <strong style={{ color: '#334155' }}>{pago.referencia}</strong>
                        </div>
                      </td>
                      <td style={{ fontSize: '0.8rem', color: '#1e293b', fontWeight: '700' }}>
                        👤 {pago.usuario_nombre}
                      </td>
                      <td style={{ color: '#0369a1', fontSize: '0.8rem', fontWeight: '600' }}>
                        <div>📅 {fStr}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>⏰ {hStr}</div>
                      </td>
                      <td>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          fontSize: '0.75rem',
                          fontWeight: '900',
                          backgroundColor: isLiquidado ? '#dcfce7' : '#eff6ff',
                          color: isLiquidado ? '#15803d' : '#1d4ed8',
                          border: `1px solid ${isLiquidado ? '#bbf7d0' : '#bfdbfe'}`
                        }}>
                          {isLiquidado ? '✅ LIQUIDADO' : '💳 ABONO'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {pago.urls_soporte && pago.urls_soporte.length > 0 ? (
                            pago.urls_soporte.filter(Boolean).map((u, uIdx) => {
                              const hrefVal = typeof u === 'string' ? u : u?.url;
                              if (!hrefVal) return null;
                              return (
                                <a
                                  key={uIdx}
                                  href={hrefVal}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="liquidacion-action-btn"
                                  style={{ backgroundColor: '#eff6ff', color: '#0284c7', border: '1px solid #bae6fd', textDecoration: 'none' }}
                                  title={`Ver soporte: ${u.name || 'Comprobante'}`}
                                >
                                  <Download size={14} />
                                </a>
                              );
                            })
                          ) : pago.url_soporte ? (
                            <a
                              href={pago.url_soporte}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="liquidacion-action-btn"
                              style={{ backgroundColor: '#eff6ff', color: '#0284c7', border: '1px solid #bae6fd', textDecoration: 'none' }}
                              title="Ver soporte de pago"
                            >
                              <Download size={14} />
                            </a>
                          ) : null}
                          <button
                            className="liquidacion-action-btn view"
                            title={pago.es_odc ? 'Ver detalles de ODC' : 'Ver detalles de Factura'}
                            onClick={() => pago.es_odc ? abrirDetalleOdcPreview(pago.documento_ref) : setInvoiceSeleccionada(pago.documento_ref)}
                          >
                            <Eye size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* SUBMÓDULO ESPECIALIZADO: CÁLCULO DE RETENCIONES (IVA E ISLR) Y TIPOS DE CAMBIO */}
      {subtabCxp === 'retenciones' && (
        <div style={{ marginTop: '10px' }}>
          <CalculoRetencionesFiscales
            currentUser={currentUser}
            odcsList={ordenesCompra}
            proveedoresList={proveedores}
            facturaInicial={facturaParaRetencion}
            odcInicial={odcParaRetencion}
            onLiquidacionGuardada={() => {
              setFacturaParaRetencion(null);
              setOdcParaRetencion(null);
            }}
          />
        </div>
      )}

      {/* MODAL DETALLES DE FACTURA */}
      {invoiceSeleccionada && (
        <div className="liquidacion-modal-overlay" style={{ zIndex: 3000 }}>
          <div className="liquidacion-modal-card">
            <div className="liquidacion-modal-header">
              <h3>Factura: {invoiceSeleccionada.doc_numero} — {invoiceSeleccionada.proveedor_nombre}</h3>
              <button className="liquidacion-modal-close" onClick={() => setInvoiceSeleccionada(null)}>
                <X size={18} />
              </button>
            </div>
            
            <div className="liquidacion-modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '25px', marginBottom: '20px' }}>
                <div>
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '12px', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.5px' }}>Items Comprados en esta Factura</h4>
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', fontSize: '12px', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Descripción</th>
                          <th style={{ padding: '8px 12px', textAlign: 'center' }}>Cant</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>P.U ($)</th>
                          <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total</th>
                          <th style={{ padding: '8px 12px', textAlign: 'left' }}>Departamento</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoiceSeleccionada.items.map((it, idx) => (
                          <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '8px 12px', fontWeight: '600' }}>{it.descripcion}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'center' }}>{it.cant}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right' }}>$ {(Number(it.pu) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td>
                            <td style={{ padding: '8px 12px', textAlign: 'right', fontWeight: '700' }}>$ {(Number(it.total) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td>
                            <td style={{ padding: '8px 12px', color: '#64748b' }}>
                              <span style={{ fontSize: '10px', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                                {it.correlativo_req}
                              </span> - {it.gerencia}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 style={{ margin: '0 0 10px 0', fontSize: '12px', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.5px' }}>Resumen Financiero</h4>
                  <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '16px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ fontWeight: '600', color: '#64748b' }}>Total Factura:</span>
                      <span style={{ fontWeight: '700' }}>$ {invoiceSeleccionada.total_factura.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ fontWeight: '600', color: '#10b981' }}>Total Abonado:</span>
                      <span style={{ fontWeight: '700', color: '#10b981' }}>$ {invoiceSeleccionada.total_abonado.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ height: '1px', backgroundColor: '#e2e8f0' }}></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '14px' }}>
                      <span style={{ fontWeight: '800', color: '#f59e0b' }}>Saldo Pendiente:</span>
                      <span style={{ fontWeight: '900', color: '#f59e0b' }}>$ {invoiceSeleccionada.saldo_pendiente.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginTop: '6px' }}>
                      <span style={{ fontWeight: '600', color: '#64748b' }}>Estado:</span>
                      <span className={`liquidacion-status-badge ${invoiceSeleccionada.estatus.toLowerCase().replace(/\s+/g, '')}`}>
                        {invoiceSeleccionada.estatus}
                      </span>
                    </div>
                  </div>

                  {invoiceSeleccionada.saldo_pendiente > 0.01 && (
                    <button
                      className="liquidacion-btn liquidacion-btn-primary"
                      style={{ width: '100%', marginTop: '15px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                      onClick={() => abrirRegistrarAbono(invoiceSeleccionada)}
                    >
                      <CreditCard size={15} />
                      Registrar Abono
                    </button>
                  )}
                </div>
              </div>

              {/* LIST OF ABONOS HISTORY */}
              <div>
                <h4 style={{ margin: '20px 0 10px 0', fontSize: '12px', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.5px' }}>Historial de Abonos</h4>
                {invoiceSeleccionada.abonos.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '12px', border: '1px dashed #e2e8f0', borderRadius: '12px' }}>
                    No se han registrado abonos para esta factura todavía.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {invoiceSeleccionada.abonos.map((ab, idx) => {
                      const { fecha: fStr, hora: hStr } = formatearFechaHora(ab.fecha);
                      const provNom = invoiceSeleccionada.proveedor_nombre || ab.proveedor_nombre || 'N/A';
                      const modPago = invoiceSeleccionada.es_credito ? 'CREDITO' : 'CONTADO';
                      const stPago = (invoiceSeleccionada.estatus || 'LIQUIDADO').toUpperCase();
                      const respNom = ab.usuario_nombre || 'Finanzas';

                      return (
                        <div key={ab.abono_id || idx} className="liquidacion-abono-history-item" style={{ flexDirection: 'column', alignItems: 'stretch', gap: '8px', padding: '12px 14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <div style={{ fontSize: '15px', fontWeight: '900', color: '#10b981' }}>
                                + $ {(Number(ab.monto) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                              </div>
                              <span style={{ 
                                fontSize: '10px', 
                                fontWeight: '800', 
                                padding: '2px 8px', 
                                borderRadius: '5px', 
                                backgroundColor: modPago === 'CREDITO' ? '#ede9fe' : '#e0f2fe', 
                                color: modPago === 'CREDITO' ? '#6d28d9' : '#0284c7',
                                border: `1px solid ${modPago === 'CREDITO' ? '#ddd6fe' : '#bae6fd'}`
                              }}>
                                {modPago === 'CREDITO' ? '💳 CRÉDITO' : '💵 CONTADO'}
                              </span>
                              <span style={{ 
                                fontSize: '10px', 
                                fontWeight: '800', 
                                padding: '2px 8px', 
                                borderRadius: '5px', 
                                backgroundColor: '#dcfce7', 
                                color: '#15803d',
                                border: '1px solid #bbf7d0'
                              }}>
                                ✅ {stPago}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              {ab.urls && ab.urls.length > 0 ? (
                                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                  {ab.urls.map((u, uIdx) => (
                                    <a
                                      key={uIdx}
                                      href={u.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        textDecoration: 'none',
                                        color: '#2563eb',
                                        backgroundColor: '#eff6ff',
                                        padding: '4px 8px',
                                        borderRadius: '6px',
                                        fontSize: '10px',
                                        fontWeight: '700',
                                        border: '1px solid #bfdbfe'
                                      }}
                                      title={u.name}
                                    >
                                      <FileText size={11} />
                                      {(u.name || 'Archivo').length > 15 ? `${(u.name || 'Archivo').slice(0, 12)}...` : (u.name || 'Archivo')}
                                    </a>
                                  ))}
                                </div>
                              ) : ab.url ? (
                                <a
                                  href={ab.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    textDecoration: 'none',
                                    color: '#2563eb',
                                    backgroundColor: '#eff6ff',
                                    padding: '6px 12px',
                                    borderRadius: '8px',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    border: '1px solid #bfdbfe'
                                  }}
                                >
                                <FileText size={12} />
                                Comprobante
                              </a>
                            ) : null}

                            {esAdmin && ab.abono_id && (
                              <button
                                onClick={() => handleEliminarAbono(ab.abono_id)}
                                style={{
                                  backgroundColor: '#fee2e2',
                                  border: '1px solid #fca5a5',
                                  cursor: 'pointer',
                                  color: '#dc2626',
                                  padding: '4px 6px',
                                  borderRadius: '5px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                                title="Anular Abono"
                              >
                                <X size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '6px', fontSize: '11px', backgroundColor: '#f8fafc', padding: '6px 10px', borderRadius: '8px', border: '1px solid #f1f5f9' }}>
                          <div>
                            <span style={{ color: '#64748b' }}>Proveedor: </span>
                            <strong style={{ color: '#0f172a' }}>{provNom}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Realizado por: </span>
                            <strong style={{ color: '#1e293b' }}>👤 {respNom}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Fecha y Hora: </span>
                            <strong style={{ color: '#0369a1' }}>📅 {fStr} ⏰ {hStr}</strong>
                          </div>
                          <div>
                            <span style={{ color: '#64748b' }}>Ref: </span>
                            <span style={{ fontWeight: '700', color: '#334155' }}>{ab.referencia || 'N/A'}</span>
                            <span style={{ color: '#94a3b8', fontSize: '10px' }}> ({ab.banco_nombre || 'Banco'} - {ab.moneda || 'USD'})</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
            </div>

            <div className="liquidacion-modal-footer">
              <button className="liquidacion-btn liquidacion-btn-secondary" onClick={() => setInvoiceSeleccionada(null)}>
                Cerrar Detalle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL VISTA PREVIA ODC - ESTILO REFERENCIA IMAGEN 2 */}
      {showOdcPreviewModal && odcPreviewSeleccionada && (() => {
        // Parse provider bank accounts
        let ctasBancariasProv = [];
        if (provDetallePreview && provDetallePreview.cuentas_bancarias) {
          const c = provDetallePreview.cuentas_bancarias;
          if (Array.isArray(c)) ctasBancariasProv = c;
          else if (typeof c === 'string') {
            try { ctasBancariasProv = JSON.parse(c); } catch { ctasBancariasProv = []; }
          }
        }

        const contactoNombre = provDetallePreview?.persona_contacto || provDetallePreview?.contacto_nombre || odcPreviewSeleccionada.contacto_proveedor || '—';
        const contactoTelefono = provDetallePreview?.telefono || odcPreviewSeleccionada.telefono_proveedor || '—';
        const contactoCorreo = provDetallePreview?.correo || provDetallePreview?.email || odcPreviewSeleccionada.correo_proveedor || '—';
        const ciudadProv = provDetallePreview?.ciudad || odcPreviewSeleccionada.ciudad_proveedor || '';
        const direccionProv = provDetallePreview?.direccion || odcPreviewSeleccionada.direccion_proveedor || '—';
        const rifProv = provDetallePreview?.rif || odcPreviewSeleccionada.rif_proveedor || '—';

        // Retrieve all accumulated ODC payment records (merging DB & localStorage)
        let abonosOdc = obtenerAbonosOdc(odcPreviewSeleccionada);
        const totalAbonadoOdc = abonosOdc.reduce((sum, a) => sum + (Number(a.monto) || 0), 0);
        const totalOdcMonto = Number(odcPreviewSeleccionada.total_general ?? odcPreviewSeleccionada.total ?? 0);
        const saldoPendienteOdc = Math.max(0, totalOdcMonto - totalAbonadoOdc);
        const estatusPagoOdc = (odcPreviewSeleccionada.estatus_pago || odcPreviewSeleccionada.status_pago || 'PENDIENTE').toUpperCase();

        return (
          <div className="liquidacion-modal-overlay" style={{ zIndex: 3000, padding: '12px' }}>
            <div 
              className="liquidacion-modal-card" 
              style={{ 
                maxWidth: '1380px', 
                width: '97vw', 
                maxHeight: '94vh', 
                overflowY: 'auto', 
                borderRadius: '20px', 
                padding: '16px 22px', 
                backgroundColor: 'white',
                boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
                border: '1px solid #e2e8f0'
              }}
            >
              
              {/* CABECERA DE MODAL */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                <div>
                  <span style={{ fontSize: '0.68rem', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    EXPEDIENTE Y DETALLES DE COMPRA
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginTop: '2px' }}>
                    <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '950', color: '#0f172a', letterSpacing: '-0.3px' }}>
                      Orden de Compra: <span style={{ color: '#0284c7' }}>{odcPreviewSeleccionada.numero_odc}</span> — {odcPreviewSeleccionada.proveedor_nombre || 'PROVEEDOR'}
                    </h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      {odcPreviewSeleccionada.prioridad_pago === 1 ? (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '800', backgroundColor: '#fef2f2', color: '#991b1b', border: '1px solid #fecaca' }}>
                          🔴 Prioridad: Nivel 1 (Máxima)
                        </span>
                      ) : (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: '#f8fafc', color: '#334155', border: '1px solid #e2e8f0' }}>
                          Prioridad: Nivel 2 (Normal)
                        </span>
                      )}

                      {odcPreviewSeleccionada.proveedor_es_preferencial ? (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: '#fefce8', color: '#854d0e', border: '1px solid #fef08a' }}>
                          ⭐ Preferencial
                        </span>
                      ) : (
                        <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '600', backgroundColor: '#f8fafc', color: '#64748b', border: '1px solid #e2e8f0' }}>
                          Proveedor Regular
                        </span>
                      )}

                      <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: '#f8fafc', color: '#334155', border: '1px solid #e2e8f0' }}>
                        👤 Solicitante: {odcPreviewSeleccionada.solicitante || 'Total Clean C.A.'}
                      </span>

                      <span style={{ padding: '2px 7px', borderRadius: '6px', fontSize: '0.7rem', fontWeight: '700', backgroundColor: '#f8fafc', color: '#334155', border: '1px solid #e2e8f0' }}>
                        🏢 C. Costo: {odcPreviewSeleccionada.centro_costo || 'General'}
                      </span>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setOdcParaRetencion(odcPreviewSeleccionada);
                      setFacturaParaRetencion(null);
                      setShowOdcPreviewModal(false);
                      setSubtabCxp('retenciones');
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '7px 12px',
                      borderRadius: '8px',
                      fontSize: '0.78rem',
                      fontWeight: '800',
                      backgroundColor: '#eff6ff',
                      color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                      cursor: 'pointer'
                    }}
                    title="Calcular Retenciones Fiscales (IVA e ISLR) y Tipos de Cambio para esta ODC"
                  >
                    <Calculator size={14} />
                    <span>Liquidación Fiscal</span>
                  </button>
                  <button
                    className="liquidacion-modal-close"
                    onClick={() => setShowOdcPreviewModal(false)}
                    style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '32px', height: '32px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
                  >
                    <X size={18} />
                  </button>
                </div>
              </div>

              {/* CUERPO DEL MODAL (3 COLUMNAS HORIZONTALES SIMÉTRICAS) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(360px, 1.35fr) minmax(310px, 1.05fr) minmax(310px, 1.05fr)', gap: '14px', alignItems: 'stretch' }}>
                
                {/* COLUMNA 1: ITEMS COMPRADOS & HISTORIAL DE PAGOS */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  
                  {/* TABLA DE RENGLONES / ITEMS (FILA SUPERIOR: 190px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.4px' }}>
                      ITEMS COMPRADOS EN ESTA ÓRDEN DE COMPRA
                    </h4>

                    <div style={{ border: '1px solid #e2e8f0', borderRadius: '14px', overflow: 'hidden', backgroundColor: 'white', height: '190px', display: 'flex', flexDirection: 'column' }}>
                      <div style={{ flex: 1, overflowY: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#0f172a', color: 'white', textTransform: 'uppercase', fontSize: '10px', position: 'sticky', top: 0, zIndex: 5 }}>
                              <th style={{ padding: '8px 10px', textAlign: 'left' }}>DESCRIPCIÓN Y CUENTA</th>
                              <th style={{ padding: '8px 6px', textAlign: 'center', width: '50px' }}>CANT</th>
                              <th style={{ padding: '8px 8px', textAlign: 'right', width: '85px' }}>P.U ($)</th>
                              <th style={{ padding: '8px 10px', textAlign: 'right', width: '95px' }}>TOTAL ($)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {loadingOdcItemsPreview ? (
                              <tr>
                                <td colSpan="4" style={{ padding: '20px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                                  Cargando ítems de la Órden de Compra...
                                </td>
                              </tr>
                            ) : odcItemsPreview.length === 0 ? (
                              <tr>
                                <td colSpan="4" style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic' }}>
                                  No se encontraron renglones detallados registrados para esta ODC.
                                </td>
                              </tr>
                            ) : (
                              odcItemsPreview.map((it, idx) => (
                                <tr key={it.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '7px 10px', fontWeight: '600', color: '#1e293b' }}>
                                    <div>{it.descripcion}</div>
                                    {(it.cuenta || it.departamento || odcPreviewSeleccionada.departamento) && (
                                      <span style={{ display: 'inline-block', marginTop: '2px', fontSize: '0.65rem', color: '#0284c7', backgroundColor: '#e0f2fe', padding: '1px 5px', borderRadius: '4px', fontWeight: '700' }}>
                                        🏛️ {it.cuenta || it.departamento || odcPreviewSeleccionada.departamento}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: '800', color: '#475569' }}>
                                    {Number(it.cantidad || 0).toLocaleString('de-DE')}
                                  </td>
                                  <td style={{ padding: '7px 8px', textAlign: 'right', color: '#475569' }}>
                                    $ {Number(it.precio_unitario || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                                  </td>
                                  <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: '900', color: '#0f172a' }}>
                                    $ {Number(it.total_fila || (it.cantidad * it.precio_unitario) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  {/* HISTORIAL Y COMPROBANTES DE PAGOS REGISTRADOS (FILA INFERIOR: 240px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.4px' }}>
                      HISTORIAL Y COMPROBANTES DE PAGOS ({abonosOdc.length})
                    </h4>

                    <div style={{ height: '240px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '10px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      {abonosOdc.length === 0 ? (
                        <div style={{ margin: 'auto', padding: '16px 20px', textAlign: 'center', color: '#94a3b8', fontSize: '0.76rem', fontStyle: 'italic', border: '1px dashed #cbd5e1', borderRadius: '10px', backgroundColor: 'white' }}>
                          No se han registrado pagos o abonos para esta Órden de Compra todavía.
                        </div>
                      ) : abonosOdc.map((ab, idx) => {
                        const { fecha: fStr, hora: hStr } = formatearFechaHora(ab.fecha);
                        const provNom = ab.proveedor_nombre || odcPreviewSeleccionada?.proveedor_nombre || 'N/A';
                        const modPago = (ab.tipo_pago || odcPreviewSeleccionada?.tipo_pago || 'CONTADO').toUpperCase();
                        const stPago = (ab.estatus || odcPreviewSeleccionada?.estatus_pago || 'PAGADO').toUpperCase();
                        const respNom = ab.usuario_nombre || odcPreviewSeleccionada?.comprador_nombre || odcPreviewSeleccionada?.elaborado_por_nombre || 'Finanzas';

                        return (
                          <div 
                            key={ab.abono_id || idx} 
                            style={{ 
                              padding: '10px 12px', 
                              backgroundColor: 'white', 
                              border: '1px solid #e2e8f0', 
                              borderRadius: '12px', 
                              display: 'flex', 
                              flexDirection: 'column', 
                              gap: '6px', 
                              boxShadow: '0 1px 3px rgba(0,0,0,0.02)' 
                            }}
                          >
                            {/* Fila Superior: Monto + Modalidad + Estatus + Comprobantes */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '1rem', fontWeight: '950', color: '#10b981' }}>
                                  + $ {(Number(ab.monto) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                                </span>
                                <span style={{ 
                                  fontSize: '0.66rem', 
                                  fontWeight: '900', 
                                  padding: '2px 7px', 
                                  borderRadius: '5px', 
                                  backgroundColor: modPago === 'CREDITO' ? '#ede9fe' : '#e0f2fe', 
                                  color: modPago === 'CREDITO' ? '#6d28d9' : '#0284c7',
                                  border: `1px solid ${modPago === 'CREDITO' ? '#ddd6fe' : '#bae6fd'}`
                                }}>
                                  {modPago === 'CREDITO' ? '💳 CRÉDITO' : '💵 CONTADO'}
                                </span>
                                <span style={{ 
                                  fontSize: '0.66rem', 
                                  fontWeight: '900', 
                                  padding: '2px 7px', 
                                  borderRadius: '5px', 
                                  backgroundColor: stPago === 'PAGADO' ? '#dcfce7' : stPago.includes('PARCIAL') ? '#fef3c7' : '#f1f5f9', 
                                  color: stPago === 'PAGADO' ? '#15803d' : stPago.includes('PARCIAL') ? '#b45309' : '#475569',
                                  border: `1px solid ${stPago === 'PAGADO' ? '#bbf7d0' : stPago.includes('PARCIAL') ? '#fde68a' : '#cbd5e1'}`
                                }}>
                                  {stPago === 'PAGADO' ? '✅ PAGADO' : stPago.includes('PARCIAL') ? '🟡 PARCIAL' : stPago}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                {ab.urls && ab.urls.length > 0 ? (
                                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                    {ab.urls.map((u, uIdx) => (
                                      <a
                                        key={uIdx}
                                        href={u.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '3px',
                                          textDecoration: 'none',
                                          color: '#0284c7',
                                          backgroundColor: '#e0f2fe',
                                          padding: '3px 8px',
                                          borderRadius: '6px',
                                          fontSize: '0.66rem',
                                          fontWeight: '800',
                                          border: '1px solid #bae6fd'
                                        }}
                                        title={u.name}
                                      >
                                        <FileText size={11} />
                                        Comprobante
                                      </a>
                                    ))}
                                  </div>
                                ) : ab.url ? (
                                  <a
                                    href={ab.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '3px',
                                      textDecoration: 'none',
                                      color: '#0284c7',
                                      backgroundColor: '#e0f2fe',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontSize: '0.66rem',
                                      fontWeight: '800',
                                      border: '1px solid #bae6fd'
                                    }}
                                  >
                                    <FileText size={11} />
                                    Comprobante
                                  </a>
                                ) : (
                                  <span style={{ fontSize: '0.65rem', color: '#94a3b8', fontStyle: 'italic' }}>Sin comprobante</span>
                                )}

                                {esAdmin && ab.abono_id && (
                                  <button
                                    onClick={() => handleEliminarAbono(ab.abono_id)}
                                    title="Anular este pago / abono"
                                    style={{
                                      backgroundColor: '#fee2e2',
                                      color: '#dc2626',
                                      border: '1px solid #fca5a5',
                                      borderRadius: '5px',
                                      padding: '3px 6px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      transition: 'all 0.15s ease'
                                    }}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Fila Inferior: Trazabilidad Completa (Proveedor, Responsable, Fecha, Hora, Ref/Banco) */}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '4px 8px', fontSize: '0.7rem', backgroundColor: '#f8fafc', padding: '5px 8px', borderRadius: '7px', border: '1px solid #f1f5f9' }}>
                              <div>
                                <span style={{ color: '#64748b' }}>Proveedor: </span>
                                <strong style={{ color: '#0f172a' }}>{provNom}</strong>
                              </div>
                              <div>
                                <span style={{ color: '#64748b' }}>Realizado por: </span>
                                <strong style={{ color: '#1e293b' }}>👤 {respNom}</strong>
                              </div>
                              <div>
                                <span style={{ color: '#64748b' }}>Fecha y Hora: </span>
                                <strong style={{ color: '#0369a1' }}>📅 {fStr} ⏰ {hStr}</strong>
                              </div>
                              <div>
                                <span style={{ color: '#64748b' }}>Ref: </span>
                                <span style={{ fontWeight: '700', color: '#334155' }}>{ab.referencia || 'N/A'}</span>
                                <span style={{ color: '#94a3b8', fontSize: '0.65rem' }}> ({ab.banco_nombre || 'Banco'} - {ab.moneda || 'USD'})</span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                </div>

                {/* COLUMNA 2: FORMAS DE PAGO & CONTACTO PROVEEDOR */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  
                  {/* FORMAS DE PAGO Y CUENTAS BANCARIAS (FILA SUPERIOR: 190px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.4px' }}>
                      FORMAS Y CUENTAS DE PAGO DEL PROVEEDOR
                    </h4>

                    <div style={{ height: '190px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto' }}>
                      {ctasBancariasProv.length === 0 ? (
                        <div style={{ margin: 'auto', fontSize: '0.76rem', color: '#64748b', fontStyle: 'italic', padding: '12px', textAlign: 'center' }}>
                          No hay cuentas bancarias registradas en la ficha de este proveedor.
                        </div>
                      ) : ctasBancariasProv.map((cta, idx) => (
                          <div 
                            key={idx} 
                            style={{ 
                              padding: '11px 13px', 
                              backgroundColor: 'white', 
                              border: '1.5px solid #cbd5e1', 
                              borderRadius: '12px', 
                              boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                              display: 'flex', 
                              flexDirection: 'column', 
                              gap: '6px' 
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                <Landmark size={17} color="#0284c7" />
                                <span style={{ fontSize: '0.92rem', fontWeight: '950', color: '#0f172a', letterSpacing: '-0.2px' }}>
                                  {cta.banco || 'BANCO / METODO'}
                                </span>
                              </div>
                              <span style={{ 
                                fontSize: '0.7rem', 
                                fontWeight: '900', 
                                padding: '2px 7px', 
                                borderRadius: '6px', 
                                backgroundColor: (cta.moneda || 'USD').includes('USD') || (cta.moneda || '').includes('$') ? '#dcfce7' : '#eff6ff', 
                                color: (cta.moneda || 'USD').includes('USD') || (cta.moneda || '').includes('$') ? '#15803d' : '#1d4ed8', 
                                border: `1px solid ${(cta.moneda || 'USD').includes('USD') || (cta.moneda || '').includes('$') ? '#bbf7d0' : '#bfdbfe'}` 
                              }}>
                                {cta.moneda || 'VES/USD'}
                              </span>
                            </div>

                            {/* Número de cuenta grande con botón de copiar */}
                            <div 
                              style={{ 
                                display: 'flex', 
                                justifyContent: 'space-between', 
                                alignItems: 'center', 
                                backgroundColor: '#f8fafc', 
                                padding: '6px 10px', 
                                borderRadius: '8px', 
                                border: '1px solid #e2e8f0',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease'
                              }}
                              onClick={() => {
                                const num = cta.nro_cuenta || cta.cuenta;
                                if (num) {
                                  navigator.clipboard.writeText(num);
                                  toast.success("Número de cuenta copiado");
                                }
                              }}
                              title="Clic para copiar número de cuenta"
                            >
                              <span style={{ fontSize: '0.92rem', fontFamily: 'Consolas, Monaco, monospace', fontWeight: '900', color: '#0f172a', letterSpacing: '0.6px' }}>
                                {cta.nro_cuenta || cta.cuenta || 'Sin número de cuenta'}
                              </span>
                              <span style={{ fontSize: '0.68rem', color: '#0284c7', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '3px' }}>
                                <Copy size={11} /> Copiar
                              </span>
                            </div>

                            {/* Titular y RIF con botones de Copiar (Ref Imagen 3) */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', color: '#475569', paddingTop: '2px', gap: '6px', flexWrap: 'wrap' }}>
                              {/* Nombre / Titular con Copiar */}
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const titularVal = cta.titular || odcPreviewSeleccionada.proveedor_nombre || '';
                                  if (titularVal) {
                                    navigator.clipboard.writeText(titularVal);
                                    toast.success(`Nombre copiado: ${titularVal}`);
                                  }
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                  padding: '3px 7px',
                                  borderRadius: '6px',
                                  backgroundColor: '#f1f5f9',
                                  border: '1px solid #cbd5e1',
                                  maxWidth: '60%',
                                  transition: 'all 0.15s ease'
                                }}
                                title="Clic para copiar nombre del proveedor / titular"
                              >
                                <span style={{ fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {cta.titular || odcPreviewSeleccionada.proveedor_nombre || '—'}
                                </span>
                                <Copy size={10} color="#0284c7" />
                              </div>

                              {/* RIF / CI con Copiar */}
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rifVal = cta.rif || rifProv || odcPreviewSeleccionada.proveedor_rif || '';
                                  if (rifVal && rifVal !== '—') {
                                    navigator.clipboard.writeText(rifVal);
                                    toast.success(`RIF copiado: ${rifVal}`);
                                  }
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                  padding: '3px 7px',
                                  borderRadius: '6px',
                                  backgroundColor: '#f1f5f9',
                                  border: '1px solid #cbd5e1',
                                  transition: 'all 0.15s ease'
                                }}
                                title="Clic para copiar RIF"
                              >
                                <span style={{ fontWeight: '700', color: '#64748b' }}>
                                  RIF/CI: <strong style={{ color: '#0f172a' }}>{cta.rif || rifProv || odcPreviewSeleccionada.proveedor_rif || '—'}</strong>
                                </span>
                                <Copy size={10} color="#0284c7" />
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* CONTACTO Y DATOS FISCALES DEL PROVEEDOR (FILA INFERIOR: 240px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.4px' }}>
                      CONTACTO Y DATOS FISCALES
                    </h4>

                    <div style={{ height: '240px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '0.78rem', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
                      <div 
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', padding: '2px 4px', borderRadius: '6px', transition: 'background-color 0.15s ease' }}
                        onClick={() => {
                          const val = odcPreviewSeleccionada.proveedor_nombre || contactoNombre;
                          if (val && val !== '—') {
                            navigator.clipboard.writeText(val);
                            toast.success(`Nombre copiado: ${val}`);
                          }
                        }}
                        title="Clic para copiar nombre"
                      >
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Contacto:</span>
                        <span style={{ fontWeight: '900', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {contactoNombre} <Copy size={10} color="#0284c7" />
                        </span>
                      </div>

                      <div 
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', padding: '2px 4px', borderRadius: '6px' }}
                        onClick={() => {
                          if (contactoTelefono && contactoTelefono !== '—') {
                            navigator.clipboard.writeText(contactoTelefono);
                            toast.success(`Teléfono copiado: ${contactoTelefono}`);
                          }
                        }}
                        title="Clic para copiar teléfono"
                      >
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Teléfono:</span>
                        <span style={{ fontWeight: '900', color: '#0f172a', fontFamily: 'monospace', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          {contactoTelefono} <Copy size={10} color="#0284c7" />
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Correo:</span>
                        <span style={{ fontWeight: '800', color: '#0284c7' }}>{contactoCorreo}</span>
                      </div>

                      <div 
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', padding: '2px 4px', borderRadius: '6px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                        onClick={() => {
                          const val = rifProv || odcPreviewSeleccionada.proveedor_rif || '';
                          if (val && val !== '—') {
                            navigator.clipboard.writeText(val);
                            toast.success(`RIF copiado: ${val}`);
                          }
                        }}
                        title="Clic para copiar RIF"
                      >
                        <span style={{ color: '#64748b', fontWeight: '700' }}>RIF:</span>
                        <span style={{ fontWeight: '900', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {rifProv} <Copy size={11} color="#0284c7" />
                        </span>
                      </div>

                      <div style={{ height: '1px', backgroundColor: '#f1f5f9', margin: '2px 0' }}></div>

                      <div>
                        <span style={{ color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px', fontSize: '0.72rem' }}>Dirección / Ciudad:</span>
                        <span style={{ fontWeight: '700', color: '#334155', fontSize: '0.75rem', lineHeight: '1.3' }}>
                          {direccionProv} {ciudadProv ? `(${ciudadProv})` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                </div>

                {/* COLUMNA 3: ORIGEN/TRAZABILIDAD & RESUMEN FINANCIERO */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  
                  {/* ORIGEN, SOLICITANTE, EMISIÓN Y DESTINO (FILA SUPERIOR: 190px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#475569', letterSpacing: '0.4px' }}>
                      ORIGEN, EMISIÓN Y DESTINO
                    </h4>

                    <div style={{ height: '190px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '12px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', fontSize: '0.76rem', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Requisición:</span>
                        <span style={{ fontWeight: '800', color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <span>{odcPreviewSeleccionada.requisicion_correlativo || odcPreviewSeleccionada.requisicion_obj?.correlativo_req || 'N/A'}</span>
                          {odcPreviewSeleccionada.requisicion_es_emergencia ? (
                            <span style={{ padding: '1px 4px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: '800', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5' }}>
                              EMERGENCIA
                            </span>
                          ) : (
                            <span style={{ padding: '1px 4px', borderRadius: '4px', fontSize: '0.62rem', fontWeight: '700', backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1' }}>
                              NORMAL
                            </span>
                          )}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Solicitado por:</span>
                        <span style={{ fontWeight: '800', color: '#0f172a' }}>
                          {odcPreviewSeleccionada.requisicion_obj?.solicitante || odcPreviewSeleccionada.solicitante || 'Total Clean C.A.'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>C. Costo / Gerencia:</span>
                        <span style={{ fontWeight: '700', color: '#334155' }}>
                          {odcPreviewSeleccionada.requisicion_obj?.centro_costo || odcPreviewSeleccionada.centro_costo || 'General'}
                          {odcPreviewSeleccionada.requisicion_obj?.gerencia ? ` • ${odcPreviewSeleccionada.requisicion_obj.gerencia}` : ''}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Emitido por:</span>
                        <span style={{ fontWeight: '800', color: '#0f172a' }}>
                          {odcPreviewSeleccionada.elaborado_por_nombre || odcPreviewSeleccionada.comprador_nombre || odcPreviewSeleccionada.usuario_nombre || 'Compras'}
                          {odcPreviewSeleccionada.fecha_emision ? ` (${new Date(odcPreviewSeleccionada.fecha_emision).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })})` : ''}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Almacén / Destino:</span>
                        <span style={{
                          fontWeight: '700',
                          fontSize: '0.68rem',
                          padding: '1px 6px',
                          borderRadius: '5px',
                          backgroundColor: odcPreviewSeleccionada.pasa_por_almacen === false ? '#fef3c7' : '#dcfce7',
                          color: odcPreviewSeleccionada.pasa_por_almacen === false ? '#92400e' : '#166534',
                          border: odcPreviewSeleccionada.pasa_por_almacen === false ? '1px solid #fde68a' : '1px solid #bbf7d0'
                        }}>
                          {odcPreviewSeleccionada.pasa_por_almacen === false ? '🚚 Entrega Directa' : '📦 Recepción en Almacén'}
                        </span>
                      </div>

                      {(odcPreviewSeleccionada.despachar_a_direccion || odcPreviewSeleccionada.destino_despacho) && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: '1px' }}>
                          <span style={{ color: '#64748b', fontWeight: '600', fontSize: '0.72rem' }}>Destino:</span>
                          <span style={{ fontWeight: '600', color: '#334155', textAlign: 'right', maxWidth: '65%', fontSize: '0.72rem' }}>
                            {odcPreviewSeleccionada.despachar_a_direccion || odcPreviewSeleccionada.destino_despacho}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RESUMEN FINANCIERO (FILA INFERIOR: 240px) */}
                  <div>
                    <h4 style={{ margin: '0 0 6px 0', fontSize: '10.5px', fontWeight: '900', textTransform: 'uppercase', color: '#475569', letterSpacing: '0.4px' }}>
                      RESUMEN FINANCIERO
                    </h4>

                    <div style={{ height: '240px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxShadow: '0 1px 2px rgba(0,0,0,0.02)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: '6px', borderBottom: '1px solid #e2e8f0' }}>
                        <span style={{ fontWeight: '700', color: '#64748b', fontSize: '0.8rem' }}>Total ODC:</span>
                        <span style={{ fontWeight: '900', fontSize: '1.25rem', color: '#0f172a', letterSpacing: '-0.02em' }}>
                          $ {Number(odcPreviewSeleccionada.total_general ?? odcPreviewSeleccionada.total ?? 0).toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Moneda / Condición:</span>
                        <span style={{ fontWeight: '700', color: '#1e293b' }}>
                          {odcPreviewSeleccionada.moneda || 'USD'} • {odcPreviewSeleccionada.tipo_pago || 'CRÉDITO'} ({odcPreviewSeleccionada.dias_credito || 0}d)
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                        <span style={{ color: '#64748b', fontWeight: '600' }}>Estatus Recepción:</span>
                        <span style={{ fontWeight: '700', color: '#334155', backgroundColor: 'white', padding: '2px 6px', borderRadius: '5px', border: '1px solid #e2e8f0', fontSize: '0.7rem' }}>
                          {odcPreviewSeleccionada.estatus_recepcion === 'RECIBIDO' ? '📦 Recibido en Almacén' : '🚚 En Tránsito / Pendiente'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                        <span style={{ fontWeight: '600', color: '#64748b' }}>Abonado / Saldo:</span>
                        <span style={{ fontWeight: '800' }}>
                          <span style={{ color: totalAbonadoOdc > 0 ? '#059669' : '#64748b' }}>${totalAbonadoOdc.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                          <span style={{ color: '#94a3b8', margin: '0 4px' }}>/</span>
                          <span style={{ color: saldoPendienteOdc <= 0.01 ? '#059669' : '#dc2626' }}>${saldoPendienteOdc.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                        </span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
                        <span style={{ fontWeight: '700', color: '#475569' }}>Estatus de Pago:</span>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '5px',
                          fontSize: '0.7rem',
                          fontWeight: '800',
                          backgroundColor: estatusPagoOdc === 'PAGADO' ? '#f0fdf4' : (estatusPagoOdc === 'PAGADO PARCIAL' ? '#fffbeb' : '#f8fafc'),
                          color: estatusPagoOdc === 'PAGADO' ? '#166534' : (estatusPagoOdc === 'PAGADO PARCIAL' ? '#854d0e' : '#475569'),
                          border: `1px solid ${estatusPagoOdc === 'PAGADO' ? '#bbf7d0' : (estatusPagoOdc === 'PAGADO PARCIAL' ? '#fde68a' : '#cbd5e1')}`
                        }}>
                          {estatusPagoOdc === 'PAGADO' ? '✅ PAGADO' : (estatusPagoOdc === 'PAGADO PARCIAL' ? '🟡 PARCIAL' : '⏳ PENDIENTE')}
                        </span>
                      </div>

                      {odcPreviewSeleccionada.fecha_vencimiento_credito && (
                        <div style={{ fontSize: '10px', color: '#64748b', textAlign: 'right', fontWeight: '600' }}>
                          Vence: {odcPreviewSeleccionada.fecha_vencimiento_credito}
                        </div>
                      )}

                      <button
                        className="btn-registrar-pago-animado"
                        onClick={() => abrirRegistrarAbonoOdc(odcPreviewSeleccionada)}
                      >
                        <CreditCard size={17} />
                        Registrar Pago / Abono ODC
                      </button>
                    </div>
                  </div>

                </div>

              </div>

              {/* PIE DE PAGINA MODAL */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '12px', borderTop: '1px solid #f1f5f9', paddingTop: '10px' }}>
                <button
                  className="liquidacion-btn liquidacion-btn-secondary"
                  onClick={() => setShowOdcPreviewModal(false)}
                  style={{ padding: '7px 20px', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '800' }}
                >
                  Cerrar Detalle
                </button>
              </div>

            </div>
          </div>
        );
      })()}

      {/* MODAL REGISTRO DE ABONO */}
      {showAbonoModal && (
        <div className="liquidacion-modal-overlay" style={{ zIndex: 10000 }}>
          <div className="liquidacion-modal-card form-abono">
            <div className="liquidacion-modal-header">
              <h3>{abonoForm.es_odc ? `Registrar Pago / Abono — ODC ${abonoForm.numero_odc || abonoForm.factura_num}` : `Registrar Abono de Factura: ${abonoForm.factura_num}`}</h3>
              <button className="liquidacion-modal-close" onClick={() => setShowAbonoModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div className="liquidacion-modal-body">
              <div className="liquidacion-form-grid">
                <div className="liquidacion-form-row-2">
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">{abonoForm.es_odc ? 'N° ODC' : 'N° Factura'}</label>
                    <input type="text" className="liquidacion-form-input" value={abonoForm.factura_num} disabled />
                  </div>
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">Proveedor</label>
                    <input type="text" className="liquidacion-form-input" value={abonoForm.proveedor_nombre} disabled />
                  </div>
                </div>

                <div className="liquidacion-form-row-2">
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">Monto del Abono ($) *</label>
                    <input
                      type="number"
                      className="liquidacion-form-input"
                      value={abonoForm.monto}
                      step="0.01"
                      min="0.01"
                      onChange={(e) => setAbonoForm({ ...abonoForm, monto: e.target.value })}
                    />
                  </div>
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">N° de Referencia *</label>
                    <input
                      type="text"
                      className="liquidacion-form-input"
                      placeholder="Ref Bancaria..."
                      value={abonoForm.referencia}
                      onChange={(e) => setAbonoForm({ ...abonoForm, referencia: e.target.value })}
                    />
                  </div>
                </div>

                <div className="liquidacion-form-row-2">
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">Banco Origen *</label>
                    <select
                      className="liquidacion-form-select"
                      value={abonoForm.banco_id}
                      onChange={(e) => setAbonoForm({ ...abonoForm, banco_id: e.target.value })}
                    >
                      <option value="">— Seleccionar Banco —</option>
                      {bancos.map(b => (
                        <option key={b.id} value={b.id}>{b.nombre} ({b.moneda})</option>
                      ))}
                    </select>
                  </div>
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">Moneda de Pago</label>
                    <select
                      className="liquidacion-form-select"
                      value={abonoForm.moneda}
                      onChange={(e) => setAbonoForm({ ...abonoForm, moneda: e.target.value })}
                    >
                      <option value="$ / $">$ / $ (Dólares)</option>
                      <option value="$ / BS">$ / BS (Bolívares)</option>
                      </select>
                    </div>
                  </div>

                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label">Soportes de Transferencia (Puedes seleccionar varios) *</label>
                  <label className="liquidacion-file-dropzone" style={{ cursor: 'pointer', border: '2px dashed #cbd5e1', padding: '15px', borderRadius: '12px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', backgroundColor: '#f8fafc' }}>
                    <Upload size={20} color="#64748b" />
                    <span style={{ fontSize: '12px', fontWeight: '700', color: '#475569' }}>Subir uno o más comprobantes</span>
                    <span style={{ fontSize: '10px', color: '#94a3b8' }}>Soporta Imagen o PDF de hasta 5MB c/u</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          const filesArray = Array.from(e.target.files);
                          const validFiles = [];
                          for (const fileObj of filesArray) {
                            if (fileObj.size > 5 * 1024 * 1024) {
                              toast.error(`El archivo "${fileObj.name}" supera los 5MB.`);
                            } else {
                              validFiles.push({
                                file: fileObj,
                                label: fileObj.name.split('.')[0]
                              });
                            }
                          }
                          setAbonoForm(prev => ({
                            ...prev,
                            files: [...prev.files, ...validFiles]
                          }));
                        }
                      }}
                    />
                  </label>
                </div>

                {abonoForm.files.length > 0 && (
                  <div className="liquidacion-form-group">
                    <label className="liquidacion-form-label" style={{ fontSize: '11px', textTransform: 'uppercase', color: '#64748b' }}>Archivos Seleccionados ({abonoForm.files.length})</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '180px', overflowY: 'auto', padding: '4px', border: '1px solid #e2e8f0', borderRadius: '10px', backgroundColor: '#ffffff' }}>
                      {abonoForm.files.map((fObj, idx) => (
                        <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '6px 10px', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #f1f5f9' }}>
                          <span style={{ fontSize: '12px', color: '#1e293b', flex: '1', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={fObj.file.name}>
                            📎 {fObj.file.name}
                          </span>
                          <input
                            type="text"
                            placeholder="Etiqueta / Nombre..."
                            value={fObj.label}
                            onChange={(e) => {
                              const updated = [...abonoForm.files];
                              updated[idx].label = e.target.value;
                              setAbonoForm(prev => ({ ...prev, files: updated }));
                            }}
                            style={{
                              fontSize: '11px',
                              padding: '4px 8px',
                              border: '1px solid #cbd5e1',
                              borderRadius: '6px',
                              width: '180px',
                              fontWeight: '600'
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = abonoForm.files.filter((_, i) => i !== idx);
                              setAbonoForm(prev => ({ ...prev, files: filtered }));
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: '#ef4444',
                              cursor: 'pointer',
                              fontWeight: 'bold',
                              fontSize: '12px',
                              padding: '4px'
                            }}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="liquidacion-modal-footer">
              <button
                className="liquidacion-btn liquidacion-btn-secondary"
                onClick={() => setShowAbonoModal(false)}
                disabled={subiendoAbono}
              >
                Cancelar
              </button>
              <button
                className="liquidacion-btn liquidacion-btn-primary"
                onClick={handleConfirmAbono}
                disabled={subiendoAbono}
              >
                {subiendoAbono ? 'Registrando...' : 'Confirmar Abono'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* SUBMÓDULO DE ASIGNACIÓN DE FONDOS A COMPRAS (CUENTAS POR PAGAR) */}
      {showModalAsignarFondo && (
        <div className="sf-modal-overlay">
          <div className="sf-modal-container" style={{ maxWidth: '850px', width: '90%', borderRadius: '24px', padding: '30px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '25px', borderBottom: '1px solid #e2e8f0', paddingBottom: '15px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#dcfce7', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>💰</div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.4rem', fontWeight: '900', color: '#0f172a' }}>Asignación de Fondos a Compras</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>Módulo de Cuentas por Pagar & Control Financiero</p>
                </div>
              </div>
              <button onClick={() => setShowModalAsignarFondo(false)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '10px', width: '32px', height: '32px', cursor: 'pointer', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><X size={18} /></button>
            </div>

            {/* FORMULARIO DE ASIGNACIÓN */}
            <form onSubmit={ejecutarAsignacionFondoCxp} style={{ backgroundColor: '#f8fafc', padding: '20px', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '25px' }}>
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '15px' }}>
                ➕ Cargar Nueva Asignación de Presupuesto
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '15px', marginBottom: '15px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>MONTO A ASIGNAR ($ USD)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="Ej: 5000.00"
                    value={montoFondoInput}
                    onChange={(e) => setMontoFondoInput(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '1.1rem', fontWeight: '900', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>FECHA DE ASIGNACIÓN</label>
                  <input
                    type="date"
                    required
                    value={fechaFondoInput}
                    onChange={(e) => setFechaFondoInput(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>CONCEPTO / OBSERVACIONES</label>
                  <input
                    type="text"
                    placeholder="Ej: Presupuesto Operativo Compras Semana 30"
                    value={observacionesFondoInput}
                    onChange={(e) => setObservacionesFondoInput(e.target.value)}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button type="submit" disabled={guardandoFondoCxp} style={{ padding: '10px 24px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #10b981, #059669)', color: 'white', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)' }}>
                  {guardandoFondoCxp ? 'Registrando...' : '💾 Registrar Asignación a Compras'}
                </button>
              </div>
            </form>

            {/* TABLA DE HISTORIAL DE ASIGNACIONES */}
            <div>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '1rem', fontWeight: '800', color: '#1e293b' }}>
                📜 Historial de Fondos Asignados a Compras
              </h4>

              <div style={{ maxHeight: '300px', overflowY: 'auto', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                  <thead style={{ backgroundColor: '#f1f5f9', color: '#475569', fontWeight: '800', position: 'sticky', top: 0 }}>
                    <tr>
                      <th style={{ padding: '10px 14px' }}>FECHA</th>
                      <th style={{ padding: '10px 14px' }}>SEMANA</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>MONTO ASIGNADO</th>
                      <th style={{ padding: '10px 14px' }}>ASIGNADO POR</th>
                      <th style={{ padding: '10px 14px' }}>CONCEPTO / OBSERVACIONES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historialFondosCxp.length === 0 ? (
                      <tr>
                        <td colSpan="5" style={{ padding: '25px', textAlign: 'center', color: '#94a3b8' }}>No hay asignaciones de fondos registradas aún.</td>
                      </tr>
                    ) : (
                      historialFondosCxp.map((item, idx) => (
                        <tr key={item.id || idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: idx % 2 === 0 ? 'white' : '#fafafa' }}>
                          <td style={{ padding: '10px 14px', fontWeight: '700', color: '#334155' }}>
                            {item.fecha_asignacion ? String(item.fecha_asignacion).split('T')[0] : (item.created_at ? String(item.created_at).split('T')[0] : '-')}
                          </td>
                          <td style={{ padding: '10px 14px' }}>
                            <span style={{ fontSize: '10px', fontWeight: '800', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '6px' }}>
                              {item.semana_key || 'SEM GLOBAL'}
                            </span>
                          </td>
                          <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: '900', color: '#16a34a', fontSize: '13px' }}>
                            $ {(parseFloat(item.monto_asignado) || 0).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '10px 14px', fontWeight: '600', color: '#475569' }}>
                            {item.usuario_nombre || 'Finanzas CxP'}
                          </td>
                          <td style={{ padding: '10px 14px', color: '#64748b' }}>
                            {item.observaciones || '-'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button onClick={() => setShowModalAsignarFondo(false)} style={{ padding: '8px 20px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f1f5f9', color: '#475569', fontWeight: '700', fontSize: '0.85rem', cursor: 'pointer' }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GESTIÓN DE BANCOS DE LA EMPRESA */}
      {showModalBancos && (
        <div className="sf-modal-overlay" style={{ zIndex: 9999 }}>
          <div className="sf-modal-container" style={{ maxWidth: '900px', width: '92%', borderRadius: '24px', padding: '28px', backgroundColor: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e2e8f0', paddingBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#e0f2fe', color: '#0284c7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>🏦</div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.35rem', fontWeight: '950', color: '#0f172a' }}>Gestión de Bancos y Cuentas de Origen</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>Configure las cuentas bancarias de la empresa para pagos de Cuentas por Pagar</p>
                </div>
              </div>
              <button onClick={() => setShowModalBancos(false)} style={{ background: '#f1f5f9', border: 'none', borderRadius: '50%', width: '36px', height: '36px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={20} color="#64748b" />
              </button>
            </div>

            {/* FORMULARIO DE BANCO */}
            <form onSubmit={handleGuardarBanco} style={{ backgroundColor: '#f8fafc', padding: '20px', borderRadius: '16px', border: '1px solid #e2e8f0', marginBottom: '24px' }}>
              <div style={{ fontSize: '11px', fontWeight: '900', color: '#0369a1', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>{bancoEditandoId ? '✏️ Editar Banco' : '➕ Agregar Nuevo Banco / Cuenta de Origen'}</span>
                {bancoEditandoId && (
                  <button type="button" onClick={abrirCrearBanco} style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline', fontWeight: '700' }}>
                    + Nuevo registro
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>NOMBRE DEL BANCO / MÉTODO *</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Banco Mercantil, Banplus, Morgan Stanley, Zelle..."
                    value={bancoForm.nombre}
                    onChange={(e) => setBancoForm({ ...bancoForm, nombre: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>N° CUENTA / CBU / REFERENCIA</label>
                  <input
                    type="text"
                    placeholder="Ej: 01050149191149098414..."
                    value={bancoForm.cbu}
                    onChange={(e) => setBancoForm({ ...bancoForm, cbu: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace', color: '#0f172a', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>MONEDA *</label>
                  <select
                    value={bancoForm.moneda}
                    onChange={(e) => setBancoForm({ ...bancoForm, moneda: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700', color: '#0f172a', boxSizing: 'border-box', backgroundColor: 'white' }}
                  >
                    <option value="USD">USD ($ Dólares)</option>
                    <option value="VES">VES (Bs. Bolívares)</option>
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '11px', fontWeight: '800', color: '#334155', display: 'block', marginBottom: '6px' }}>TIPO DE CUENTA</label>
                  <select
                    value={bancoForm.tipo}
                    onChange={(e) => setBancoForm({ ...bancoForm, tipo: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', fontWeight: '700', color: '#0f172a', boxSizing: 'border-box', backgroundColor: 'white' }}
                  >
                    <option value="Corriente">Corriente</option>
                    <option value="Ahorro">Ahorro</option>
                    <option value="Zelle">Zelle / Digital</option>
                    <option value="Custodia">Custodia USD</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '700', color: '#334155' }}>
                  <input
                    type="checkbox"
                    checked={bancoForm.activo}
                    onChange={(e) => setBancoForm({ ...bancoForm, activo: e.target.checked })}
                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                  />
                  <span>Banco Activo para Operaciones</span>
                </label>

                <div style={{ display: 'flex', gap: '10px' }}>
                  {bancoEditandoId && (
                    <button type="button" onClick={abrirCrearBanco} style={{ padding: '8px 16px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#475569', fontWeight: '700', fontSize: '0.82rem', cursor: 'pointer' }}>
                      Cancelar
                    </button>
                  )}
                  <button type="submit" disabled={guardandoBanco} style={{ padding: '9px 22px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #0284c7, #0369a1)', color: 'white', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer', boxShadow: '0 2px 6px rgba(2, 132, 199, 0.3)' }}>
                    {guardandoBanco ? 'Guardando...' : (bancoEditandoId ? '💾 Actualizar Banco' : '💾 Guardar Banco')}
                  </button>
                </div>
              </div>
            </form>

            {/* TABLA DE BANCOS REGISTRADOS */}
            <div>
              <h4 style={{ margin: '0 0 12px 0', fontSize: '0.95rem', fontWeight: '900', color: '#1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>🏛️ Cuentas Bancarias Registradas ({bancos.length})</span>
              </h4>

              <div style={{ maxHeight: '300px', overflowY: 'auto', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                  <thead style={{ backgroundColor: '#1e293b', color: 'white', fontWeight: '800', position: 'sticky', top: 0 }}>
                    <tr>
                      <th style={{ padding: '10px 14px' }}>BANCO / MÉTODO</th>
                      <th style={{ padding: '10px 14px' }}>MONEDA</th>
                      <th style={{ padding: '10px 14px' }}>N° CUENTA / CBU</th>
                      <th style={{ padding: '10px 14px' }}>TIPO</th>
                      <th style={{ padding: '10px 14px' }}>ESTATUS</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>ACCIONES</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bancos.length === 0 ? (
                      <tr>
                        <td colSpan="6" style={{ padding: '25px', textAlign: 'center', color: '#94a3b8' }}>No hay bancos o cuentas de origen registradas.</td>
                      </tr>
                    ) : (
                      bancos.map((b, idx) => {
                        const isActivo = b.activo !== false;
                        return (
                          <tr key={b.id || idx} style={{ borderBottom: '1px solid #f1f5f9', backgroundColor: isActivo ? 'white' : '#f8fafc' }}>
                            <td style={{ padding: '10px 14px', fontWeight: '800', color: '#0f172a' }}>
                              {b.nombre}
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ fontSize: '10px', fontWeight: '900', padding: '2px 8px', borderRadius: '6px', backgroundColor: b.moneda === 'USD' ? '#dcfce7' : '#eff6ff', color: b.moneda === 'USD' ? '#15803d' : '#1d4ed8', border: `1px solid ${b.moneda === 'USD' ? '#bbf7d0' : '#bfdbfe'}` }}>
                                {b.moneda || 'USD'}
                              </span>
                            </td>
                            <td style={{ padding: '10px 14px', fontFamily: 'monospace', color: '#334155', fontWeight: '700' }}>
                              {b.cbu || '—'}
                            </td>
                            <td style={{ padding: '10px 14px', color: '#64748b', fontWeight: '600' }}>
                              {b.tipo || 'Corriente'}
                            </td>
                            <td style={{ padding: '10px 14px' }}>
                              <span style={{ fontSize: '10px', fontWeight: '800', padding: '2px 8px', borderRadius: '6px', backgroundColor: isActivo ? '#dcfce7' : '#fee2e2', color: isActivo ? '#166534' : '#991b1b' }}>
                                {isActivo ? '✅ ACTIVO' : '🚫 INACTIVO'}
                              </span>
                            </td>
                            <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                              <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => abrirEditarBanco(b)}
                                  style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#0284c7', cursor: 'pointer', fontWeight: '800' }}
                                  title="Editar Banco"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleActivoBanco(b)}
                                  style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', color: isActivo ? '#d97706' : '#16a34a', cursor: 'pointer', fontWeight: '800' }}
                                  title={isActivo ? 'Desactivar Banco' : 'Activar Banco'}
                                >
                                  <RefreshCw size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => eliminarBancoModal(b.id, b.nombre)}
                                  style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #fca5a5', background: '#fef2f2', color: '#dc2626', cursor: 'pointer', fontWeight: '800' }}
                                  title="Eliminar Banco"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '20px' }}>
              <button onClick={() => setShowModalBancos(false)} style={{ padding: '9px 24px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f1f5f9', color: '#475569', fontWeight: '800', fontSize: '0.85rem', cursor: 'pointer' }}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LiquidacionFacturas;
