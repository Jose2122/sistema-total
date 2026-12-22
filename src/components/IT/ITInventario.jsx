import React, { useState, useMemo, useEffect } from 'react';
import { AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  Laptop,
  Monitor,
  Printer,
  Wifi,
  Zap,
  Camera,
  Smartphone,
  Cable,
  ArchiveX,
  Search,
  Plus,
  Minus,
  LayoutGrid,
  Table2,
  Eye,
  Wrench,
  ArrowLeftRight,
  FileCheck2,
  BatteryCharging,
  ShieldCheck,
  MapPin,
  Pencil,
  AlertOctagon,
  FileSpreadsheet,
} from 'lucide-react';
import {
  calcularSemaforoMtto,
  calcularAlertaBateriaUPS,
  formatearFecha,
  ACCESORIO_LABEL_MAP,
  SUCURSALES_IT,
} from '../../constants/itConstants';
import { registrarMantenimiento, ajustarStockConsumible, exportarInventarioITExcel } from '../../services/itService';
import ITActivoFormModal from './ITActivoFormModal';
import ITReasignarModal from './ITReasignarModal';
import ITBajaModal from './ITBajaModal';
import ITDetalleDrawer from './ITDetalleDrawer';

const CATEGORIAS = [
  { id: 'equipos_computo', label: 'Cómputo', icon: Laptop, dataKey: 'equipos' },
  { id: 'monitores', label: 'Monitores', icon: Monitor, dataKey: 'monitores' },
  { id: 'impresoras', label: 'Impresoras', icon: Printer, dataKey: 'impresoras' },
  { id: 'red_infraestructura', label: 'Red y Servidores', icon: Wifi, dataKey: 'redInfra' },
  { id: 'energia_ups', label: 'Energía / UPS', icon: Zap, dataKey: 'energiaUps' },
  { id: 'camaras_cctv', label: 'Seguridad / CCTV', icon: Camera, dataKey: 'camaras' },
  { id: 'accesorios_movilidad', label: 'Movilidad y Acc.', icon: Smartphone, dataKey: 'accesorios' },
  { id: 'stock_consumibles_it', label: 'Cables / Stock', icon: Cable, dataKey: 'stockConsumibles' },
  { id: 'equipos_inactivos', label: 'Inactivos', icon: ArchiveX, dataKey: 'inactivos' },
];

const esValorPendiente = (val) => {
  if (val === null || val === undefined) return true;
  const s = String(val).trim().toUpperCase();
  return (
    !s ||
    s === 'PENDIENTE' ||
    s === 'N/A' ||
    s === 'NA' ||
    s === 'NINGUNO' ||
    s === 'NINGUNA' ||
    s === 'SIN ASIGNAR' ||
    s === 'SIN SERIAL' ||
    s === 'SIN SERIAL / OEM' ||
    s === 'NO TIENE' ||
    s === 'BORROSO' ||
    s.includes('TO BE FILLED') ||
    s === 'SYSTEM SERIAL NUMBER'
  );
};

function obtenerCamposPendientes(tabla, r) {
  if (!r || tabla === 'stock_consumibles_it') return [];
  const faltantes = [];

  if (tabla === 'equipos_computo') {
    if (String(r.estatus || '').toUpperCase() === 'PENDIENTE' || String(r.tipo || '').toUpperCase() === 'PENDIENTE') {
      faltantes.push('Tipo/Estatus');
    }
    if (esValorPendiente(r.responsable)) faltantes.push('Responsable');
    if (esValorPendiente(r.hostname)) faltantes.push('Hostname');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial_equipo)) faltantes.push('Serial');
    if (esValorPendiente(r.procesador)) faltantes.push('Procesador');
    if (!r.ram_gb || Number(r.ram_gb) <= 0) faltantes.push('RAM');
    if (!r.disco_gb || Number(r.disco_gb) <= 0) faltantes.push('Disco');
    if (esValorPendiente(r.sistema_operativo)) faltantes.push('S.O.');
    return faltantes;
  }

  if (tabla === 'monitores') {
    if (esValorPendiente(r.responsable)) faltantes.push('Responsable');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.tamano_pulgadas)) faltantes.push('Tamaño');
    if (esValorPendiente(r.serial_monitor)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'impresoras') {
    if (esValorPendiente(r.responsable_usuario)) faltantes.push('Responsable');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial_impresora)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'red_infraestructura') {
    if (esValorPendiente(r.ubicacion_nodo)) faltantes.push('Ubicación');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'energia_ups') {
    if (esValorPendiente(r.responsable_equipo)) faltantes.push('Responsable');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.capacidad_va)) faltantes.push('Capacidad');
    if (esValorPendiente(r.serial)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'camaras_cctv') {
    if (esValorPendiente(r.zona_ubicacion)) faltantes.push('Zona');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'accesorios_movilidad') {
    if (esValorPendiente(r.responsable)) faltantes.push('Responsable');
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial)) faltantes.push('Serial');
    return faltantes;
  }

  if (tabla === 'equipos_inactivos') {
    if (esValorPendiente(r.marca)) faltantes.push('Marca');
    if (esValorPendiente(r.modelo)) faltantes.push('Modelo');
    if (esValorPendiente(r.serial)) faltantes.push('Serial');
    if (esValorPendiente(r.motivo_falla)) faltantes.push('Motivo');
    return faltantes;
  }

  return faltantes;
}

