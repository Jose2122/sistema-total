import React, { useState, useEffect, useCallback, useMemo, Component } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

// === ERROR BOUNDARY — evita pantalla en blanco por crashes internos ===
class TicketErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { hasError: false, error: null }; }
  static getDerivedStateFromError(error) { return { hasError: true, error }; }
  componentDidCatch(error, info) { console.error('[TicketExpress] Error capturado:', error, info); }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', textAlign: 'center', color: '#ef4444' }}>
          <h3>⚠️ Error al cargar el módulo de Ticket de Pago</h3>
          <p style={{ color: '#64748b', fontSize: '0.85rem' }}>{this.state.error?.message}</p>
          <button onClick={() => this.setState({ hasError: false, error: null })}
            style={{ marginTop: '16px', padding: '10px 24px', background: '#0f172a', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
            🔄 Reintentar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
import { supabase } from './supabaseClient';
import { obtenerAprobadorEfectivo } from './utils/delegationUtils';
import {
  Plus,
  Trash2,
  FileText,
  Upload,
  ArrowLeft,
  CheckCircle2,
  Search,
  Filter,
  User,
  History,
  FileImage,
  Loader2,
  Eye,
  Calendar,
  Copy,
  Ticket,
  Hash,
  MessageSquare,
  FileDown,
  Diamond,
  X,
  Camera,
  Clock
} from 'lucide-react';
import { format, getWeek } from 'date-fns';
import toast from 'react-hot-toast';
import { compressImage } from './utils/compressImage';
import { subirArchivoAVps } from './services/uploadService';
import './TicketExpress.css';

const obtenerNombreDeUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('data:image/')) return 'Soporte (Imagen)';
  if (url.startsWith('data:application/pdf')) return 'Soporte (PDF)';
  if (url.startsWith('data:')) return 'Soporte';
  try {
    const parts = url.split('/');
    const last = parts[parts.length - 1];
    return decodeURIComponent(last.split('?')[0]);
  } catch (e) {
    return 'Soporte';
  }
};

const parsearFacturaUrls = (facturaUrlField) => {
  if (!facturaUrlField) return [];
  
  let rawItems = [];
  
  const extractRaw = (field) => {
    if (!field) return;
    if (Array.isArray(field)) {
      field.forEach(item => extractRaw(item));
    } else if (typeof field === 'string') {
      const trimmed = field.trim();
      if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
        try {
          const parsed = JSON.parse(trimmed);
          extractRaw(parsed);
        } catch (e) {
          rawItems.push(trimmed);
        }
      } else {
        rawItems.push(trimmed);
      }
    } else if (typeof field === 'object' && field !== null) {
      rawItems.push(field);
    }
  };

  extractRaw(facturaUrlField);

  return rawItems.map(item => {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.startsWith('{')) {
        try {
          const obj = JSON.parse(trimmed);
          if (obj.url) {
            let name = obj.name || obj.etiqueta || '';
            if (!name || name.startsWith('data:') || name === 'Archivo sin etiqueta') {
              name = obtenerNombreDeUrl(obj.url);
            }
            return {
              url: obj.url,
              name
            };
          }
        } catch (e) {}
      }
      return {
        url: trimmed,
        name: obtenerNombreDeUrl(trimmed)
      };
    } else if (typeof item === 'object' && item !== null && item.url) {
      let name = item.name || item.etiqueta || '';
      if (!name || name.startsWith('data:') || name === 'Archivo sin etiqueta') {
        name = obtenerNombreDeUrl(item.url);
      }
      return {
        url: item.url,
        name
      };
    }
    return null;
  }).filter(item => item && typeof item.url === 'string' && item.url.trim().length > 10);
};

