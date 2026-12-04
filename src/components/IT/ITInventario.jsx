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
  ArchiveX,
  Search,
  Plus,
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
} from 'lucide-react';
import { calcularSemaforoMtto, calcularAlertaBateriaUPS, formatearFecha } from '../../constants/itConstants';
import { registrarMantenimiento } from '../../services/itService';
import ITActivoFormModal from './ITActivoFormModal';
import ITReasignarModal from './ITReasignarModal';
import ITBajaModal from './ITBajaModal';
import ITDetalleDrawer from './ITDetalleDrawer';

const CATEGORIAS = [
  { id: 'equipos_computo', label: 'Cómputo', icon: Laptop, dataKey: 'equipos' },
  { id: 'monitores', label: 'Monitores', icon: Monitor, dataKey: 'monitores' },
  { id: 'impresoras', label: 'Impresoras', icon: Printer, dataKey: 'impresoras' },
  { id: 'red_infraestructura', label: 'Red', icon: Wifi, dataKey: 'redInfra' },
  { id: 'energia_ups', label: 'Energía / UPS', icon: Zap, dataKey: 'energiaUps' },
  { id: 'camaras_cctv', label: 'Cámaras / CCTV', icon: Camera, dataKey: 'camaras' },
  { id: 'equipos_inactivos', label: 'Inactivos', icon: ArchiveX, dataKey: 'inactivos' },
];

export default function ITInventario({ data, allEquipos, ejecutadoPor, filtroRapido, onReload, onGenerarActa }) {
  const [catActiva, setCatActiva] = useState('equipos_computo');
  const [vista, setVista] = useState('cards'); // 'cards' | 'table'
  const [busqueda, setBusqueda] = useState('');
  const [filtroDpto, setFiltroDpto] = useState('TODOS');
  const [filtroEstatus, setFiltroEstatus] = useState('TODOS');
  const [filtroActa, setFiltroActa] = useState('TODAS');

  const [modalForm, setModalForm] = useState(null); // { tabla, registro }
  const [modalReasignar, setModalReasignar] = useState(null);
  const [modalBaja, setModalBaja] = useState(null); // { tabla, activo }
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

  const catConfig = CATEGORIAS.find((c) => c.id === catActiva) || CATEGORIAS[0];
  const registrosBase = useMemo(() => data[catConfig.dataKey] || [], [data, catConfig.dataKey]);

  const eqById = useMemo(() => new Map((allEquipos || []).map((e) => [e.id, e.id_activo])), [allEquipos]);

  const departamentosDisponibles = useMemo(() => {
    const set = new Set();
    registrosBase.forEach((r) => {
      const d = r.departamento || r.departamento_origen;
      if (d) set.add(d);
    });
    return Array.from(set).sort();
  }, [registrosBase]);

  const registrosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return registrosBase.filter((r) => {
      const dpto = r.departamento || r.departamento_origen || '';
      const est = r.estatus || r.estado || r.disposicion_final || '';
      if (filtroDpto !== 'TODOS' && dpto !== filtroDpto) return false;
      if (filtroEstatus !== 'TODOS' && est !== filtroEstatus) return false;
      if (catActiva === 'equipos_computo' && filtroActa !== 'TODAS' && r.acta_entrega !== filtroActa) return false;
      if (q) {
        const blob = Object.values(r).filter((v) => typeof v === 'string' || typeof v === 'number').join(' ').toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [registrosBase, busqueda, filtroDpto, filtroEstatus, filtroActa, catActiva]);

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
          className="it-btn it-btn-primary"
          onClick={() => setModalForm({ tabla: catActiva, registro: null })}
        >
          <Plus size={15} />
          <span>Registrar Activo</span>
        </button>
      </div>

      {/* VISTA TARJETAS (OPCIÓN C PRECISION) */}
      {vista === 'cards' ? (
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
              const sem = catActiva !== 'equipos_inactivos'
                ? calcularSemaforoMtto(item.proximo_mtto, item.ultimo_mtto, item.frecuencia_dias)
                : null;
              const alertaBatUps = catActiva === 'energia_ups' ? calcularAlertaBateriaUPS(item.fecha_cambio_bateria) : null;
              const catLabel = item.tipo || item.categoria || catConfig.label;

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
                    {catActiva !== 'equipos_inactivos' && (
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
                      {catActiva !== 'equipos_inactivos' && (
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
                {catActiva !== 'equipos_inactivos' && <th>Mtto.</th>}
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
                  const sem = catActiva !== 'equipos_inactivos'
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
                      {catActiva !== 'equipos_inactivos' && (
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
                          {catActiva !== 'equipos_inactivos' && (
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

      {/* MODALES Y DRAWER */}
      {modalForm && (
        <ITActivoFormModal
          tabla={modalForm.tabla}
          registro={modalForm.registro}
          equipos={allEquipos}
          ejecutadoPor={ejecutadoPor}
          onClose={() => setModalForm(null)}
          onSaved={onReload}
        />
      )}

      {modalReasignar && (
        <ITReasignarModal
          equipo={modalReasignar}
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