export default function ITInventario({
  data,
  allData,
  allEquipos,
  directorio,
  ejecutadoPor,
  filtroRapido,
  activoDeepLink,
  onDeepLinkHandled,
  onReload,
  onGenerarActa,
}) {
  const [catActiva, setCatActiva] = useState('equipos_computo');
  const [vista, setVista] = useState('cards'); // 'cards' | 'table'
  const [busqueda, setBusqueda] = useState('');
  const [filtroDpto, setFiltroDpto] = useState('TODOS');
  const [filtroEstatus, setFiltroEstatus] = useState('TODOS');
  const [filtroActa, setFiltroActa] = useState('TODAS');
  const [soloDataPendiente, setSoloDataPendiente] = useState(false);

  const [modalForm, setModalForm] = useState(null); // { tabla, registro }
  const [modalReasignar, setModalReasignar] = useState(null);
  const [modalBaja, setModalBaja] = useState(null); // { tabla, activo }
  const [modalStock, setModalStock] = useState(null); // { item, tipo: 'ENTRADA' | 'SALIDA' }
  const [stockForm, setStockForm] = useState({ sucursal: 'MCBO', cantidad: 1, destinatario: '', motivo: '' });
  const [stockSaving, setStockSaving] = useState(false);
  const [drawerActivo, setDrawerActivo] = useState(null); // { tabla, activo }
  const [mttoLoadingId, setMttoLoadingId] = useState(null);

  useEffect(() => {
    if (!filtroRapido) return;
    if (filtroRapido.tab) setCatActiva(filtroRapido.tab);
    if (filtroRapido.acta) {
      setCatActiva('equipos_computo');
      setFiltroActa(filtroRapido.acta);
    }
  }, [filtroRapido]);

  useEffect(() => {
    if (!activoDeepLink) return;
    const target = String(activoDeepLink).trim().toUpperCase();
    const src = allData || data;
    const lookups = [
      { tabla: 'equipos_computo', arr: src.equipos, key: 'id_activo' },
      { tabla: 'monitores', arr: src.monitores, key: 'id_monitor' },
      { tabla: 'impresoras', arr: src.impresoras, key: 'id_impresora' },
      { tabla: 'red_infraestructura', arr: src.redInfra, key: 'id_activo' },
      { tabla: 'energia_ups', arr: src.energiaUps, key: 'id_activo' },
      { tabla: 'camaras_cctv', arr: src.camaras, key: 'id_camara' },
      { tabla: 'accesorios_movilidad', arr: src.accesorios, key: 'id_activo' },
      { tabla: 'equipos_inactivos', arr: src.inactivos, key: 'id_baja' },
    ];
    for (const l of lookups) {
      const found = (l.arr || []).find((item) => String(item[l.key] || '').trim().toUpperCase() === target);
      if (found) {
        setCatActiva(l.tabla);
        setBusqueda(target);
        setDrawerActivo({ tabla: l.tabla, activo: found });
        if (onDeepLinkHandled) onDeepLinkHandled();
        // Limpiar query ?activo= para que al cerrar no se reabra
        try {
          const url = new URL(window.location.href);
          url.searchParams.delete('activo');
          window.history.replaceState({}, '', url.toString());
        } catch {
          // ignore
        }
        break;
      }
    }
  }, [activoDeepLink, allData, data, onDeepLinkHandled]);

  const catConfig = CATEGORIAS.find((c) => c.id === catActiva) || CATEGORIAS[0];
  const registrosBase = useMemo(() => data[catConfig.dataKey] || [], [data, catConfig.dataKey]);

  const eqById = useMemo(() => new Map((allEquipos || []).map((e) => [e.id, e.id_activo])), [allEquipos]);

  const responsablesInventario = useMemo(() => {
    const list = [];
    (allEquipos || []).forEach((e) => {
      if (e.responsable && e.responsable !== 'SIN ASIGNAR') {
        list.push({ nombre: String(e.responsable).toUpperCase().trim(), departamento: e.departamento || 'SIN ASIGNAR' });
      }
    });
    return list;
  }, [allEquipos]);

  const marcasPorTabla = useMemo(() => {
    const src = allData || data;
    const ext = (arr) => Array.from(new Set((arr || []).map((x) => x.marca).filter(Boolean)));
    return {
      equipos_computo: ext(src.equipos),
      monitores: ext(src.monitores),
      impresoras: ext(src.impresoras),
      red_infraestructura: ext(src.redInfra),
      energia_ups: ext(src.energiaUps),
      camaras_cctv: ext(src.camaras),
      accesorios_movilidad: ext(src.accesorios),
      equipos_inactivos: ext(src.inactivos),
    };
  }, [allData, data]);

  const departamentosDisponibles = useMemo(() => {
    const set = new Set();
    registrosBase.forEach((r) => {
      const d = r.departamento || r.departamento_origen;
      if (d) set.add(d);
    });
    return Array.from(set).sort();
  }, [registrosBase]);

  const cantidadDataPendiente = useMemo(() => {
    if (catActiva === 'stock_consumibles_it') return 0;
    return registrosBase.filter((r) => obtenerCamposPendientes(catActiva, r).length > 0).length;
  }, [registrosBase, catActiva]);

  const registrosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return registrosBase.filter((r) => {
      const dpto = r.departamento || r.departamento_origen || '';
      const est = r.estatus || r.estado || r.disposicion_final || '';
      if (filtroDpto !== 'TODOS' && dpto !== filtroDpto) return false;
      if (filtroEstatus !== 'TODOS' && est !== filtroEstatus) return false;
      if (catActiva === 'equipos_computo' && filtroActa !== 'TODAS' && r.acta_entrega !== filtroActa) return false;
      if (soloDataPendiente && obtenerCamposPendientes(catActiva, r).length === 0) return false;
      if (q) {
        const blob = Object.values(r).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [registrosBase, busqueda, filtroDpto, filtroEstatus, filtroActa, soloDataPendiente, catActiva]);

  const handleMttoRapido = async (activo, e) => {
    if (e) e.stopPropagation();
    setMttoLoadingId(activo.id);
    try {
      await registrarMantenimiento(catActiva, activo, '', ejecutadoPor);
      const cod = activo.id_activo || activo.id_monitor || activo.id_impresora || activo.id_camara;
      toast.success(`Mantenimiento preventivo registrado para ${cod}`);
      onReload();
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setMttoLoadingId(null);
    }
  };

  const handleConfirmStock = async (e) => {
    e.preventDefault();
    if (!modalStock) return;
    setStockSaving(true);
    try {
      await ajustarStockConsumible(
        modalStock.item,
        {
          sucursal: stockForm.sucursal,
          tipo: modalStock.tipo,
          cantidad: stockForm.cantidad,
          destinatario: stockForm.destinatario || (modalStock.tipo === 'SALIDA' ? 'ESTACIÓN IT' : 'ALMACÉN IT'),
          motivo: stockForm.motivo,
        },
        ejecutadoPor
      );
      toast.success(`${modalStock.tipo === 'ENTRADA' ? 'Entrada' : 'Salida'} registrada en ${modalStock.item.codigo}`);
      setModalStock(null);
      setStockForm({ sucursal: 'MCBO', cantidad: 1, destinatario: '', motivo: '' });
      onReload();
    } catch (err) {
      toast.error(`Error ajustando stock: ${err.message}`);
    } finally {
      setStockSaving(false);
    }
  };

  const getBadgeTone = (est) => {
    if (!est) return 'neutral';
    const u = est.toUpperCase();
    if (['NUEVO', 'OPERATIVO', 'OPERATIVA', 'FIRMADA'].includes(u)) return 'success';
    if (['USADO', 'DISPONIBLE'].includes(u)) return 'primary';
    if (['PENDIENTE', 'EN REVISION', 'CON DETALLE', 'EN TALLER'].includes(u)) return 'warning';
    if (['DAÑADO', 'DAÑADA', 'SIN SEÑAL', 'DESINCORPORADO'].includes(u)) return 'danger';
    return 'neutral';
  };

  return (
    <div>
      {/* Pestañas de Categorías */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
        {CATEGORIAS.map((c) => {
          const Icon = c.icon;
          const count = (data[c.dataKey] || []).length;
          const active = catActiva === c.id;
          return (
            <button
              key={c.id}
              type="button"
              className={`it-btn ${active ? 'it-btn-primary' : ''}`}
              onClick={() => {
                setCatActiva(c.id);
                setFiltroDpto('TODOS');
                setFiltroEstatus('TODOS');
                setFiltroActa('TODAS');
              }}
            >
              <Icon size={15} />
              <span>{c.label}</span>
              <span
                style={{
                  fontSize: '0.68rem',
                  padding: '1px 7px',
                  borderRadius: 999,
                  background: active ? 'rgba(255,255,255,0.2)' : 'var(--it-surface-2)',
                  color: active ? '#fff' : 'var(--it-text-muted)',
                }}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Barra de Búsqueda, Filtros y Switch Tarjetas/Tabla */}
      <div className="it-toolbar">
        <div className="it-search-box">
          <Search size={15} />
          <input
            type="text"
            className="it-input"
            placeholder="Buscar por código, responsable, serial, marca, hostname..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <select className="it-select" value={filtroDpto} onChange={(e) => setFiltroDpto(e.target.value)}>
          <option value="TODOS">Departamento (Todos)</option>
          {departamentosDisponibles.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>

        {catActiva === 'equipos_computo' && (
          <select className="it-select" value={filtroActa} onChange={(e) => setFiltroActa(e.target.value)}>
            <option value="TODAS">Acta (Todas)</option>
            <option value="PENDIENTE">Acta Pendiente</option>
            <option value="FIRMADA">Acta Firmada</option>
            <option value="DEVUELTA">Devuelta</option>
            <option value="N/A">N/A</option>
          </select>
        )}

        {catActiva !== 'stock_consumibles_it' && (
          <button
            type="button"
            className="it-btn"
            onClick={() => setSoloDataPendiente((v) => !v)}
            title="Mostrar únicamente equipos con campos vacíos o pendientes por completar"
            style={{
              background: soloDataPendiente ? '#d97706' : 'rgba(245, 158, 11, 0.12)',
              color: soloDataPendiente ? '#ffffff' : '#b45309',
              border: `1.5px solid ${soloDataPendiente ? '#b45309' : 'rgba(217, 119, 6, 0.4)'}`,
              fontWeight: 800,
            }}
          >
            <AlertOctagon size={14} />
            <span>Data Pendiente ({cantidadDataPendiente})</span>
          </button>
        )}

        <div className="it-segmented">
          <button type="button" className={`it-segmented-btn ${vista === 'cards' ? 'active' : ''}`} onClick={() => setVista('cards')} title="Vista Tarjetas">
            <LayoutGrid size={14} /> Tarjetas
          </button>
          <button type="button" className={`it-segmented-btn ${vista === 'table' ? 'active' : ''}`} onClick={() => setVista('table')} title="Vista Tabla">
            <Table2 size={14} /> Tabla
          </button>
        </div>

        <button
          type="button"
          className="it-btn it-btn-teal"
          onClick={() => {
            exportarInventarioITExcel(data);
            toast.success('Inventario IT exportado a Excel (.xlsx)');
          }}
          title="Exportar inventario completo a Excel (.xlsx)"
        >
          <FileSpreadsheet size={15} />
          <span>Exportar Excel</span>
        </button>

        <button
          type="button"
          className="it-btn it-btn-primary"
          onClick={() => setModalForm({ tabla: catActiva, registro: null })}
        >
          <Plus size={15} />
          <span>Registrar Activo</span>
        </button>
      </div>

      {/* VISTA ESPECIAL PARA CONSUMIBLES Y CABLES (STOCK POR LOTE) */}
      {catActiva === 'stock_consumibles_it' ? (
        <div className="it-table-wrap">
          <table className="it-table">
            <thead>
              <tr>
                <th>Código Lote</th>
                <th>Sigla</th>
                <th>Consumible / Cable</th>
                <th style={{ textAlign: 'center' }}>MCBO</th>
                <th style={{ textAlign: 'center' }}>Campo Boscán</th>
                <th style={{ textAlign: 'center' }}>Total</th>
                <th style={{ textAlign: 'center' }}>Mín.</th>
                <th>Estatus Stock</th>
                <th style={{ textAlign: 'right' }}>Movimiento Rápido</th>
              </tr>
            </thead>
            <tbody>
              {registrosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--it-text-subtle)' }}>
                    {data.needsMigrationV3
                      ? 'Ejecuta la migración SQL v3 (20261207_reestructuracion_catalogo_it_v3.sql) en Supabase para activar el control de stock de cables y consumibles.'
                      : 'Sin ítems de stock registrados.'}
                  </td>
                </tr>
              ) : (
                registrosFiltrados.map((item) => {
                  const total = Number(item.stock_mcbo || 0) + Number(item.stock_campo_boscan || 0);
                  const bajo = total <= Number(item.stock_minimo || 0);
                  return (
                    <tr key={item.id}>
                      <td><span className="it-code-chip">{item.codigo}</span></td>
                      <td><span className="it-badge neutral">{item.sigla}</span></td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{item.nombre}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)' }}>{item.descripcion}</div>
                      </td>
                      <td style={{ textAlign: 'center', fontWeight: 800 }}>{item.stock_mcbo}</td>
                      <td style={{ textAlign: 'center', fontWeight: 800 }}>{item.stock_campo_boscan}</td>
                      <td style={{ textAlign: 'center', fontWeight: 900, color: 'var(--it-primary)' }}>{total}</td>
                      <td style={{ textAlign: 'center', color: 'var(--it-text-subtle)' }}>{item.stock_minimo}</td>
                      <td>
                        <span className={`it-badge ${total === 0 ? 'danger' : bajo ? 'warning' : 'success'}`}>
                          {total === 0 ? 'SIN STOCK' : bajo ? 'STOCK BAJO' : 'ÓPTIMO'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="it-btn it-btn-teal it-btn-sm"
                            onClick={() => setModalStock({ item, tipo: 'ENTRADA' })}
                          >
                            <Plus size={12} /> Entrada
                          </button>
                          <button
                            type="button"
                            className="it-btn it-btn-sm"
                            onClick={() => setModalStock({ item, tipo: 'SALIDA' })}
                            disabled={total === 0}
                          >
                            <Minus size={12} /> Salida
                          </button>
                          <button
                            type="button"
                            className="it-btn it-btn-icon"
                            title="Editar ítem"
                            onClick={() => setModalForm({ tabla: 'stock_consumibles_it', registro: item })}
                          >
                            <Pencil size={13} />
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
      ) : vista === 'cards' ? (
        registrosFiltrados.length === 0 ? (
          <div className="it-panel" style={{ textAlign: 'center', padding: 40, color: 'var(--it-text-subtle)' }}>
            No se encontraron activos en esta categoría con los filtros aplicados.
          </div>
        ) : (
          <div className="it-assets-grid">
            {registrosFiltrados.map((item) => {
              const codigo = item.id_activo || item.id_monitor || item.id_impresora || item.id_camara || item.id_baja;
              const responsable =
                item.responsable ||
                item.responsable_usuario ||
                item.responsable_equipo ||
                item.ubicacion_nodo ||
                item.zona_ubicacion ||
                item.ultimo_responsable ||
                'SIN ASIGNAR';
              const dpto =
                item.departamento ||
                item.departamento_origen ||
                (catActiva === 'camaras_cctv' ? item.ip_o_canal || 'CCTV' : 'SIN ASIGNAR');
              const serial = item.serial_equipo || item.serial_monitor || item.serial_impresora || item.serial || 'N/A';
              const estatus = item.estatus || item.estado || item.disposicion_final;
              const sem = catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad'
                ? calcularSemaforoMtto(item.proximo_mtto, item.ultimo_mtto, item.frecuencia_dias)
                : null;
              const alertaBatUps = catActiva === 'energia_ups' ? calcularAlertaBateriaUPS(item.fecha_cambio_bateria) : null;
              const catLabel =
                catActiva === 'accesorios_movilidad'
                  ? `${item.categoria} • ${ACCESORIO_LABEL_MAP[item.categoria] || item.categoria}`
                  : item.tipo || item.categoria || catConfig.label;

              return (
                <div
                  key={item.id}
                  className="it-asset-card"
                  onClick={() => setDrawerActivo({ tabla: catActiva, activo: item })}
                  style={{ cursor: 'pointer' }}
                >
                  <div className="it-asset-card-head">
                    <div>
                      <div className="it-asset-cat">{catLabel}</div>
                      <div className="it-code-row">
                        <span className="it-code-id">{codigo}</span>
                        <span className="it-code-chip" title="Serial">{String(serial).slice(0, 16)}</span>
                      </div>
                    </div>
                    <span className={`it-badge ${getBadgeTone(estatus)}`}>{estatus}</span>
                  </div>

                  <div className="it-kv-list">
                    <div className="it-kv-row">
                      <span className="it-kv-label">Equipo:</span>
                      <span className="it-kv-val">{item.marca} {item.modelo || item.tamano_pulgadas || ''}</span>
                    </div>
                    <div className="it-kv-row">
                      <span className="it-kv-label">{catActiva === 'camaras_cctv' ? 'Zona:' : catActiva === 'red_infraestructura' ? 'Nodo:' : 'Custodio:'}</span>
                      <span className="it-kv-val">{responsable}</span>
                    </div>
                    <div className="it-kv-row">
                      <span className="it-kv-label">{catActiva === 'camaras_cctv' ? 'IP / Canal:' : 'Departamento:'}</span>
                      <span className="it-kv-val">{dpto}</span>
                    </div>
                    <div className="it-kv-row">
                      <span className="it-kv-label">Ubicación:</span>
                      <span className="it-kv-val" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <MapPin size={12} style={{ color: 'var(--it-primary)' }} /> {item.sucursal}
                      </span>
                    </div>
                    {catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad' && (
                      <div className="it-kv-row">
                        <span className="it-kv-label">Próx. Mtto:</span>
                        <span className="it-kv-val">{formatearFecha(item.proximo_mtto)}</span>
                      </div>
                    )}
                    {item.equipo_asociado_id && (
                      <div className="it-kv-row">
                        <span className="it-kv-label">Vinculado a:</span>
                        <span className="it-code-chip">{eqById.get(item.equipo_asociado_id) || 'Equipo'}</span>
                      </div>
                    )}
                    {(() => {
                      const faltan = obtenerCamposPendientes(catActiva, item);
                      if (faltan.length === 0) return null;
                      return (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '5px 8px',
                            borderRadius: 8,
                            background: 'rgba(245, 158, 11, 0.12)',
                            border: '1px solid rgba(217, 119, 6, 0.35)',
                            color: '#92400e',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            lineHeight: 1.35,
                          }}
                          title={`Campos pendientes por completar: ${faltan.join(', ')}`}
                        >
                          Pendiente llenar: {faltan.slice(0, 4).join(', ')}
                          {faltan.length > 4 ? ` (+${faltan.length - 4})` : ''}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Footer con 3 Mini-Indicadores + Ficha Técnica */}
                  <div className="it-asset-card-foot" onClick={(e) => e.stopPropagation()}>
                    <div className="it-mini-indicators">
                      {catActiva === 'equipos_computo' && (
                        <>
                          <span
                            className="it-mini-dot"
                            title={`Acta: ${item.acta_entrega}`}
                            style={{
                              background: item.acta_entrega === 'FIRMADA' ? 'var(--it-success-soft)' : 'var(--it-warning-soft)',
                              color: item.acta_entrega === 'FIRMADA' ? 'var(--it-success)' : 'var(--it-warning)',
                            }}
                          >
                            <FileCheck2 size={14} />
                          </span>
                          <span
                            className="it-mini-dot"
                            title={`Batería: ${item.estado_bateria}`}
                            style={{
                              background: item.estado_bateria === 'DAÑADA' ? 'var(--it-danger-soft)' : 'var(--it-primary-soft)',
                              color: item.estado_bateria === 'DAÑADA' ? 'var(--it-danger)' : 'var(--it-primary)',
                            }}
                          >
                            <BatteryCharging size={14} />
                          </span>
                        </>
                      )}
                      {alertaBatUps && (
                        <span
                          className="it-mini-dot"
                          title={alertaBatUps.label}
                          style={{
                            background: `var(--it-${alertaBatUps.tone}-soft)`,
                            color: `var(--it-${alertaBatUps.tone})`,
                          }}
                        >
                          <BatteryCharging size={14} />
                        </span>
                      )}
                      {sem && (
                        <span
                          className="it-mini-dot"
                          title={`Mantenimiento: ${sem.label}`}
                          style={{
                            background: `var(--it-${sem.tone}-soft)`,
                            color: `var(--it-${sem.tone})`,
                          }}
                        >
                          <ShieldCheck size={14} />
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad' && (
                        <button
                          type="button"
                          className="it-btn it-btn-sm"
                          title="Registrar Mantenimiento Hoy (1 clic)"
                          disabled={mttoLoadingId === item.id}
                          onClick={(e) => handleMttoRapido(item, e)}
                        >
                          <Wrench size={12} />
                        </button>
                      )}
                      {catActiva === 'equipos_computo' && (
                        <button
                          type="button"
                          className="it-btn it-btn-sm"
                          title="Reasignar / Devolver"
                          onClick={() => setModalReasignar(item)}
                        >
                          <ArrowLeftRight size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="it-btn it-btn-sm"
                        style={{ color: 'var(--it-primary)' }}
                        onClick={() => setDrawerActivo({ tabla: catActiva, activo: item })}
                      >
                        <Eye size={13} /> Ficha Técnica
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* VISTA TABLA EJECUTIVA (OPCIÓN A) */
        <div className="it-table-wrap">
          <table className="it-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Sede</th>
                <th>Equipo / Marca / Modelo</th>
                <th>Serial</th>
                <th>Responsable / Dpto.</th>
                <th>Estatus</th>
                {catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad' && <th>Mtto.</th>}
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {registrosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--it-text-subtle)' }}>
                    Sin registros para mostrar.
                  </td>
                </tr>
              ) : (
                registrosFiltrados.map((item) => {
                  const codigo = item.id_activo || item.id_monitor || item.id_impresora || item.id_camara || item.id_baja;
                  const responsable =
                    item.responsable ||
                    item.responsable_usuario ||
                    item.responsable_equipo ||
                    item.ubicacion_nodo ||
                    item.zona_ubicacion ||
                    item.ultimo_responsable ||
                    'SIN ASIGNAR';
                  const dpto =
                    item.departamento ||
                    item.departamento_origen ||
                    (catActiva === 'camaras_cctv' ? `${item.ip_o_canal || 'N/A'} • ${item.dvr_nvr_asociado || ''}` : 'SIN ASIGNAR');
                  const serial = item.serial_equipo || item.serial_monitor || item.serial_impresora || item.serial || 'N/A';
                  const estatus = item.estatus || item.estado || item.disposicion_final;
                  const sem = catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad'
                    ? calcularSemaforoMtto(item.proximo_mtto, item.ultimo_mtto, item.frecuencia_dias)
                    : null;

                  return (
                    <tr key={item.id}>
                      <td><span className="it-code-chip">{codigo}</span></td>
                      <td><span className={`it-badge ${item.sucursal === 'MCBO' ? 'primary' : 'teal'}`}>{item.sucursal}</span></td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{item.marca} {item.modelo || item.tamano_pulgadas || ''}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)' }}>
                          {catActiva === 'equipos_computo'
                            ? `${item.tipo} • ${item.ram_gb}GB ${item.tipo_ram} • ${item.disco_gb}GB ${item.tipo_disco}`
                            : item.categoria || item.conexion || item.motivo_falla || ''}
                        </div>
                      </td>
                      <td style={{ fontFamily: 'var(--it-mono)', fontSize: '0.72rem' }}>{serial}</td>
                      <td>
                        <div style={{ fontWeight: 700 }}>{responsable}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)' }}>{dpto}</div>
                      </td>
                      <td>
                        <span className={`it-badge ${getBadgeTone(estatus)}`}>{estatus}</span>
                        {catActiva === 'equipos_computo' && (
                          <div style={{ fontSize: '0.66rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
                            Acta: {item.acta_entrega}
                          </div>
                        )}
                      </td>
                      {catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad' && (
                        <td>
                          <span className={`it-badge ${sem.tone}`}>{sem.label}</span>
                          <div style={{ fontSize: '0.67rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
                            {formatearFecha(item.proximo_mtto)}
                          </div>
                        </td>
                      )}
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 5 }}>
                          <button type="button" className="it-btn it-btn-icon" title="Ficha Técnica" onClick={() => setDrawerActivo({ tabla: catActiva, activo: item })}>
                            <Eye size={13} />
                          </button>
                          <button type="button" className="it-btn it-btn-icon" title="Editar" onClick={() => setModalForm({ tabla: catActiva, registro: item })}>
                            <Pencil size={13} />
                          </button>
                          {catActiva !== 'equipos_inactivos' && catActiva !== 'accesorios_movilidad' && (
                            <button type="button" className="it-btn it-btn-icon" title="Registrar Mtto Hoy" onClick={(e) => handleMttoRapido(item, e)} disabled={mttoLoadingId === item.id}>
                              <Wrench size={13} />
                            </button>
                          )}
                          {catActiva === 'equipos_computo' && (
                            <button type="button" className="it-btn it-btn-icon" title="Reasignar / Devolver" onClick={() => setModalReasignar(item)}>
                              <ArrowLeftRight size={13} />
                            </button>
                          )}
                          {catActiva !== 'equipos_inactivos' && (
                            <button type="button" className="it-btn it-btn-icon" title="Enviar a Taller / Baja" onClick={() => setModalBaja({ tabla: catActiva, activo: item })}>
                              <AlertOctagon size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* MODAL AJUSTE DE STOCK CONSUMIBLES / CABLES */}
      {modalStock && (
        <div className="it-overlay" onClick={() => setModalStock(null)}>
          <div className="it-modal" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div className="it-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>
                  {modalStock.tipo === 'ENTRADA' ? '+ Entrada de Stock' : '- Salida / Entrega'} —{' '}
                  <span className="it-code-chip">{modalStock.item.codigo}</span>
                </h3>
                <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
                  {modalStock.item.nombre}
                </div>
              </div>
            </div>
            <form onSubmit={handleConfirmStock}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-field">
                    <label>Sede</label>
                    <select className="it-select" value={stockForm.sucursal} onChange={(e) => setStockForm((p) => ({ ...p, sucursal: e.target.value }))}>
                      {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="it-field">
                    <label>Cantidad ({modalStock.item.unidad || 'UND'})</label>
                    <input type="number" min={1} className="it-input" value={stockForm.cantidad} onChange={(e) => setStockForm((p) => ({ ...p, cantidad: e.target.value }))} required />
                  </div>
                  <div className="it-field full">
                    <label>{modalStock.tipo === 'SALIDA' ? 'Entregado a / Estación' : 'Origen / Proveedor'}</label>
                    <input className="it-input" value={stockForm.destinatario} onChange={(e) => setStockForm((p) => ({ ...p, destinatario: e.target.value }))} placeholder={modalStock.tipo === 'SALIDA' ? 'Ej. TC-PC-001 / Karin Machado' : 'Ej. Compra / Almacén Central'} />
                  </div>
                  <div className="it-field full">
                    <label>Motivo / Observación</label>
                    <input className="it-input" value={stockForm.motivo} onChange={(e) => setStockForm((p) => ({ ...p, motivo: e.target.value }))} placeholder="Opcional" />
                  </div>
                </div>
              </div>
              <div className="it-modal-footer">
                <button type="button" className="it-btn" onClick={() => setModalStock(null)}>Cancelar</button>
                <button type="submit" className={`it-btn ${modalStock.tipo === 'ENTRADA' ? 'it-btn-teal' : 'it-btn-primary'}`} disabled={stockSaving}>
                  {stockSaving ? 'Guardando...' : 'Confirmar Movimiento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODALES Y DRAWER */}
      {modalForm && (
        <ITActivoFormModal
          tabla={modalForm.tabla}
          registro={modalForm.registro}
          equipos={allEquipos}
          directorio={directorio}
          responsablesInventario={responsablesInventario}
          marcasExistentes={marcasPorTabla[modalForm.tabla] || []}
          ejecutadoPor={ejecutadoPor}
          onClose={() => setModalForm(null)}
          onSaved={onReload}
        />
      )}

      {modalReasignar && (
        <ITReasignarModal
          equipo={modalReasignar}
          directorio={directorio}
          responsablesInventario={responsablesInventario}
          ejecutadoPor={ejecutadoPor}
          onClose={() => setModalReasignar(null)}
          onSaved={onReload}
        />
      )}

      {modalBaja && (
        <ITBajaModal
          tabla={modalBaja.tabla}
          activo={modalBaja.activo}
          ejecutadoPor={ejecutadoPor}
          onClose={() => setModalBaja(null)}
          onSaved={onReload}
        />
      )}

      <AnimatePresence>
        {drawerActivo && (
          <ITDetalleDrawer
            tabla={drawerActivo.tabla}
            activo={drawerActivo.activo}
            data={data}
            ejecutadoPor={ejecutadoPor}
            onClose={() => setDrawerActivo(null)}
            onEdit={(reg) => setModalForm({ tabla: drawerActivo.tabla, registro: reg })}
            onReasignar={(eq) => setModalReasignar(eq)}
            onBaja={(act) => setModalBaja({ tabla: drawerActivo.tabla, activo: act })}
            onGenerarActa={onGenerarActa}
            onReload={onReload}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