const TicketExpress = ({ isOpen = false, onClose = null, datosPredefinidos = null, onSuccess = null, currentUser: currentUserProp = null }) => {
  // --- ESTADOS DE CONTROL ---
  const [showModal, setShowModal] = useState(isOpen);
  const [loading, setLoading] = useState(false);
  const [historial, setHistorial] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [currentUser, setCurrentUser] = useState(currentUserProp);
  const [verTodos, setVerTodos] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [verJustificacion, setVerJustificacion] = useState(false);
  const [mostrarSoportes, setMostrarSoportes] = useState(false);
  const [filtroStatus, setFiltroStatus] = useState('Todos');
  const [filtroGerencia, setFiltroGerencia] = useState('Todos');
  const [gerenciasBaseDatos, setGerenciasBaseDatos] = useState([]);
  const [mostrarTimeline, setMostrarTimeline] = useState(false);
  const [ticketOriginal, setTicketOriginal] = useState(null);

  // --- LÓGICA DE SIGLAS GERENCIA ---
  const obtenerSiglas = (nombreGerencia) => {
    if (!nombreGerencia) return '---';
    const norm = nombreGerencia.trim().toLowerCase();
    if (norm.startsWith('estimac') || norm.startsWith('estimación')) {
      return 'EST';
    }
    const matchDB = gerenciasBaseDatos.find(g => (g.nombre || '').trim().toLowerCase() === norm);
    if (matchDB && matchDB.abreviatura) return matchDB.abreviatura;

    const mapeo = {
      "Administración Maracaibo": "ADM-MCB",
      "Administración El Tigre": "ADM-TG",
      "Operaciones": "OPE",
      "Mantenimiento": "MTT",
      "Seguridad": "SHA",
      "SIAHO": "SHA",
      "Recursos Humanos": "RRH",
      "Estimación": "EST",
      "Estimacion": "EST",
      "Estimación y Control": "EST",
      "Estimacion y Control": "EST",
      "Estimación y Control Interno": "EST",
      "Estimacion y Control Interno": "EST",
      "Estimaciones": "EST",
      "Estimaciónes": "EST",
      "Estimaciones y Control": "EST",
      "Estimaciónes y Control": "EST",
      "Estimaciones y Control Interno": "EST",
      "Estimaciónes y Control Interno": "EST",
      "Almacén": "ALM",
      "Dirección Corporativa": "DC",
      "Gerencia General": "GG",
      "Servicios Generales": "SVG",
      "Contabilidad": "CNT",
      "Compras": "CMP"
    };
    return mapeo[nombreGerencia] || "GER";
  };

  const getInitials = (nombre, apellido) => {
    return `${nombre?.charAt(0) || ''}${apellido?.charAt(0) || ''}`.toUpperCase();
  };

  const getWeekNumber = (d) => {
    const date = new Date(d);
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + 3 - (date.getDay() + 6) % 7);
    const week1 = new Date(date.getFullYear(), 0, 4);
    return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
  };

  const esPrivilegiado = useMemo(() => {
    if (!currentUser) return false;
    const emailLower = (currentUser.correo || '').toLowerCase();
    const deptoUpper = (currentUser.departamento || '').toUpperCase();
    return emailLower === 'jcontreras.totalclean@gmail.com' ||
      emailLower === 'cvega@totalclean.com.ve' ||
      emailLower === 'karincmm1@gmail.com' ||
      deptoUpper.includes('ADMINISTRACIÓN') ||
      deptoUpper === 'RECURSOS HUMANOS' ||
      deptoUpper === 'CONTABILIDAD';
  }, [currentUser]);

  const esGerenteAprobador = useMemo(() => {
    if (!currentUser) return false;
    const rolUpper = (currentUser.rol || '').toUpperCase();
    const esAdminReal = currentUser.esSuperAdmin || currentUser.esAdminReal || currentUser.esAdminGlobal;
    return (
      rolUpper.includes('GERENTE') ||
      rolUpper.includes('COORDINADOR') ||
      rolUpper.includes('DIRECTOR') ||
      rolUpper.includes('PROYECTO') ||
      rolUpper.includes('ÁREA') ||
      rolUpper.includes('AREA') ||
      rolUpper.includes('ADMIN') ||
      esAdminReal
    );
  }, [currentUser]);

  const esGerente = esGerenteAprobador;

  // --- DATA MAESTRA ---
  const [centrosCosto, setCentrosCosto] = useState([]);
  const [todasClasificaciones, setTodasClasificaciones] = useState([]);
  const [todasCategorias, setTodasCategorias] = useState([]);

  // --- FORMULARIO ---
  const [form, setForm] = useState({
    fecha: new Date().toISOString().split('T')[0],
    departamento: '',
    gerente: '',
    solicitante: '',
    solicitud_ref: '',
    clasificacion_admin: '',
    centro_costo: '',
    justificacion: '',
    justificacion_detallada: '',
    con_iva: true,
    prioridad: 'Normal',
    partidas: [{
      id: Date.now(),
      cc: '',
      clasificacion: '',
      categoria: '',
      cantidad: 1,
      cantidad_pedida: 1,
      cantidad_comprada: 0,
      cantidad_pendiente: 1,
      unidad: 'UNID',
      descripcion: '',
      beneficiario: '',
      pu: '',
      total: 0,
      pago_realizado: false
    }],
    facturas_url: [],
    status: 'EMITIDO'
  });

  const [bancosDisponibles, setBancosDisponibles] = useState([]);

  const [idControlAutomatico, setIdControlAutomatico] = useState('TP-GER-26-0000');

  const calcularSiguienteCodigoTicket = useCallback(async (deptoValor, solicitudRefValor) => {
    const sigla = obtenerSiglas(deptoValor);
    const aa = new Date().getFullYear().toString().slice(-2);

    // 1. Verificar si viene de una Requisición (RR)
    if (solicitudRefValor && solicitudRefValor.startsWith('RR-')) {
      const partesRR = solicitudRefValor.split('-');
      if (partesRR.length >= 4) {
        const numRR = partesRR[partesRR.length - 1];
        return `TP-${sigla}-${aa}-${numRR}`;
      }
    }

    // 2. Si es directo, calcular el máximo numérico real (evita error de orden alfabético 999 vs 1000)
    const { data } = await supabase
      .from('tickets_directos')
      .select('codigo_control')
      .like('codigo_control', `TP-${sigla}-${aa}-%`)
      .limit(2000);

    let max = 0;
    (data || []).forEach((row) => {
      const partes = String(row.codigo_control || '').split('-');
      if (partes.length >= 4) {
        const num = parseInt(partes[partes.length - 1], 10);
        if (!isNaN(num) && num > max) max = num;
      }
    });

    const correlativo = String(max + 1).padStart(3, '0');
    return `TP-${sigla}-${aa}-${correlativo}`;
  }, []);

  useEffect(() => {
    const generarID = async () => {
      if (isEditing) return;
      const nextCode = await calcularSiguienteCodigoTicket(
        currentUser?.departamento || form.departamento,
        form.solicitud_ref
      );
      setIdControlAutomatico(nextCode);
    };
    generarID();
  }, [form.departamento, form.solicitud_ref, currentUser, isEditing, calcularSiguienteCodigoTicket]);

  useEffect(() => {
    if (isOpen) setShowModal(true);
  }, [isOpen]);

  useEffect(() => {
    if (!showModal && onClose) onClose();
  }, [showModal, onClose]);

  const datosCargadosRef = React.useRef(false);

  useEffect(() => {
    if (datosPredefinidos && isOpen && !datosCargadosRef.current) {
      try {
        console.log("[TicketExpress] Aplicando datos predefinidos:", datosPredefinidos);
        if (datosPredefinidos.isExistingTicket) {
          setIsEditing(true);
          const t = datosPredefinidos.ticket;
          setTicketOriginal(t);
          const factUrls = Array.isArray(t.factura_url) ? t.factura_url : (t.factura_url ? [t.factura_url] : []);
          setForm({
            id: t.id,
            fecha: t.fecha_emision ? t.fecha_emision.substring(0, 10) : '',
            gerente: t.gerente_nombre,
            solicitante: t.gerente_nombre,
            departamento: t.departamento,
            usuario_id: t.usuario_id,
            partidas: t.items || [],
            facturas_url: factUrls,
            status: t.status,
            id_control: t.codigo_control,
            solicitud_ref: t.solicitud_ref || '',
            clasificacion_admin: t.clasificacion_admin || '',
            justificacion: t.justificacion || '',
            justificacion_detallada: t.items?.[0]?.justificacion_detallada || t.justificacion || '',
            centro_costo: t.centro_costo || t.items?.[0]?.cc || '',
            con_iva: t.con_iva !== false,
            prioridad: t.prioridad || 'Normal'
          });
          const hasSoportes = parsearFacturaUrls(factUrls).length > 0;
          setMostrarSoportes(hasSoportes);
          const obsValue = t.justificacion || '';
          const hasJustificacion = !!obsValue && obsValue.trim() !== '';
          setVerJustificacion(hasJustificacion);
        } else {
          setIsEditing(false);
          setMostrarSoportes(false);
          setVerJustificacion(false);
          setForm(prev => {
            const partidas = (datosPredefinidos.partidasSeleccionadas && Array.isArray(datosPredefinidos.partidasSeleccionadas))
              ? datosPredefinidos.partidasSeleccionadas.map(p => {
                const cant = (p.cantidad !== undefined) ? Number(p.cantidad) : (p.cant !== undefined ? Number(p.cant) : 1);
                return {
                  id: p.id || Date.now() + Math.random(),
                  cc: p.cc || p.centro_costo || '',
                  clasificacion: p.clasificacion || p.clasif || '',
                  categoria: p.categoria || p.cat || '',
                  cantidad: cant,
                  cantidad_pedida: cant,
                  cantidad_comprada: 0,
                  cantidad_pendiente: cant,
                  unidad: p.unidad || p.uni || 'UNID',
                  descripcion: p.descripcion || p.desc || '',
                  beneficiario: p.beneficiario || p.ben || '',
                  pu: Number(p.puUsd || p.puBs || p.pu || 0),
                  puBs: Number(p.puBs || 0),
                  puUsd: Number(p.puUsd || 0),
                  metodo_pago_actual: p.puBs > 0 ? '$ / BS' : '$ / $',
                  total: (Number(p.puUsd || p.puBs || p.pu || 0)) * cant,
                  pago_realizado: false
                };
              })
              : prev.partidas;

            return {
              ...prev,
              fecha: datosPredefinidos.fecha || prev.fecha,
              departamento: datosPredefinidos.gerencia || prev.departamento,
              solicitante: datosPredefinidos.solicitante || prev.solicitante,
              solicitud_ref: datosPredefinidos.solicitud_ref || '',
              centro_costo: partidas[0]?.cc || '',
              justificacion: datosPredefinidos.observaciones || datosPredefinidos.justificacion || '',
              prioridad: datosPredefinidos.prioridad || prev.prioridad || 'Normal',
              partidas
            };
          });
        }
        datosCargadosRef.current = true;
      } catch (err) {
        console.error("[TicketExpress] Error al mapear datos predefinidos:", err);
      }
    }
    if (!isOpen) {
      datosCargadosRef.current = false;
      setMostrarTimeline(false);
      setTicketOriginal(null);
    }
  }, [datosPredefinidos, isOpen]);

  useEffect(() => {
    const buscarGerente = async () => {
      if (!form.departamento || form.departamento === '') return;
      try {
        const { data, error } = await supabase
          .from('perfiles')
          .select('nombre, apellido')
          .eq('departamento', form.departamento)
          .eq('rol', 'Gerente')
          .limit(1)
          .maybeSingle();
        if (!error && data) {
          setForm(prev => ({ ...prev, gerente: `${data.nombre} ${data.apellido}` }));
        }
      } catch (err) {
        // Ignorar si no hay gerente registrado para ese departamento
      }
    };
    if (form.departamento && !isEditing) {
      buscarGerente();
    }
  }, [form.departamento, isEditing]);


  const unidades = ["UNID", "KG", "LTS", "SERV", "SG", "BOLSAS", "PZA"];

  // --- CARGAR SESIÓN Y PERFIL ---
  const cargarUsuario = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: perfil } = await supabase
          .from('perfiles')
          .select('*')
          .eq('id', user.id)
          .single();

        const emailLower = (user.email || '').toLowerCase();
        const esSuperAdmin = emailLower === 'jcontreras.totalclean@gmail.com';
        const esAdminReal = esSuperAdmin ||
          emailLower === 'cvega@totalclean.com.ve' ||
          emailLower === 'karincmm1@gmail.com';

        const userInfo = {
          id: user.id,
          nombre: perfil ? `${perfil.nombre || ''} ${perfil.apellido && String(perfil.apellido).toLowerCase() !== 'undefined' ? perfil.apellido : ''}`.trim() : emailLower.split('@')[0],
          correo: emailLower,
          departamento: perfil ? perfil.departamento : 'General',
          rol: perfil ? perfil.rol : 'Gerente',
          esSuperAdmin,
          esAdminReal,
          esAdminGlobal: esAdminReal || perfil?.rol === 'Gerente General' || perfil?.rol === 'Administrador'
        };

        setCurrentUser(userInfo);
        
        // Solo inicializar los valores de creación de formulario si no estamos viendo detalles
        setForm(prev => {
          if (prev.id) return prev; // Si ya tiene ID, es un ticket existente, no sobreescribir datos
          return {
            ...prev,
            gerente: userInfo.nombre,
            solicitante: userInfo.nombre,
            departamento: userInfo.departamento,
            usuario_id: userInfo.id
          };
        });
      }
    } catch (err) {
      console.error('Error cargando usuario en TicketExpress:', err.message);
    }
  }, []);

  // --- CARGAR DATA MAESTRA ---
  const cargarDataMaestra = useCallback(async () => {
    const { data: dataCC } = await supabase.from('maestros_centros_costo').select('id, nombre').eq('activo', true).order('nombre');
    if (dataCC) setCentrosCosto(dataCC);

    const { data: dataClas } = await supabase
      .from('maestros_clasificaciones')
      .select('id, nombre, centro_costo_id')
      .eq('activo', true);

    if (dataClas) {
      setTodasClasificaciones(dataClas.map(c => ({
        id: c.id,
        nombre: c.nombre,
        padreId: c.centro_costo_id
      })));
    }

    const { data: dataSub } = await supabase
      .from('maestros_sub_clasificaciones')
      .select('id, nombre, clasificacion_id')
      .eq('activo', true);

    if (dataSub) {
      setTodasCategorias(dataSub.map(s => ({
        id: s.id,
        nombre: s.nombre,
        padreId: s.clasificacion_id
      })));
    }

    const { data: dataBancos } = await supabase.from('bancos').select('*').eq('activo', true).order('nombre');
    if (dataBancos) setBancosDisponibles(dataBancos);

    const { data: dataGer } = await supabase.from('cat_gerencias').select('*').order('nombre');
    if (dataGer) setGerenciasBaseDatos(dataGer);
  }, []);

  // --- CARGAR HISTORIAL ---
  const cargarHistorial = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      let query = supabase.from('tickets_directos').select('*'); // Usar select(*) para evitar campos faltantes en el detalle

      // Si es Admin Global y tiene "Ver Todos" activado, NO filtra
      const esVistaTotal = currentUser.esAdminGlobal && verTodos;

      if (!esVistaTotal) {
        if (currentUser.esAdminGlobal || currentUser.rol === 'Gerente General') {
          // Admin global sin "Ver Todos" o Gerente General: ven todo de todas formas
          // No aplicamos filtro
        } else if (
          currentUser.rol === 'Gerente' ||
          currentUser.rol === 'Coordinador' ||
          currentUser.rol === 'Administrador' ||
          currentUser.rol === 'Analista' ||
          (currentUser.rol || '').toLowerCase().includes('gerente') ||
          (currentUser.rol || '').toLowerCase().includes('analista') ||
          (currentUser.rol || '').toLowerCase().includes('coordinador')
        ) {
          const depto = String(currentUser.departamento || '').trim();
          const deptoUp = depto.toUpperCase();
          const filtros = [`usuario_id.eq.${currentUser.id}`];
          if (depto) filtros.push(`departamento.ilike.%${depto}%`);
          if (deptoUp.includes('RECURSOS HUMANOS') || deptoUp.includes('RRHH') || deptoUp.includes('RRLL')) {
            filtros.push('departamento.ilike.%recursos humanos%', 'departamento.ilike.%rrhh%', 'departamento.ilike.%rrll%');
          }
          query = query.or(filtros.join(','));
        } else {
          query = query.eq('usuario_id', currentUser.id);
        }
      }

      const { data, error } = await query.order('fecha_emision', { ascending: false }).limit(500);
      if (error) throw error;
      setHistorial(data || []);
    } catch (err) {
      console.error("Error historial:", err.message);
    } finally {
      setLoading(false);
    }
  }, [currentUser, verTodos]);

  useEffect(() => {
    if (!currentUserProp) {
      cargarUsuario();
    } else {
      setCurrentUser(currentUserProp);
    }
    cargarDataMaestra();
  }, [currentUserProp, cargarUsuario, cargarDataMaestra]);

  useEffect(() => {
    if (currentUser) cargarHistorial();
  }, [currentUser, cargarHistorial, verTodos]);

  // --- MANEJADORES DE FORMULARIO ---
  const manejarCambioPartida = (index, campo, valor) => {
    const nuevas = [...form.partidas];
    let valorFinal = valor;

    // BLOQUEO DE NEGATIVOS
    if (['cantidad', 'cant', 'pu'].includes(campo)) {
      valorFinal = Math.max(0, parseFloat(valor) || 0);
    }

    nuevas[index][campo] = valorFinal;

    if (campo === 'cc') { nuevas[index].clasificacion = ''; nuevas[index].categoria = ''; }
    if (campo === 'clasificacion') { nuevas[index].categoria = ''; }

    if (['cantidad', 'cant', 'pu'].includes(campo)) {
      const c = parseFloat(nuevas[index].cantidad || nuevas[index].cant) || 0;
      const p = parseFloat(nuevas[index].pu) || 0;
      nuevas[index].total = c * p;
    }
    setForm({ ...form, partidas: nuevas });
  };

  const manejarCambioPago = (index, valor) => {
    const nuevas = [...form.partidas];
    nuevas[index].pago_realizado = valor;

    let nuevoStatus = form.status;
    if (valor && form.status === 'EMITIDO') {
      nuevoStatus = 'PAGADO';
    } else if (!nuevas.some(p => p.pago_realizado)) {
      nuevoStatus = 'EMITIDO';
    }

    setForm({ ...form, partidas: nuevas, status: nuevoStatus });
  };

  const añadirRenglon = () => {
    setForm({
      ...form,
      partidas: [...form.partidas, {
        id: Date.now(),
        cc: '',
        clasificacion: '',
        categoria: '',
        cantidad: 1,
        cantidad_pedida: 1,
        cantidad_comprada: 0,
        cantidad_pendiente: 1,
        unidad: 'UNID',
        descripcion: '',
        beneficiario: '',
        pu: '',
        total: 0,
        pago_realizado: false
      }]
    });
  };

  const eliminarRenglon = (id) => {
    if (form.partidas.length > 1) {
      setForm({ ...form, partidas: form.partidas.filter(p => p.id !== id) });
    }
  };

  // --- ADJUNTAR SOPORTE ---
  const manejarSubidaSoporte = async (e) => {
    const originalFile = e.target.files[0];
    if (!originalFile) return;

    setLoading(true);
    try {
      if (originalFile.size > 15 * 1024 * 1024) {
        toast.error("El archivo supera el límite de 15MB. Por favor, redúzcalo antes de subirlo.");
        setLoading(false);
        return;
      }

      // Subida a VPS con compresión automática y nomenclatura sanitaria
      const uploadRes = await subirArchivoAVps(originalFile, {
        requisicionId: form.id_control || form.codigo_control || (form.id ? `TP-${form.id}` : 'TP'),
        nroFactura: 'SOPORTE',
        nombreArticulo: form.partidas?.[0]?.descripcion || 'Pago'
      });

      const publicUrl = uploadRes.url;
      const nuevasUrls = [...(form.facturas_url || []), publicUrl];
      setForm(prev => ({ ...prev, facturas_url: nuevasUrls }));
      setMostrarSoportes(true);

      // Si estamos en modo "Ver Detalle" (isEditing), actualizamos la BD de inmediato
      if (isEditing && form.id) {
        const { error: updateError } = await supabase
          .from('tickets_directos')
          .update({ factura_url: nuevasUrls })
          .eq('id', form.id);

        if (updateError) throw updateError;
        toast.success("Soporte guardado en servidor VPS");
        cargarHistorial();
      } else {
        toast.success("Soporte adjuntado con éxito");
      }
    } catch (err) {
      toast.error("Error subiendo soporte: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const eliminarSoporte = async (index) => {
    const nuevasUrls = form.facturas_url.filter((_, idx) => idx !== index);
    setForm(prev => ({ ...prev, facturas_url: nuevasUrls }));
    const hasSoportes = nuevasUrls.length > 0;
    setMostrarSoportes(hasSoportes);

    if (isEditing && form.id) {
      try {
        const { error } = await supabase
          .from('tickets_directos')
          .update({ factura_url: nuevasUrls })
          .eq('id', form.id);
        if (error) throw error;
        toast.success("Soporte eliminado");
        cargarHistorial();
      } catch (err) {
        toast.error("Error al eliminar soporte de BD: " + err.message);
      }
    } else {
      toast.success("Soporte quitado");
    }
  };

  // --- CALCULAR TOTALES ---
  const subtotalTotal = useMemo(() => {
    return form.partidas.reduce((acc, p) => acc + (parseFloat(p.total) || 0), 0);
  }, [form.partidas]);

  const totalGeneral = subtotalTotal * (form.con_iva !== false ? 1.16 : 1.00);

  // --- EMITIR TICKET ---
  const emitirTicket = async () => {
    if (!form.partidas.every(p => p.cc && p.clasificacion && p.categoria && p.cantidad && p.unidad && p.descripcion)) {
      return toast.error("Error: Todas las filas deben tener Centro de Costo, Clasificación, Categoría, Cantidad, Unidad y Descripción.");
    }

    if (!form.justificacion_detallada) {
      return toast.error("La Justificación del Pago es obligatoria.");
    }

    // VALIDACIÓN DE CC ÚNICO
    const ccsUnicos = [...new Set(form.partidas.map(p => p.cc).filter(cc => cc))];
    if (ccsUnicos.length > 1) {
      return toast.error("No se pueden mezclar Centros de Costos en un mismo Ticket de Pago. Por favor, genere un ticket por separado.");
    }

    setLoading(true);
    try {
      // Garantizar que contemos con el usuario autenticado activo (incluso si no llegó por props)
      let activeUser = currentUser;
      if (!activeUser || !activeUser.id) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            const { data: perfil } = await supabase.from('perfiles').select('*').eq('id', user.id).maybeSingle();
            activeUser = {
              id: user.id,
              nombre: perfil ? `${perfil.nombre || ''} ${perfil.apellido && String(perfil.apellido).toLowerCase() !== 'undefined' ? perfil.apellido : ''}`.trim() : (user.email || '').split('@')[0],
              correo: user.email,
              departamento: perfil?.departamento || form.departamento || 'General',
              rol: perfil?.rol || 'Usuario',
              esSuperAdmin: user.email === 'jcontreras.totalclean@gmail.com',
              esAdminReal: user.email === 'jcontreras.totalclean@gmail.com' || user.email === 'cvega@totalclean.com.ve',
              esAdminGlobal: user.email === 'jcontreras.totalclean@gmail.com' || user.email === 'cvega@totalclean.com.ve' || perfil?.rol === 'Gerente General'
            };
            setCurrentUser(activeUser);
          }
        } catch (eAuth) {
          console.warn("[TicketExpress] Error recuperando sesión en emitirTicket:", eAuth);
        }
      }

      const userId = activeUser?.id || null;
      const userNombre = activeUser?.nombre || form.solicitante || 'Usuario';
      const userDept = activeUser?.departamento || form.departamento || '';
      const rolCreatorUpper = (activeUser?.rol || '').toUpperCase();

      const esGerenteAreaOProyecto = Boolean(
        (rolCreatorUpper.includes('GERENTE') && !rolCreatorUpper.includes('GENERAL')) ||
        rolCreatorUpper.includes('PROYECTO') ||
        rolCreatorUpper.includes('ÁREA') ||
        rolCreatorUpper.includes('AREA') ||
        activeUser?.esSuperAdmin === true ||
        activeUser?.esAdminReal === true
      );

      // Buscar ID del Gerente General como último recurso si no hay gerente de área
      let ggId = null;
      try {
        const { data: ggData } = await supabase
          .from('perfiles')
          .select('id')
          .eq('correo', 'cvega@totalclean.com.ve')
          .limit(1);
        if (ggData && ggData.length > 0) {
          ggId = ggData[0].id;
        } else {
          const { data: ggRolData } = await supabase
            .from('perfiles')
            .select('id')
            .ilike('rol', '%gerente general%')
            .limit(1);
          if (ggRolData && ggRolData.length > 0) {
            ggId = ggRolData[0].id;
          }
        }
      } catch (err) {
        console.error("Error al obtener Gerente General:", err);
      }

      const cc = form.centro_costo || form.partidas?.[0]?.cc || null;
      let targetAprobadorId = null;

      // Si el creador no es Gerente de Área/Proyecto (Analistas y Coordinadores cuentan como analista),
      // se busca el gerente principal o de proyecto correspondiente a su disciplina:
      if (!esGerenteAreaOProyecto) {
        const deptoNormalizado = (form.departamento || userDept).trim().toLowerCase();

        if (deptoNormalizado.includes('operac')) {
          // En Operaciones, buscar gerente de proyecto de la obra (CC)
          if (cc) {
            const { data: gerentesProyecto } = await supabase
              .from('perfiles')
              .select('id')
              .contains('obras_asignadas', [cc])
              .ilike('rol', '%proyecto%')
              .limit(1);
            if (gerentesProyecto && gerentesProyecto.length > 0 && gerentesProyecto[0]?.id) {
              targetAprobadorId = gerentesProyecto[0].id;
            }
          }
          // Si no se asignó un gerente de proyecto para esa obra, buscar gerente de operaciones
          if (!targetAprobadorId) {
            const { data: gOperaciones } = await supabase
              .from('perfiles')
              .select('id')
              .ilike('departamento', '%operac%')
              .ilike('rol', '%gerente%')
              .not('rol', 'ilike', '%general%')
              .limit(1);
            if (gOperaciones && gOperaciones.length > 0 && gOperaciones[0]?.id) {
              targetAprobadorId = gOperaciones[0].id;
            }
          }
          if (!targetAprobadorId) {
            targetAprobadorId = activeUser?.gerente_directo_id || ggId;
          }
        } else if (deptoNormalizado.includes('estimac')) {
          // En Estimaciones, el gerente directo para aprobaciones es Karin Machado (karincmm1@gmail.com)
          try {
            const { data: karinData } = await supabase
              .from('perfiles')
              .select('id')
              .eq('correo', 'karincmm1@gmail.com')
              .limit(1);
            if (karinData && karinData.length > 0 && karinData[0]?.id) {
              targetAprobadorId = karinData[0].id;
            }
          } catch (e) {
            console.error("Error al buscar a Karin Machado:", e);
          }
          if (!targetAprobadorId) {
            targetAprobadorId = activeUser?.gerente_directo_id || ggId;
          }
        } else {
          // Lógica para otros departamentos: buscar Gerente de Proyecto o Gerente de Área
          targetAprobadorId = activeUser?.gerente_directo_id || null;

          if (!targetAprobadorId && cc) {
            const { data: gerentesProyecto } = await supabase
              .from('perfiles')
              .select('id')
              .contains('obras_asignadas', [cc])
              .ilike('rol', '%proyecto%')
              .limit(1);
            if (gerentesProyecto && gerentesProyecto.length > 0 && gerentesProyecto[0]?.id) {
              targetAprobadorId = gerentesProyecto[0].id;
            }
          }

          if (!targetAprobadorId && userDept) {
            const { data: gerentesDepto } = await supabase
              .from('perfiles')
              .select('id')
              .eq('departamento', userDept)
              .ilike('rol', '%gerente%')
              .not('rol', 'ilike', '%general%')
              .limit(1);
            if (gerentesDepto && gerentesDepto.length > 0 && gerentesDepto[0]?.id) {
              targetAprobadorId = gerentesDepto[0].id;
            }
          }

          if (!targetAprobadorId) {
            targetAprobadorId = ggId;
          }
        }
      }

      // Escalación automática si el gerente asignado se encuentra de vacaciones
      if (targetAprobadorId) {
        try {
          const { data: todosPerfiles } = await supabase.from('perfiles').select('*');
          const resEfectivo = obtenerAprobadorEfectivo(targetAprobadorId, todosPerfiles || []);
          if (resEfectivo && resEfectivo.id) {
            targetAprobadorId = resEfectivo.id;
          }
        } catch (errVac) {
          console.error("Error al resolver aprobador efectivo por vacaciones:", errVac);
        }
      }

      // Si es Analista, Coordinador u otro cargo operativo, requiere aprobación previa
      let initialStatus = 'Pendiente Aprobación';
      let apArea = false;
      let apGeneral = false;
      let nArea = null;
      let fArea = null;
      let nGeneral = null;
      let fGeneral = null;
      let finalAprobadorId = targetAprobadorId;
      let finalAprobadoPor = null;
      let finalFechaAprobacion = null;

      if (esGerenteAreaOProyecto) {
        initialStatus = 'EMITIDO';
        apArea = true;
        apGeneral = true;
        nArea = userNombre;
        fArea = new Date().toISOString();
        nGeneral = 'Auto-Aprobado (Gerente)';
        fGeneral = new Date().toISOString();
        finalAprobadorId = null;
        finalAprobadoPor = userId;
        finalFechaAprobacion = new Date().toISOString();
      }

      // Recalcular correlativo fresco al momento exacto de emitir (evita duplicados cuando se emiten varios seguidos o en paralelo)
      let codigoFresco = await calcularSiguienteCodigoTicket(
        form.departamento || userDept,
        form.solicitud_ref
      );

      const basePayload = {
        usuario_id: userId,
        gerente_nombre: form.solicitante || userNombre,
        departamento: form.departamento || userDept,
        fecha_emision: form.fecha,
        codigo_control: codigoFresco,
        total_usd: totalGeneral,
        items: form.partidas.map((p, idx) => ({
          ...p,
          pago_realizado: p.pago_realizado || false,
          // Guardamos la justificación detallada en el primer ítem para persistencia
          ...(idx === 0 ? { justificacion_detallada: form.justificacion_detallada } : {})
        })),
        factura_url: form.facturas_url || [],
        status: initialStatus,
        solicitud_ref: form.solicitud_ref || null,
        clasificacion_admin: form.clasificacion_admin || null,
        justificacion: form.justificacion || form.justificacion_detallada || null,
        centro_costo: cc,
        con_iva: form.con_iva !== false,
        prioridad: form.prioridad || 'Normal',
        aprobador_id: finalAprobadorId,
        aprobado_por: finalAprobadoPor,
        fecha_aprobacion: finalFechaAprobacion,
        aprobado_gerente_area: apArea,
        n_aprobacion_area: nArea,
        f_aprobacion_area: fArea,
        aprobado_gerente_general: apGeneral,
        n_aprobacion_general: nGeneral,
        f_aprobacion_general: fGeneral
      };

      let payload = { ...basePayload };
      let newTicket = null;
      let lastInsertError = null;

      // Reintentar hasta 3 veces si hay colisión de correlativo (23505)
      for (let intento = 0; intento < 3; intento++) {
        console.log(`[TicketExpress] Payload de inserción (intento ${intento + 1}):`, payload);
        const { data: insertedRow, error: insErr } = await supabase
          .from('tickets_directos')
          .insert([payload])
          .select('*')
          .maybeSingle();

        if (!insErr) {
          newTicket = insertedRow;
          lastInsertError = null;
          break;
        }

        lastInsertError = insErr;
        if (insErr.code === '23505' || String(insErr.message || '').toLowerCase().includes('duplicate')) {
          const partes = String(payload.codigo_control || '').split('-');
          const numActual = parseInt(partes[partes.length - 1], 10);
          if (!isNaN(numActual) && partes.length >= 4) {
            partes[partes.length - 1] = String(numActual + 1).padStart(3, '0');
            codigoFresco = partes.join('-');
            payload = { ...payload, codigo_control: codigoFresco };
            continue;
          }
        }
        break;
      }

      if (lastInsertError) throw lastInsertError;

      // Fallback si el insert funcionó pero RLS no devolvió el registro en .select()
      if (!newTicket?.id && codigoFresco) {
        const { data: buscado } = await supabase
          .from('tickets_directos')
          .select('id, codigo_control')
          .eq('codigo_control', codigoFresco)
          .order('fecha_emision', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (buscado?.id) newTicket = buscado;
      }

      if (!newTicket?.id) {
        throw new Error('El ticket no pudo confirmarse en la base de datos. Verifica tu conexión o permisos e intenta nuevamente.');
      }

      const ticketId = newTicket.id;
      const ticketCodigo = newTicket.codigo_control || codigoFresco;
      setIdControlAutomatico(ticketCodigo);

      // NOTIFICAR AL DESTINATARIO ADECUADO
      try {
        if (initialStatus === 'Pendiente Aprobación' && targetAprobadorId && ticketId) {
          // Notificar al Gerente de Área/Proyecto que tiene un ticket por aprobar
          await supabase.from('notificaciones').insert([{
            usuario_id: targetAprobadorId,
            titulo: 'Nuevo Ticket por Aprobar',
            mensaje: `El Ticket ${ticketCodigo} creado por ${payload.gerente_nombre || 'un usuario'} requiere tu aprobación.`,
            tipo: 'Aprobación Pendiente',
            leido: false,
            ticket_id: ticketId
          }]);
        } else if (initialStatus === 'EMITIDO' && ticketId) {
          // Si nació auto-aprobado por ser creado por Gerente, notificar a Administración
          const { data: perfiles } = await supabase
            .from('perfiles')
            .select('id, rol, departamento');
          if (perfiles) {
            const admins = perfiles.filter(p => {
              const rol = (p.rol || '').toLowerCase();
              const depto = (p.departamento || '').toLowerCase();
              return rol.includes('administra') || rol.includes('contabil') || depto.includes('administra') || depto.includes('contabil');
            });
            for (const admin of admins) {
              if (admin?.id && admin.id !== userId) {
                await supabase.from('notificaciones').insert([{
                  usuario_id: admin.id,
                  titulo: 'Nuevo Ticket para Pago',
                  mensaje: `Nuevo Ticket de Pago ${ticketCodigo} en cola creado por ${payload.gerente_nombre || 'un usuario'}.`,
                  tipo: 'Ticket Nuevo',
                  leido: false,
                  ticket_id: ticketId
                }]);
              }
            }
          }
        }
      } catch (errNotif) {
        console.error("Error al notificar:", errNotif);
      }

      // ACTUALIZAR PARTIDAS FONDOS SI EXISTEN
      const idsRelacionados = form.partidas.map(p => p.id).filter(id => typeof id === 'number' || (typeof id === 'string' && id.length > 10)); // Los IDs de Supabase son largos
      if (idsRelacionados.length > 0 && ticketId) {
        await supabase
          .from('partidas_fondos')
          .update({
            ticket_id: ticketId,
            status: 'Bloqueado',
            codigo_ticket: ticketCodigo,
            emisor_nombre: form.solicitante || `${userNombre}`.trim()
          })
          .in('id', idsRelacionados);
      }

      toast.success(
        initialStatus === 'EMITIDO'
          ? `Ticket ${ticketCodigo} EMITIDO Y FINALIZADO con éxito.`
          : `Ticket ${ticketCodigo} registrado y enviado a aprobación de Gerencia.`
      );
      datosCargadosRef.current = false;
      setShowModal(false);
      if (onSuccess) onSuccess(ticketId, idsRelacionados, ticketCodigo);
      cargarHistorial();
      // Reset form
      setForm({
        ...form,
        partidas: [{
          id: Date.now(),
          cc: '',
          clasificacion: '',
          categoria: '',
          cantidad: 1,
          unidad: 'UNID',
          descripcion: '',
          beneficiario: '',
          pu: '',
          total: 0,
          pago_realizado: false
        }],
        facturas_url: [],
        status: 'EMITIDO',
        con_iva: true,
        prioridad: 'Normal'
      });
    } catch (err) {
      toast.error("Error al emitir ticket: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const actualizarTicket = async () => {
    setLoading(true);
    try {
      // Proteger contra sobreescritura de estado por vista desactualizada:
      // si un gerente ya aprobó el ticket en BD mientras otro usuario lo tenía abierto,
      // nunca revertirlo a "Pendiente Aprobación".
      let statusSeguro = form.status;
      try {
        const { data: estadoActualBD } = await supabase
          .from('tickets_directos')
          .select('status, aprobado_gerente_area')
          .eq('id', form.id)
          .maybeSingle();

        const dbStatusUpper = String(estadoActualBD?.status || '').toUpperCase().trim();
        const formStatusLower = String(form.status || '').toLowerCase().trim();
        const yaAprobadoEnBD =
          estadoActualBD?.aprobado_gerente_area === true ||
          ['EMITIDO', 'PARCIAL', 'PAGADO', 'COMPLETADO'].includes(dbStatusUpper);

        if (yaAprobadoEnBD && (formStatusLower.includes('pendiente') || formStatusLower.includes('por aprobar') || !formStatusLower)) {
          statusSeguro = estadoActualBD.status || 'EMITIDO';
        }
      } catch (eCheck) {
        console.warn('[TicketExpress] No se pudo verificar estado previo en BD:', eCheck);
      }

      const { error } = await supabase
        .from('tickets_directos')
        .update({
          items: form.partidas.map((p, idx) => ({
            ...p,
            // Persistencia de justificación detallada
            ...(idx === 0 ? { justificacion_detallada: form.justificacion_detallada } : {})
          })),
          total_usd: totalGeneral,
          factura_url: form.facturas_url || [],
          status: statusSeguro,
          clasificacion_admin: form.clasificacion_admin,
          justificacion: form.justificacion || form.justificacion_detallada || null,
          con_iva: form.con_iva !== false,
          prioridad: form.prioridad || 'Normal',
          fecha_emision: form.fecha
        })
        .eq('id', form.id);

      if (error) throw error;

      // SI EL TICKET SE MARCÓ COMO PAGADO, ACTUALIZAR PARTIDAS FONDOS
      if (form.status === 'PAGADO') {
        const idsOriginales = form.partidas.map(p => p.id).filter(id => typeof id === 'number' || (typeof id === 'string' && id.length > 10));
        if (idsOriginales.length > 0) {
          await supabase
            .from('partidas_fondos')
            .update({ pago_realizado: true })
            .in('id', idsOriginales);
        }
      }

      toast.success("Ticket ACTUALIZADO Y FINALIZADO con éxito.");
      cargarHistorial();
    } catch (err) {
      toast.error("Error al actualizar: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatName = (fullName) => {
    if (!fullName) return '';
    const parts = fullName.trim().split(/\s+/);
    if (parts.length <= 2) return fullName;
    return `${parts[0]} ${parts[parts.length - 1]}`;
  };

  const generarTicketPDF = () => {
    const doc = new jsPDF('p', 'mm', 'a4');
    const fontPrimary = 'helvetica';
    
    // --- CABECERA ---
    doc.setFont(fontPrimary, 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42); // Slate-900
    doc.text("TOTAL CLEAN C.A.", 15, 20);
    
    doc.setFont(fontPrimary, 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105); // Slate-600
    doc.text("J-303658587-0", 15, 25);
    
    // Derecha: Fecha y Ticket #
    const fechaEmision = form.fecha 
      ? format(new Date(form.fecha), 'dd/MM/yyyy hh:mm a') 
      : format(new Date(), 'dd/MM/yyyy hh:mm a');
    
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Fecha Emisión: ${fechaEmision}`, 195, 20, { align: 'right' });
    doc.text(`Ticket ID: ${form.id_control || form.id || 'N/A'}`, 195, 25, { align: 'right' });
    
    // --- TÍTULO CENTRAL ---
    doc.setFont(fontPrimary, 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    const titulo = `TICKET DE PAGO / RECIBO: ${form.id_control || 'N/A'}`;
    const textWidth = doc.getTextWidth(titulo);
    const posX = (210 - textWidth) / 2;
    doc.text(titulo, posX, 38);
    
    // Línea subrayada del título
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.line(posX, 40, posX + textWidth, 40);
    
    // --- CUADRO DE METADATA ---
    const startY = 46;
    const conceptoText = form.justificacion || form.justificacion_detallada || 'Sin asunto especificado';
    const conceptoLines = doc.splitTextToSize(conceptoText, 140);
    const boxHeight = 18 + (conceptoLines.length * 4);
    
    doc.setDrawColor(226, 232, 240); // Borde gris claro
    doc.setFillColor(248, 250, 252); // Fondo gris muy claro
    doc.setLineWidth(0.3);
    doc.roundedRect(15, startY, 180, boxHeight, 2, 2, 'FD');
    
    // Texto dentro de la Metadata
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    
    // Fila 1: Solicitante (left) y C. Costo (right)
    doc.setFont(fontPrimary, 'bold');
    doc.text("Solicitante: ", 20, startY + 6);
    doc.setFont(fontPrimary, 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(formatName(form.solicitante || form.gerente) || 'Varios', 39, startY + 6);
    
    const ccValor = form.centro_costo || 'N/A';
    doc.setFont(fontPrimary, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text("C. Costo: ", 120, startY + 6);
    doc.setFont(fontPrimary, 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(ccValor, 136, startY + 6);
    
    // Fila 2: Estado (left)
    doc.setFont(fontPrimary, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text("Estado: ", 20, startY + 12);
    
    const est = (form.status || 'EMITIDO').toUpperCase();
    if (est === 'PAGADO' || est === 'COMPLETADO') {
      doc.setTextColor(22, 163, 74); // Verde
    } else if (est === 'ANULADO' || est === 'RECHAZADO') {
      doc.setTextColor(220, 38, 38); // Rojo
    } else {
      doc.setTextColor(217, 119, 6); // Naranja/Ambar
    }
    doc.setFont(fontPrimary, 'normal');
    doc.text(est, 33, startY + 12);
    
    // Fila 3: Concepto / Motivo
    doc.setFont(fontPrimary, 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text("Concepto / Motivo: ", 20, startY + 18);
    doc.setFont(fontPrimary, 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(conceptoLines, 50, startY + 18);
    
    // --- TABLA DE ITEMS ---
    const tableY = startY + boxHeight + 6;
    
    const headers = [["DESCRIPCIÓN", "CC", "CATEGORÍA", "BENEFICIARIO", "CANTIDAD", "P.U. ($)", "TOTAL ($)"]];
    const data = (form.partidas || []).map(r => {
      const cant = r.cantidad || r.cantidad_pedida || r.cant || 0;
      const pu = r.pu || r.puUsd || 0;
      return [
        r.desc || r.descripcion || '',
        r.cc || 'N/A',
        r.categoria || 'N/A',
        r.beneficiario || '---',
        cant,
        `$ ${pu.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `$ ${(cant * pu).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      ];
    });
    
    autoTable(doc, {
      startY: tableY,
      head: headers,
      body: data,
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
      styles: { fontSize: 8.5 },
      columnStyles: {
        0: { cellWidth: 50 },
        1: { cellWidth: 25 },
        2: { cellWidth: 25 },
        3: { cellWidth: 35 }, // beneficiario
        4: { cellWidth: 12, halign: 'center' },
        5: { cellWidth: 18, halign: 'right' },
        6: { cellWidth: 18, halign: 'right' }
      }
    });
    
    let currentY = doc.lastAutoTable.finalY + 15;
    
    // --- SECCIÓN DE TOTALES ---
    const totalPresupuesto = (form.partidas || []).reduce((acc, r) => {
      const cant = r.cantidad || r.cantidad_pedida || r.cant || 0;
      const pu = r.pu || r.puUsd || 0;
      return acc + (cant * pu);
    }, 0);
    const totalConIva = totalPresupuesto * (form.con_iva !== false ? 1.16 : 1.00);
    
    doc.setFont(fontPrimary, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    
    doc.text(`Sub-Total Estimado: $ ${totalPresupuesto.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 195, currentY, { align: 'right' });
    currentY += 5;
    doc.text(`Total Estimado ${form.con_iva !== false ? '(C/IVA)' : '(S/IVA)'}: $ ${totalConIva.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 195, currentY, { align: 'right' });
    
    doc.save(`ticket_${form.id_control || form.id || 'N/A'}.pdf`);
  };

  const anularTicket = async (t) => {
    const esAdmin = currentUser?.esSuperAdmin === true ||
      currentUser?.esAdminReal === true ||
      ['jcontreras.totalclean@gmail.com', 'karincmm1@gmail.com', 'cvega@totalclean.com.ve'].includes(currentUser?.correo?.toLowerCase());
    const esCreador = t.usuario_id === currentUser?.id || (t.gerente_nombre && t.gerente_nombre.toLowerCase().includes(currentUser?.nombre?.toLowerCase()));
    const esAsignado = t.asignado_a === currentUser?.id;

    if (!esAdmin && !esCreador && !esAsignado) {
      toast.error("No tienes permisos para anular este ticket.");
      return;
    }

    toast((toastId) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <p style={{ margin: 0, fontSize: '0.9rem', fontWeight: '500' }}>¿Estás seguro de que deseas ANULAR el ticket {t.codigo_control}? Esto liberará los renglones asociados en Fondos.</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button
            onClick={() => { toast.dismiss(toastId.id); ejecutarAnulacionTicket(t); }}
            style={{ padding: '4px 12px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem', fontWeight: 'bold' }}
          >
            SÍ, ANULAR
          </button>
          <button onClick={() => toast.dismiss(toastId.id)} style={{ padding: '4px 12px', backgroundColor: '#f1f5f9', color: '#475569', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>CANCELAR</button>
        </div>
      </div>
    ), { duration: 6000, position: 'top-center' });
  };

  const ejecutarAnulacionTicket = async (t) => {
    setLoading(true);
    try {
      // 1. Marcar ticket como ANULADO y verificar que realmente se actualizó
      const { data: ticketUpdated, error: errorT } = await supabase
        .from('tickets_directos')
        .update({ status: 'ANULADO' })
        .eq('id', t.id)
        .select('id');
      if (errorT) throw errorT;
      if (!ticketUpdated || ticketUpdated.length === 0) {
        throw new Error('No se pudo anular el ticket. Verifica que tienes permisos para anular este registro.');
      }

      // 2. Liberar renglones vinculados.
      // Doble búsqueda: por ticket_id UUID y por codigo_ticket string
      // para cubrir tickets históricos que solo tienen codigo_ticket guardado.
      const codigoTicket = t.codigo_control || t.codigo_ticket || '';

      if (t.id) {
        await supabase
          .from('partidas_fondos')
          .update({
            ticket_id: null,
            status: 'Disponible',
            codigo_ticket: null,
            pago_realizado: false
          })
          .eq('ticket_id', t.id);
      }

      if (codigoTicket) {
        await supabase
          .from('partidas_fondos')
          .update({
            ticket_id: null,
            status: 'Disponible',
            codigo_ticket: null,
            pago_realizado: false
          })
          .eq('codigo_ticket', codigoTicket);
      }

      toast.success("Ticket ANULADO y renglones liberados.");
      cargarHistorial();
    } catch (err) {
      toast.error("Error al anular: " + err.message);
      console.error("Error al anular ticket:", err);
    } finally {
      setLoading(false);
    }
  };

  const aprobarTicket = async () => {
    setLoading(true);
    try {
      const emailLower = (currentUser?.correo || '').toLowerCase().trim();
      const esGG = emailLower === 'cvega@totalclean.com.ve' || (currentUser?.rol || '').toUpperCase().includes('GERENTE GENERAL');

      // Buscar ID del Gerente General
      let ggId = null;
      try {
        const { data: ggData } = await supabase
          .from('perfiles')
          .select('id')
          .eq('correo', 'cvega@totalclean.com.ve')
          .limit(1);
        if (ggData && ggData.length > 0) {
          ggId = ggData[0].id;
        } else {
          const { data: ggRolData } = await supabase
            .from('perfiles')
            .select('id')
            .ilike('rol', '%gerente general%')
            .limit(1);
          if (ggRolData && ggRolData.length > 0) {
            ggId = ggRolData[0].id;
          }
        }
      } catch (err) {
        console.error("Error al obtener Gerente General:", err);
      }

      // Aprobación a Nivel 1 Único (Gerente de Área o Proyecto):
      // No escala a Gerencia General (Carlos Vega), pasa directo a EMITIDO para Administración
      const updatePayload = {
        aprobado_gerente_area: true,
        n_aprobacion_area: currentUser.nombre,
        f_aprobacion_area: new Date().toISOString(),
        aprobado_gerente_general: true,
        n_aprobacion_general: 'Aprobación Nivel 1 (Directa)',
        f_aprobacion_general: new Date().toISOString(),
        status: 'EMITIDO',
        aprobado_por: currentUser.id,
        fecha_aprobacion: new Date().toISOString(),
        aprobador_id: null
      };

      const { data: updatedData, error } = await supabase
        .from('tickets_directos')
        .update(updatePayload)
        .eq('id', form.id)
        .select('id');

      if (error) throw error;
      if (!updatedData || updatedData.length === 0) {
        throw new Error('No se pudo actualizar el ticket. Es posible que no tengas permisos de base de datos (RLS) para aprobar tickets de otros usuarios.');
      }
      
      // Notificaciones según el nuevo estado
      if (updatePayload.status === 'EMITIDO') {
        // NOTIFICAR A ADMINISTRACIÓN MARACAIBO QUE EL TICKET FUE APROBADO COMPLETAMENTE
        try {
          // Evitar duplicados consultando si ya existe una notificación de este tipo para este ticket (Idempotencia)
          const { count, error: countErr } = await supabase
            .from('notificaciones')
            .select('id', { count: 'exact', head: true })
            .eq('ticket_id', form.id)
            .eq('tipo', 'Pago / Finanzas');

          if (!countErr && (count || 0) === 0) {
            const { data: perfiles } = await supabase
              .from('perfiles')
              .select('id, rol, departamento');
            if (perfiles) {
              const admins = perfiles.filter(p => {
                const depto = (p.departamento || '').toLowerCase().trim();
                const rol = (p.rol || '').toLowerCase().trim();
                return depto.includes('administración maracaibo') || 
                       depto.includes('administracion maracaibo') || 
                       depto === 'adm-mcb' ||
                       ((rol.includes('cajero') || rol.includes('pagador')) && (depto.includes('maracaibo') || depto.includes('mcb')));
              });

              const idControl = form.id_control || form.codigo_control || 'S/N';
              const solicitanteNombre = form.solicitante || currentUser.nombre || 'Desconocido';

              const notificationsToInsert = admins.map(admin => ({
                usuario_id: admin.id,
                titulo: 'Nuevo Ticket de Pago por Atender',
                mensaje: `Ticket ${idControl} - Solicitante: ${solicitanteNombre}`,
                tipo: 'Pago / Finanzas',
                leido: false,
                requisicion_id: null,
                ticket_id: form.id
              }));

              if (notificationsToInsert.length > 0) {
                await supabase.from('notificaciones').insert(notificationsToInsert);
              }
            }
          }
        } catch (err) {
          console.error("Error al notificar aprobación final:", err);
        }
      } else {
        // NOTIFICAR AL GERENTE GENERAL QUE EL TICKET REQUIERE SU APROBACIÓN
        if (ggId) {
          try {
            await supabase.from('notificaciones').insert([{
              usuario_id: ggId,
              mensaje: `El Ticket de Pago ${form.id_control || form.codigo_control} aprobado por Gerencia de Área (${currentUser.nombre}) requiere su aprobación de Gerencia General.`,
              tipo: 'Aprobación Pendiente',
              leido: false,
              requisicion_id: null
            }]);
          } catch (err) {
            console.error("Error al notificar a Gerente General:", err);
          }
        }
      }

      setForm(prev => ({ ...prev, status: 'EMITIDO' }));
      toast.success("Ticket aprobado exitosamente.");
      if (typeof onSuccess === 'function') {
        onSuccess();
      } else {
        setShowModal(false);
        cargarHistorial();
      }
    } catch (err) {
      toast.error("Error al aprobar: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const rechazarTicket = async () => {
    const motivo = window.prompt("Indique el motivo del rechazo:");
    if (motivo === null) return;

    setLoading(true);
    try {
      const { data: updatedData, error } = await supabase.from('tickets_directos').update({
        status: 'Rechazado',
        motivo_rechazo: motivo,
        justificacion: form.justificacion ? `${form.justificacion}\n\nRECHAZO: ${motivo}` : `RECHAZO: ${motivo}`
      }).eq('id', form.id).select('id');

      if (error) throw error;
      if (!updatedData || updatedData.length === 0) {
        throw new Error('No se pudo rechazar el ticket. Es posible que no tengas permisos de base de datos (RLS) para modificar tickets de otros usuarios.');
      }
      toast.success("Ticket rechazado.");
      if (typeof onSuccess === 'function') {
        onSuccess();
      } else {
        setShowModal(false);
        cargarHistorial();
      }
    } catch (err) {
      toast.error("Error al rechazar: " + err.message);
    } finally {
      setLoading(false);
    }
  };


  const handleVerDetalle = (t) => {
    setIsEditing(true); // Usamos isEditing para modo "Ver/Solo Lectura"
    setForm({
      id: t.id,
      fecha: t.fecha_emision ? t.fecha_emision.substring(0, 10) : '',
      gerente: t.gerente_nombre,
      solicitante: t.gerente_nombre, // Compatibilidad con tickets viejos
      departamento: t.departamento,
      usuario_id: t.usuario_id,
      partidas: t.items || [],
      facturas_url: Array.isArray(t.factura_url) ? t.factura_url : (t.factura_url ? [t.factura_url] : []),
      status: t.status,
      id_control: t.codigo_control,
      solicitud_ref: t.solicitud_ref || '',
      clasificacion_admin: t.clasificacion_admin || '',
      justificacion: t.justificacion || '',
      justificacion_detallada: t.items?.[0]?.justificacion_detallada || '',
      centro_costo: t.centro_costo || t.items?.[0]?.cc || '',
      con_iva: t.con_iva !== false,
      aprobador_id: t.aprobador_id
    });
    setShowModal(true);
  };

  // --- FILTRADO HISTORIAL ---
  const historialFiltrado = useMemo(() => {
    let result = historial;

    if (busqueda.trim()) {
      const b = busqueda.toLowerCase();
      result = result.filter(t =>
        t.codigo_control?.toLowerCase().includes(b) ||
        t.gerente_nombre?.toLowerCase().includes(b) ||
        t.departamento?.toLowerCase().includes(b) ||
        t.solicitud_ref?.toLowerCase().includes(b)
      );
    }

    if (filtroStatus !== 'Todos') {
      result = result.filter(t => t.status === filtroStatus);
    }

    if (filtroGerencia !== 'Todos') {
      result = result.filter(t => t.departamento === filtroGerencia);
    }

    return result;
  }, [historial, busqueda, filtroStatus, filtroGerencia]);

  return (
    <div className={datosPredefinidos ? "" : "te-container animate-fade-in"} style={datosPredefinidos ? { display: 'contents' } : {}}>

      {!datosPredefinidos ? (
        <div className="te-content">
          {/* HEADER SECTION */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
            <div>
              <h1 className="te-title">Ticket de Pago</h1>
              <p className="te-subtitle">Emisión de pagos directos sin aprobación - SmartTC</p>
            </div>
            <button
              className="te-btn te-btn-primary"
              onClick={() => {
                setIsEditing(false);
                setForm({
                  id: '',
                  fecha: new Date().toISOString().split('T')[0],
                  gerente: currentUser?.nombre || '',
                  solicitante: currentUser?.nombre || '',
                  departamento: currentUser?.departamento || '',
                  usuario_id: currentUser?.id || '',
                  partidas: [{
                    id: Date.now(),
                    cc: '',
                    clasificacion: '',
                    categoria: '',
                    cantidad: 1,
                    cantidad_pedida: 1,
                    cantidad_comprada: 0,
                    cantidad_pendiente: 1,
                    unidad: 'UNID',
                    descripcion: '',
                    beneficiario: '',
                    pu: '',
                    total: 0,
                    pago_realizado: false
                  }],
                  facturas_url: [],
                  status: 'EMITIDO',
                  id_control: '',
                  solicitud_ref: '',
                  con_iva: true
                });
                setShowModal(true);
              }}
              style={{ padding: '12px 25px' }}
            >
              <Plus size={16} /> Nuevo Ticket
            </button>
          </div>

          {/* STATS CARDS */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '20px', marginBottom: '32px' }}>
            <div className="te-card te-card-premium">
              <div className="te-label">Total de Tickets</div>
              <div style={{ fontSize: '1.5rem', fontWeight: '800', marginTop: '8px' }}>{historial.length}</div>
            </div>
            <div className="te-card" style={{ borderLeft: '6px solid #10b981' }}>
              <div className="te-label">Tickets Pagados</div>
              <div style={{ fontSize: '1.5rem', fontWeight: '800', marginTop: '8px', color: '#10b981' }}>
                {historial.filter(t => t.status === 'PAGADO').length}
              </div>
            </div>
            <div className="te-card" style={{ borderLeft: '6px solid #f59e0b' }}>
              <div className="te-label">Pendientes por Procesar</div>
              <div style={{ fontSize: '1.5rem', fontWeight: '800', marginTop: '8px', color: '#f59e0b' }}>
                {historial.filter(t => t.status === 'EMITIDO').length}
              </div>
            </div>
            <div className="te-card" style={{ borderLeft: '6px solid #6366f1' }}>
              <div className="te-label">Monto Total ($)</div>
              <div style={{ fontSize: '1.5rem', fontWeight: '800', marginTop: '8px', color: '#6366f1' }}>
                $ {historial.reduce((acc, t) => acc + (t.total_usd || 0), 0).toLocaleString('de-DE')}
              </div>
            </div>
          </div>

          {/* FILTERS BAR */}
          <div className="te-card" style={{ padding: '16px', display: 'flex', gap: '15px', alignItems: 'center' }}>
            <div style={{ flex: 1.5, position: 'relative' }}>
              <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                className="te-input"
                placeholder="Buscar por ID, Gerente o REF..."
                style={{ width: '100%', paddingLeft: '40px' }}
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>

            <select
              className="te-input"
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              style={{ flex: 0.8 }}
            >
              <option value="Todos">Todos los Status</option>
              <option value="EMITIDO">EMITIDO</option>
              <option value="PAGADO">PAGADO</option>
              <option value="ANULADO">ANULADO</option>
            </select>

            <select
              className="te-input"
              value={filtroGerencia}
              onChange={(e) => setFiltroGerencia(e.target.value)}
              style={{ flex: 1 }}
            >
              <option value="Todos">Todas las Gerencias</option>
              {[...new Set(historial.map(t => t.departamento))].filter(Boolean).sort().map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            {currentUser?.esAdminGlobal && (
              <button
                className={`te-btn ${verTodos ? 'te-btn-primary' : 'te-btn-outline'}`}
                onClick={() => setVerTodos(!verTodos)}
                style={{ fontSize: '0.75rem', whiteSpace: 'nowrap' }}
              >
                <Filter size={14} /> {verTodos ? 'Global' : 'Mi Gerencia'}
              </button>
            )}
          </div>

          {/* HISTORY TABLE */}
          <div className="te-table-wrapper">
            <table className="te-table">
              <thead className="te-thead">
                <tr>
                  <th className="te-th" style={{ width: '150px' }}>ID</th>
                  <th className="te-th">FECHA</th>
                  <th className="te-th">GERENTE</th>
                  <th className="te-th">DEPARTAMENTO</th>
                  <th className="te-th">TOTAL ($)</th>
                  <th className="te-th" style={{ textAlign: 'center', width: '130px' }}>TIEMPO SLA</th>
                  <th className="te-th" style={{ textAlign: 'center', width: '140px' }}>STATUS</th>
                  <th className="te-th" style={{ textAlign: 'center' }}>SOPORTE</th>
                  <th className="te-th" style={{ textAlign: 'center' }}>ACCIONES</th>
                </tr>
              </thead>
              <tbody className="te-tbody">
                {loading ? (
                  <tr><td colSpan="9" style={{ textAlign: 'center', padding: '40px' }}><Loader2 className="animate-spin" size={24} /> Cargando...</td></tr>
                ) : historialFiltrado?.map(t => (
                  <tr key={t.id}>
                    <td className="te-td" style={{ fontWeight: '700', color: '#d97706' }}>{t.codigo_control || `TX-${String(t.id).padStart(4, '0')}`}</td>
                    <td className="te-td">
                      {(() => {
                        if (!t.fecha_emision) return 'N/A';
                        try {
                          const d = new Date(t.fecha_emision + 'T12:00:00');
                          return format(d, 'dd/MM/yyyy');
                        } catch (e) {
                          return t.fecha_emision || 'Error';
                        }
                      })()}
                    </td>
                    <td className="te-td">{t.gerente_nombre}</td>
                    <td className="te-td">{t.departamento}</td>
                    <td className="te-td" style={{ fontWeight: 'bold' }}>$ {t.total_usd?.toLocaleString('de-DE')}</td>
                    {/* TIEMPO SLA / RELOJ */}
                    <td className="te-td" style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                      {(() => {
                        const isPagado = (t.status || t.estatus || '').toLowerCase() === 'pagado';
                        const isAnulado = (t.status || t.estatus || '').toLowerCase() === 'anulado' || (t.status || t.estatus || '').toLowerCase() === 'rechazado';
                        if (isAnulado) return <span style={{ color: '#94a3b8', fontSize: '11px' }}>—</span>;
                        if (isPagado) {
                          return (
                            <span style={{
                              fontSize: '0.72rem',
                              fontWeight: '800',
                              backgroundColor: '#ecfdf5',
                              color: '#059669',
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid #a7f3d0',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}>
                              ✓ Pagado
                            </span>
                          );
                        }

                        let fechaBase = t.fecha_emision || t.created_at;
                        if (!fechaBase) return <span style={{ color: '#94a3b8', fontSize: '11px' }}>—</span>;

                        const base = new Date(fechaBase);
                        const diasLimite = (t.prioridad === 'Emergencia' || t.prioridad === 'Alta') ? 2 : 5;
                        const deadline = new Date(base.getTime() + (diasLimite * 24 * 60 * 60 * 1000));
                        const hoy = new Date();
                        const diffMs = deadline.getTime() - hoy.getTime();
                        const horasTotales = Math.floor(diffMs / (1000 * 60 * 60));

                        const vencido = horasTotales < 0;
                        const porVencer = horasTotales >= 0 && horasTotales < 24;
                        const color = vencido ? '#ef4444' : (porVencer ? '#d97706' : '#10b981');
                        const bg = vencido ? '#fef2f2' : (porVencer ? '#fffbeb' : '#f0fdf4');
                        const border = vencido ? '#fecaca' : (porVencer ? '#fde68a' : '#bbf7d0');

                        const d = Math.abs(Math.floor(horasTotales / 24));
                        const h = Math.abs(horasTotales % 24);
                        const label = vencido ? (d > 0 ? `-${d}d ${h}h` : `-${h}h`) : (d > 0 ? `${d}d ${h}h` : `${h}h`);

                        return (
                          <div style={{
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            backgroundColor: bg,
                            color: color,
                            border: `1px solid ${border}`,
                            padding: '4px 8px',
                            borderRadius: '6px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            whiteSpace: 'nowrap'
                          }} title={`Fecha límite SLA: ${deadline.toLocaleDateString()}`}>
                            <Clock size={12} />
                            {vencido ? `Vencido (${label})` : label}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="te-td" style={{ textAlign: 'center' }}>
                      <span style={{
                        color: t.status === 'PAGADO' ? '#16a34a' : '#ca8a04',
                        fontSize: '0.7rem',
                        fontWeight: '900',
                        textTransform: 'uppercase'
                      }}>{t.status}</span>
                    </td>
                    <td className="te-td" style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                        {(() => {
                          const list = parsearFacturaUrls(t.factura_url);
                          return list.map((item, idx) => (
                            <a key={idx} href={item.url} target="_blank" rel="noopener noreferrer" style={{ color: '#d97706' }} title={item.name}>
                              <FileImage size={18} />
                            </a>
                          ));
                        })()}
                      </div>
                    </td>
                    <td className="te-td" style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                        <button className="te-btn te-btn-outline" style={{ padding: '6px' }} onClick={() => handleVerDetalle(t)} title="Ver Detalle">
                          <Eye size={16} color="#d97706" />
                        </button>
                        <button
                          className="te-btn te-btn-outline"
                          style={{ padding: '6px', color: '#0ea5e9' }}
                          onClick={() => {
                            handleVerDetalle(t);
                            setMostrarTimeline(true);
                          }}
                          title="Ver Reloj y Trazabilidad"
                        >
                          <Clock size={16} />
                        </button>
                        {t.status !== 'ANULADO' && (
                          <button className="te-btn te-btn-outline" style={{ padding: '6px' }} onClick={() => anularTicket(t)} title="Anular Ticket">
                            <Trash2 size={16} color="#ef4444" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <TicketErrorBoundary>
          {/* MODAL VERSION (95vh Fixed Layout) */}
          <div style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(10px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 10000,
            padding: '20px'
          }}>
            <div style={{
              width: '95vw',
              maxWidth: '1600px',
              height: '95vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              padding: 0,
              borderRadius: '28px',
              backgroundColor: 'rgba(255, 255, 255, 0.75)',
              backdropFilter: 'blur(30px) saturate(180%)',
              border: '1px solid rgba(255, 255, 255, 0.45)',
              boxShadow: '0 30px 60px -12px rgba(0, 0, 0, 0.35)'
            }}>
              {/* --- CABECERA FIJA --- */}
              <div style={{
                flexShrink: 0,
                background: 'rgba(235, 245, 255, 0.95)',
                backdropFilter: 'blur(12px)',
                padding: '20px 40px',
                borderBottom: '1px solid rgba(0,0,0,0.05)',
                position: 'relative'
              }}>
                <button
                  onClick={() => setShowModal(false)}
                  style={{
                    position: 'absolute',
                    top: '15px',
                    right: '15px',
                    border: 'none',
                    background: 'rgba(255,255,255,0.8)',
                    borderRadius: '50%',
                    width: '32px',
                    height: '32px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#64748b',
                    transition: 'all 0.2s',
                    zIndex: 100
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'white'; e.currentTarget.style.color = '#0f172a'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.8)'; e.currentTarget.style.color = '#64748b'; }}
                >
                  <X size={18} />
                </button>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  {/* IZQUIERDA: TÍTULO Y REF */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                      <h1 style={{
                        margin: 0,
                        fontSize: '1.15rem',
                        fontWeight: '800',
                        color: '#1e293b',
                        letterSpacing: '-0.02em',
                        textTransform: 'uppercase'
                      }}>
                        TICKET DE PAGO
                      </h1>
                    </div>
                    {form.solicitud_ref && (
                      <div style={{
                        background: 'white',
                        color: '#475569',
                        padding: '2px 10px',
                        borderRadius: '6px',
                        fontSize: '0.65rem',
                        fontWeight: '900',
                        border: '1px solid #cbd5e1',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                        width: 'fit-content',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                      }}>
                        <Diamond size={12} /> REF: {form.solicitud_ref}
                      </div>
                    )}
                  </div>

                  {/* DERECHA: BOTONES + RELOJ SLA + ID TICKET */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '15px', marginRight: '40px' }}>
                    {/* WIDGET RELOJ SLA */}
                    {isEditing && ticketOriginal && (() => {
                      const isPagado = (ticketOriginal.status || ticketOriginal.estatus || '').toLowerCase() === 'pagado';
                      const isAnulado = (ticketOriginal.status || ticketOriginal.estatus || '').toLowerCase() === 'anulado' || (ticketOriginal.status || ticketOriginal.estatus || '').toLowerCase() === 'rechazado';
                      if (isAnulado) {
                        return (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            backgroundColor: '#fef2f2',
                            padding: '6px 14px',
                            borderRadius: '10px',
                            border: '1px solid #fecaca'
                          }}>
                            <X size={16} color="#ef4444" />
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontSize: '0.62rem', fontWeight: '900', color: '#ef4444', textTransform: 'uppercase' }}>
                                ESTADO SLA
                              </span>
                              <span style={{ fontSize: '0.82rem', fontWeight: '900', color: '#991b1b' }}>
                                TICKET ANULADO
                              </span>
                            </div>
                          </div>
                        );
                      }

                      if (isPagado) {
                        return (
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            backgroundColor: '#ecfdf5',
                            padding: '6px 14px',
                            borderRadius: '10px',
                            border: '1px solid #a7f3d0'
                          }}>
                            <CheckCircle2 size={16} color="#059669" />
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontSize: '0.62rem', fontWeight: '900', color: '#059669', textTransform: 'uppercase' }}>
                                ESTADO SLA
                              </span>
                              <span style={{ fontSize: '0.82rem', fontWeight: '900', color: '#065f46' }}>
                                TICKET PAGADO
                              </span>
                            </div>
                          </div>
                        );
                      }

                      let fechaBase = ticketOriginal.fecha_emision || ticketOriginal.created_at;
                      if (!fechaBase) return null;

                      const base = new Date(fechaBase);
                      const diasLimite = (ticketOriginal.prioridad === 'Emergencia' || ticketOriginal.prioridad === 'Alta') ? 2 : 5;
                      const deadline = new Date(base.getTime() + (diasLimite * 24 * 60 * 60 * 1000));
                      const hoy = new Date();
                      const diffMs = deadline.getTime() - hoy.getTime();
                      const horasTotales = Math.floor(diffMs / (1000 * 60 * 60));
                      const vencido = horasTotales < 0;
                      const porVencer = horasTotales >= 0 && horasTotales < 24;

                      const color = vencido ? '#ef4444' : (porVencer ? '#d97706' : '#10b981');
                      const bg = vencido ? '#fef2f2' : (porVencer ? '#fffbeb' : '#f0fdf4');
                      const border = vencido ? '#fecaca' : (porVencer ? '#fde68a' : '#bbf7d0');

                      const d = Math.abs(Math.floor(horasTotales / 24));
                      const h = Math.abs(horasTotales % 24);
                      const tiempoTexto = vencido
                        ? (d > 0 ? `Vencido (-${d}d ${h}h)` : `Vencido (-${h}h)`)
                        : (d > 0 ? `${d}d ${h}h restantes` : `${h}h restantes`);

                      return (
                        <div style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          backgroundColor: bg,
                          padding: '6px 14px',
                          borderRadius: '10px',
                          border: `1px solid ${border}`
                        }} title={`Límite de atención SLA: ${deadline.toLocaleDateString()}`}>
                          <Clock size={16} color={color} />
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ fontSize: '0.62rem', fontWeight: '900', color: color, textTransform: 'uppercase' }}>
                              {vencido ? 'SLA VENCIDO' : 'TIEMPO LÍMITE'}
                            </span>
                            <span style={{ fontSize: '0.82rem', fontWeight: '900', color: color }}>
                              {tiempoTexto}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {isEditing && (
                      <button
                        onClick={() => setMostrarTimeline(!mostrarTimeline)}
                        style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer', transition: 'all 0.2s',
                          backgroundColor: mostrarTimeline ? '#0ea5e9' : 'white',
                          color: mostrarTimeline ? 'white' : '#64748b',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                          border: '1px solid #e2e8f0',
                          outline: 'none'
                        }}
                        title="Ver Línea de Trazabilidad"
                        type="button"
                      >
                        <Clock size={16} />
                      </button>
                    )}
                    <div style={{ textAlign: 'right' }}>
                      <div style={{
                        fontSize: '1.8rem',
                        fontWeight: '1000',
                        color: '#1e3a8a',
                        lineHeight: '1',
                        letterSpacing: '0.05em'
                      }}>
                        {isEditing ? form.id_control : idControlAutomatico}
                      </div>
                      <div style={{
                        fontSize: '0.6rem',
                        fontWeight: '900',
                        color: '#64748b',
                        marginTop: '3px',
                        letterSpacing: '0.1em',
                        opacity: 0.8
                      }}>
                        ID TICKET
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* --- CUERPO DESPLAZABLE --- */}
              <div style={{ flexGrow: 1, overflowY: 'auto', padding: '30px', backgroundColor: 'rgba(241, 245, 249, 0.4)' }}>
                {mostrarTimeline && ticketOriginal && (() => {
                  const safeFormatDate = (dateStr) => {
                    if (!dateStr) return null;
                    try {
                      const d = new Date(dateStr);
                      if (isNaN(d.getTime())) return dateStr;
                      return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
                    } catch (e) {
                      return dateStr;
                    }
                  };

                  const steps = [
                    {
                      label: 'SOLICITADO / EMISIÓN',
                      icon: '📝',
                      name: ticketOriginal.gerente_nombre || 'Sistema',
                      date: safeFormatDate(ticketOriginal.fecha_emision || ticketOriginal.created_at) || '—',
                      done: true,
                      color: '#6366f1'
                    },
                    {
                      label: 'APROBACIÓN GERENCIA',
                      icon: '✅',
                      name: ticketOriginal.n_aprobacion_area || (ticketOriginal.aprobado_gerente_area ? (ticketOriginal.n_aprobacion_area || 'Gerencia Autorizada') : 'Pendiente Aprobación'),
                      date: safeFormatDate(ticketOriginal.f_aprobacion_area || ticketOriginal.fecha_aprobacion),
                      done: ticketOriginal.aprobado_gerente_area === true || (ticketOriginal.status !== 'Pendiente Aprobación' && ticketOriginal.status !== 'Rechazado' && ticketOriginal.status !== 'ANULADO'),
                      color: '#10b981'
                    },
                    {
                      label: 'PROCESADO / PAGADO',
                      icon: '💳',
                      name: ticketOriginal.pagado_por_nombre || ((ticketOriginal.status || ticketOriginal.estatus || '').toLowerCase() === 'pagado' ? 'Administración Maracaibo' : 'Pendiente Pago'),
                      date: safeFormatDate(ticketOriginal.fecha_pago),
                      done: (ticketOriginal.status || ticketOriginal.estatus || '').toUpperCase() === 'PAGADO' || (ticketOriginal.status || ticketOriginal.estatus || '').toUpperCase() === 'COMPLETADO',
                      color: '#0ea5e9'
                    }
                  ];

                  if ((ticketOriginal.status || '').toLowerCase() === 'rechazado') {
                    steps.push({
                      label: 'RECHAZADO',
                      icon: '❌',
                      name: ticketOriginal.motivo_rechazo || 'Rechazado por Gerencia',
                      date: safeFormatDate(ticketOriginal.fecha_rechazo || ticketOriginal.updated_at),
                      done: true,
                      color: '#ef4444'
                    });
                  }
                  return (
                    <div style={{ marginBottom: '20px', backgroundColor: '#f8fafc', borderRadius: '12px', padding: '14px 18px', border: '1px solid #e2e8f0', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {steps.map((step, idx) => (
                          <div key={idx} style={{ display: 'flex', alignItems: 'center', flex: idx < steps.length - 1 ? 1 : 'none' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: '90px' }}>
                              <div style={{
                                width: '34px', height: '34px', borderRadius: '50%', fontSize: '15px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                backgroundColor: step.done ? step.color : '#e2e8f0',
                                color: step.done ? 'white' : '#94a3b8',
                                boxShadow: step.done ? `0 2px 8px ${step.color}44` : 'none',
                                border: step.done ? `2px solid ${step.color}` : '2px solid #e2e8f0',
                                transition: 'all 0.3s',
                              }}>
                                {step.icon}
                              </div>
                              <span style={{ fontSize: '8px', fontWeight: '900', color: step.done ? step.color : '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginTop: '5px', textAlign: 'center' }}>
                                {step.label}
                              </span>
                              {step.name && (
                                <span style={{ fontSize: '10px', fontWeight: '700', color: '#1e293b', marginTop: '2px', textAlign: 'center', maxWidth: '100px', wordBreak: 'break-word' }}>
                                  {step.name}
                                </span>
                              )}
                              {step.date && (
                                <span style={{ fontSize: '9px', color: '#64748b', marginTop: '2px', textAlign: 'center' }}>
                                  {step.date}
                                </span>
                              )}
                              {!step.done && (
                                <span style={{ fontSize: '9px', color: '#94a3b8', marginTop: '2px', fontStyle: 'italic' }}>
                                  Pendiente
                                </span>
                              )}
                            </div>
                            {idx < steps.length - 1 && (
                              <div style={{
                                flex: 1, height: '2px', marginBottom: '28px',
                                background: step.done && steps[idx + 1].done ? `linear-gradient(90deg, ${step.color}, ${steps[idx + 1].color})` : '#e2e8f0',
                                transition: 'all 0.3s'
                              }} />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(130px, 150px) 1.2fr 1fr 1fr 1.2fr', gap: '20px', marginBottom: '25px' }}>
                  <div>
                    <label className="te-label" style={{ color: '#1e293b', fontSize: '10px', fontWeight: '800', display: 'block', marginBottom: '5px' }}>FECHA EMISIÓN <span style={{ color: '#ef4444' }}>*</span></label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        className="te-input"
                        type="date"
                        value={form.fecha}
                        onChange={(e) => setForm({ ...form, fecha: e.target.value })}
                        disabled={isEditing}
                        style={{ width: '100%', paddingLeft: '38px', height: '42px', boxSizing: 'border-box', backgroundColor: '#f8fafc' }}
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="te-label" style={{ color: '#1e293b', fontSize: '10px', fontWeight: '800', display: 'block', marginBottom: '5px' }}>SOLICITANTE</label>
                    <div className="te-input" style={{ display: 'flex', alignItems: 'center', gap: '10px', backgroundColor: '#f8fafc', height: '42px', boxSizing: 'border-box', border: '1px solid #cbd5e1' }}>
                      <div style={{
                        width: '28px', height: '28px', borderRadius: '50%',
                        backgroundColor: '#0ea5e9', color: 'white',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: '0.7rem', fontWeight: 'bold'
                      }}>
                        {form.solicitante ? form.solicitante.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : 'TC'}
                      </div>
                      <span style={{ fontSize: '0.9rem', fontWeight: '600', color: '#1e293b' }}>
                        {form.solicitante}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="te-label" style={{ color: '#1e293b', fontSize: '10px', fontWeight: '800', display: 'block', marginBottom: '5px' }}>CENTRO DE COSTOS</label>
                    <div className="te-input" style={{
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: '#f8fafc',
                      height: '42px',
                      boxSizing: 'border-box',
                      border: '1px solid #cbd5e1'
                    }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: '600', color: '#1e293b' }}>
                        {form.centro_costo || 'Sin asignar'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="te-label" style={{ color: '#1e293b', fontSize: '10px', fontWeight: '800', display: 'block', marginBottom: '5px' }}>GERENCIA</label>
                    <div className="te-input" style={{
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: '#f8fafc',
                      height: '42px',
                      boxSizing: 'border-box',
                      border: '1px solid #cbd5e1'
                    }}>
                      <span style={{ fontSize: '0.9rem', fontWeight: '600', color: '#1e293b' }}>
                        {form.departamento || 'Sin asignar'}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="te-label" style={{ color: '#1e293b', fontSize: '10px', fontWeight: '800', display: 'block', marginBottom: '5px' }}>
                      PRIORIDAD <span style={{ color: '#ef4444', fontWeight: 'bold' }}>*</span>
                    </label>
                    <div style={{
                      display: 'flex',
                      background: '#f1f5f9',
                      padding: '3px',
                      borderRadius: '12px',
                      height: '42px',
                      border: '1px solid #cbd5e1',
                      gap: '3px',
                      boxSizing: 'border-box',
                      transition: 'all 0.3s ease'
                    }}>
                      <button
                        onClick={() => setForm({ ...form, prioridad: 'Normal' })}
                        disabled={isEditing}
                        type="button"
                        style={{
                          flex: 1,
                          border: 'none',
                          borderRadius: '9px',
                          background: (form.prioridad || 'Normal') === 'Normal' ? 'white' : 'transparent',
                          boxShadow: (form.prioridad || 'Normal') === 'Normal' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                          color: (form.prioridad || 'Normal') === 'Normal' ? '#0ea5e9' : '#64748b',
                          fontSize: '0.65rem',
                          fontWeight: '900',
                          cursor: isEditing ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px'
                        }}
                      >
                        {form.prioridad === 'Normal' && <CheckCircle2 size={12} />}
                        NORMAL
                      </button>
                      <button
                        onClick={() => setForm({ ...form, prioridad: 'Emergencia' })}
                        disabled={isEditing}
                        type="button"
                        style={{
                          flex: 1,
                          border: 'none',
                          borderRadius: '9px',
                          background: form.prioridad === 'Emergencia' ? 'white' : 'transparent',
                          boxShadow: form.prioridad === 'Emergencia' ? '0 2px 4px rgba(0,0,0,0.05)' : 'none',
                          color: form.prioridad === 'Emergencia' ? '#ef4444' : '#64748b',
                          fontSize: '0.65rem',
                          fontWeight: '900',
                          cursor: isEditing ? 'not-allowed' : 'pointer',
                          transition: 'all 0.2s',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '4px'
                        }}
                      >
                        {form.prioridad === 'Emergencia' && <CheckCircle2 size={12} color="#ef4444" />}
                        EMERGENCIA
                      </button>
                    </div>
                  </div>
                </div>

                <div style={{ background: 'white', padding: '25px', borderRadius: '24px', border: '1px solid #e2e8f0' }}>
                  <div style={{ marginBottom: '15px' }}>
                    <label className="stat-label" style={{
                      color: '#1e293b',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      background: 'linear-gradient(90deg, #f1f5f9 0%, transparent 100%)',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      borderLeft: '4px solid #0ea5e9',
                      width: 'fit-content',
                      marginBottom: '10px',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                      fontSize: '11px',
                      fontWeight: '800',
                      textTransform: 'uppercase'
                    }}>
                      <FileText size={16} color="#0ea5e9" />
                      DESCRIPCIÓN DE LA SOLICITUD <span style={{ color: '#ef4444', fontWeight: 'bold' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                      <input
                        className="te-input"
                        type="text"
                        value={form.justificacion_detallada}
                        onChange={(e) => setForm({ ...form, justificacion_detallada: e.target.value })}
                        placeholder="Explique el motivo de la requisición (Obligatorio)"
                        required
                        disabled={isEditing}
                        style={{
                          flex: 1,
                          border: '1px solid',
                          borderColor: !form.justificacion_detallada ? 'rgba(14, 165, 233, 0.4)' : '#cbd5e1',
                          boxShadow: !form.justificacion_detallada ? '0 0 0 2px rgba(14, 165, 233, 0.1)' : 'none',
                          transition: 'all 0.3s ease',
                          height: '42px',
                          borderRadius: '12px',
                          backgroundColor: '#f8fafc',
                          padding: '0 12px',
                          boxSizing: 'border-box'
                        }}
                      />
                      <button
                        onClick={() => setVerJustificacion(!verJustificacion)}
                        style={{
                          width: '42px', height: '42px', borderRadius: '12px',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          cursor: 'pointer', transition: 'all 0.2s',
                          backgroundColor: verJustificacion ? '#8b5cf6' : 'white',
                          color: verJustificacion ? 'white' : '#64748b',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.05)',
                          border: '1px solid #cbd5e1'
                        }}
                        title="Ver Observaciones"
                      >
                        <MessageSquare size={20} />
                      </button>
                    </div>
                  </div>

                  {verJustificacion && (
                    <div style={{ padding: '15px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #cbd5e1', marginTop: '10px', marginBottom: '20px' }}>
                      <label style={{ fontSize: '10px', fontWeight: '900', color: '#0f172a', marginBottom: '8px', display: 'block' }}>OBSERVACIONES Y NOTAS</label>
                      <textarea
                        className="te-input"
                        value={form.justificacion}
                        onChange={(e) => setForm({ ...form, justificacion: e.target.value })}
                        placeholder="Observaciones o notas adicionales..."
                        style={{ width: '100%', minHeight: '60px', borderRadius: '12px', backgroundColor: 'white', border: '1px solid #cbd5e1', boxSizing: 'border-box', padding: '10px 12px' }}
                        disabled={isEditing}
                      />
                    </div>
                  )}

                  <div className="te-table-wrapper" style={{ border: '1px solid #cbd5e1' }}>
                    <table className="te-table">
                      <thead className="te-thead">
                        <tr>
                          <th className="te-th" style={{ width: '50px' }}>#</th>
                          <th className="te-th">CLASIFICACIÓN</th>
                          <th className="te-th">CATEGORÍA</th>
                          <th className="te-th" style={{ textAlign: 'center', width: '80px' }}>CANT.</th>
                          <th className="te-th" style={{ textAlign: 'center', width: '90px' }}>UNI.</th>
                          <th className="te-th">DESCRIPCIÓN</th>
                          <th className="te-th">BENEFICIARIO</th>
                          <th className="te-th" style={{ textAlign: 'right', width: '100px' }}>P.U.</th>
                          <th className="te-th" style={{ textAlign: 'right', width: '120px' }}>TOTAL</th>
                        </tr>
                      </thead>
                      <tbody className="te-tbody">
                        {form.partidas.map((p, i) => (
                          <tr key={p.id}>
                            <td className="te-td" style={{ fontSize: '11px', textAlign: 'center', fontWeight: 'bold', color: '#64748b', padding: '12px 8px' }}>{i + 1}</td>
                            <td className="te-td" style={{ padding: '12px 8px', fontSize: '11px', color: '#1e293b' }}>{p.clasificacion}</td>
                            <td className="te-td" style={{ padding: '12px 8px', fontSize: '11px', color: '#1e293b' }}>{p.categoria}</td>
                            <td className="te-td" style={{ padding: '12px 8px', textAlign: 'center', fontSize: '11px', color: '#1e293b' }}>{p.cantidad}</td>
                            <td className="te-td" style={{ padding: '12px 8px', textAlign: 'center', fontSize: '11px', color: '#1e293b' }}>{p.unidad}</td>
                            <td className="te-td" style={{ padding: '12px 8px', fontSize: '11px', color: '#1e293b' }}>{p.descripcion}</td>
                            <td className="te-td" style={{ padding: '8px 4px' }}>
                              <input
                                className="te-input"
                                value={p.beneficiario || ''}
                                onChange={(e) => manejarCambioPartida(i, 'beneficiario', e.target.value)}
                                disabled={isEditing}
                                placeholder="Beneficiario"
                                style={{
                                  width: '100%',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '8px',
                                  padding: '6px 10px',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  backgroundColor: 'white',
                                  boxSizing: 'border-box'
                                }}
                              />
                            </td>
                            <td className="te-td" style={{ padding: '12px 8px', textAlign: 'right', fontSize: '11px', color: '#1e293b' }}>$ {p.pu?.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</td>
                            <td className="te-td" style={{ textAlign: 'right', fontWeight: 'bold', fontSize: '11px', paddingRight: '10px', color: '#1e293b' }}>
                              $ {p.total.toLocaleString('de-DE', { minimumFractionDigits: 2 })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* SECCIÓN DE SOPORTES Y TOTALES */}
                  <div style={{ display: 'flex', gap: '20px', marginTop: '20px', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    {/* IZQUIERDA: SOPORTES COMPACTOS */}
                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
                        <button
                          onClick={() => setMostrarSoportes(!mostrarSoportes)}
                          style={{
                            padding: '6px 14px', borderRadius: '8px',
                            display: 'flex', alignItems: 'center', gap: '8px',
                            cursor: 'pointer', transition: 'all 0.2s',
                            backgroundColor: mostrarSoportes ? '#10b981' : '#f8fafc',
                            color: mostrarSoportes ? 'white' : '#64748b',
                            border: '1px solid #cbd5e1',
                            fontSize: '0.7rem',
                            fontWeight: '900'
                          }}
                        >
                          <Camera size={14} /> {mostrarSoportes ? 'OCULTAR SOPORTES' : 'VER SOPORTES'}
                        </button>

                        {mostrarSoportes && (
                          <label
                            style={{
                              padding: '6px 14px', borderRadius: '8px',
                              display: 'flex', alignItems: 'center', gap: '8px',
                              cursor: loading ? 'not-allowed' : 'pointer',
                              backgroundColor: '#0ea5e9',
                              color: 'white',
                              border: 'none',
                              fontSize: '0.7rem',
                              fontWeight: '900',
                              boxShadow: '0 2px 4px rgba(14, 165, 233, 0.2)'
                            }}
                          >
                            {loading ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
                            {loading ? 'SUBIENDO...' : 'AÑADIR'}
                            <input type="file" style={{ display: 'none' }} onChange={manejarSubidaSoporte} disabled={loading} accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv" />
                          </label>
                        )}
                      </div>

                      {mostrarSoportes && (
                        <div
                          style={{
                            padding: '15px',
                            backgroundColor: '#f8fafc',
                            borderRadius: '12px',
                            border: '1px dashed #cbd5e1',
                            minHeight: '80px',
                            boxSizing: 'border-box'
                          }}
                        >
                          {parsearFacturaUrls(form.facturas_url).length === 0 ? (
                            <div style={{ color: '#94a3b8', fontSize: '0.75rem', padding: '10px' }}>
                              No hay soportes adjuntos. Haz clic en AÑADIR para subir.
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                              {parsearFacturaUrls(form.facturas_url).map((item, idx) => {
                                if (!item || !item.url) return null;
                                const isBase64Img = typeof item.url === 'string' && item.url.trim().startsWith('data:image/');
                                const isBase64Pdf = typeof item.url === 'string' && item.url.trim().startsWith('data:application/pdf');
                                const lowerUrl = typeof item.url === 'string' ? item.url.split('?')[0].toLowerCase() : '';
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
                                  <div key={idx} style={{ position: 'relative', width: '60px', height: '60px' }}>
                                    <a href={item.url} target="_blank" rel="noreferrer" style={{
                                      display: 'block', width: '100%', height: '100%',
                                      borderRadius: '8px', overflow: 'hidden', border: '1px solid #cbd5e1',
                                      backgroundColor: 'white'
                                    }} title={item.name}>
                                      {isImg ? (
                                        <img src={item.url} alt={item.name || `Soporte ${idx}`} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                      ) : (
                                        <div style={{
                                          width: '100%', height: '100%',
                                          display: 'flex', flexDirection: 'column',
                                          alignItems: 'center', justifyContent: 'center',
                                          backgroundColor: fileInfo.bgColor, color: fileInfo.iconColor
                                        }}>
                                          <FileText size={16} style={{ marginBottom: '1px' }} />
                                          <span style={{ fontSize: '6px', fontWeight: 'bold', textTransform: 'uppercase' }}>{fileInfo.label}</span>
                                        </div>
                                      )}
                                    </a>
                                    <button
                                      onClick={() => eliminarSoporte(idx)}
                                      style={{ position: 'absolute', top: '-5px', right: '-5px', backgroundColor: '#ef4444', color: 'white', border: 'none', borderRadius: '50%', width: '18px', height: '18px', fontSize: '9px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
                                    >
                                      ✕
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* DERECHA: TOTALES */}
                    <div className="totals-container" style={{ width: '100%', maxWidth: '350px', minWidth: '350px', marginTop: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', color: '#64748b' }}>
                        <span style={{ fontSize: '12px', fontWeight: 'bold' }}>SUB-TOTAL ESTIMADO:</span>
                        <span style={{ fontSize: '12px', fontWeight: 'bold' }}>$ {subtotalTotal.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid #e2e8f0', paddingTop: '10px', color: '#1e3a8a' }}>
                        <span style={{ fontWeight: '900', fontSize: '1rem' }}>TOTAL ESTIMADO {form.con_iva !== false ? "(C/IVA)" : "(S/IVA)"}:</span>
                        <span style={{ fontSize: '1.2rem', fontWeight: '900' }}>$ {totalGeneral.toLocaleString('de-DE', { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* --- PIE DE PÁGINA FIJO --- */}
              <div style={{ flexShrink: 0, padding: '20px 35px', borderTop: '1px solid rgba(226, 232, 240, 0.5)', backgroundColor: 'rgba(255, 255, 255, 0.3)', display: 'flex', justifyContent: 'flex-end', gap: '15px', alignItems: 'center' }}>
                {!isEditing ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 'bold', color: '#475569', cursor: 'pointer', userSelect: 'none', marginRight: '6px' }}>
                    <input
                      type="checkbox"
                      checked={form.con_iva !== false}
                      onChange={(e) => setForm({ ...form, con_iva: e.target.checked })}
                      style={{ width: '15px', height: '15px', accentColor: '#0ea5e9', cursor: 'pointer' }}
                    />
                    ¿Con IVA (16%)?
                  </label>
                ) : (
                  <span style={{ fontSize: '0.7rem', fontWeight: '800', color: (form.con_iva !== false) ? '#16a34a' : '#ef4444', backgroundColor: (form.con_iva !== false) ? '#f0fdf4' : '#fef2f2', padding: '3px 8px', borderRadius: '6px', marginRight: '6px' }}>
                    {(form.con_iva !== false) ? 'CON IVA (16%)' : 'SIN IVA'}
                  </span>
                )}
                {(() => {
                  if (!isEditing || !(form.status || '').toLowerCase().includes('pendiente aprobaci')) return null;

                  const userDeptoNorm = (currentUser?.departamento || '').toLowerCase().trim();
                  const ticketDeptoNorm = (form.departamento || '').toLowerCase().trim();
                  const coincideDepto = userDeptoNorm && ticketDeptoNorm && (
                    userDeptoNorm.includes(ticketDeptoNorm) || ticketDeptoNorm.includes(userDeptoNorm)
                  );

                  const obrasUsuario = [
                    ...(currentUser?.obras_asignadas || []),
                    ...(currentUser?.contrato ? [currentUser.contrato] : [])
                  ].map(o => String(o).toUpperCase().trim());
                  const ticketCcNorm = String(form.centro_costo || form.partidas?.[0]?.cc || '').toUpperCase().trim();
                  const coincideObra = ticketCcNorm && obrasUsuario.includes(ticketCcNorm);

                  const esAprobadorAsignado = form.aprobador_id === currentUser?.id;
                  const sinAprobadorAsignado = !form.aprobador_id;
                  const esAdmin = currentUser?.esAdminReal || currentUser?.esSuperAdmin || currentUser?.esAdminGlobal;

                  const puedeAprobar = esAdmin || (esGerente && (esAprobadorAsignado || coincideDepto || coincideObra || sinAprobadorAsignado));

                  if (!puedeAprobar) return null;

                  return (
                    <>
                      <button
                        onClick={aprobarTicket}
                        disabled={loading}
                        style={{
                          padding: '10px 25px',
                          borderRadius: '12px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #10b981, #059669)',
                          color: 'white',
                          fontWeight: 'bold',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                          boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                        }}
                      >
                        <CheckCircle2 size={16} /> APROBAR TICKET
                      </button>
                      <button
                        onClick={rechazarTicket}
                        disabled={loading}
                        style={{
                          padding: '10px 25px',
                          borderRadius: '12px',
                          border: 'none',
                          background: 'linear-gradient(135deg, #ef4444, #dc2626)',
                          color: 'white',
                          fontWeight: 'bold',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '8px',
                          cursor: 'pointer',
                          fontSize: '0.85rem',
                          boxShadow: '0 4px 12px rgba(239, 68, 68, 0.25)'
                        }}
                      >
                        <X size={16} /> RECHAZAR
                      </button>
                    </>
                  );
                })()}
                {isEditing && (
                  <button
                    onClick={generarTicketPDF}
                    style={{
                      padding: '10px 25px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#1e293b',
                      color: 'white',
                      fontWeight: 'bold',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      fontSize: '0.85rem',
                      boxShadow: '0 4px 12px rgba(30, 41, 59, 0.2)'
                    }}
                  >
                    <FileText size={16} /> PDF
                  </button>
                )}
                <button
                  onClick={() => setShowModal(false)}
                  style={{
                    padding: '10px 25px',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    background: 'white',
                    fontWeight: 'bold',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    color: '#1e293b',
                    fontSize: '0.85rem'
                  }}
                >
                  <ArrowLeft size={16} /> VOLVER
                </button>
                {!isEditing && (
                  <button
                    onClick={emitirTicket}
                    disabled={loading}
                    style={{
                      padding: '10px 35px',
                      borderRadius: '12px',
                      border: 'none',
                      background: '#2563eb',
                      color: 'white',
                      fontWeight: 'bold',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(37, 99, 235, 0.2)',
                      fontSize: '0.85rem'
                    }}
                  >
                    {loading ? 'PROCESANDO...' : 'EMITIR Y FINALIZAR TICKET'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </TicketErrorBoundary>
      )}
    </div>
  );
};

const TicketExpressWithBoundary = (props) => (
  <TicketErrorBoundary>
    <TicketExpress {...props} />
  </TicketErrorBoundary>
);

export default TicketExpressWithBoundary;
