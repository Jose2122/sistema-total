import React, { useState, useEffect, useMemo, useCallback } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  LayoutDashboard,
  Laptop,
  Wrench,
  FileCheck2,
  FileText,
  History,
  BookMarked,
  Sun,
  Moon,
  RefreshCw,
  AlertTriangle,
  FileWarning,
  Download,
  Database,
  CheckCircle2,
  FlaskConical,
  Construction,
} from 'lucide-react';
import { fetchAllITData, fetchDirectorioPersonalIT, exportarInventarioITExcel, fetchITSubmodulosEstado } from './services/itService';
import { calcularSemaforoMtto } from './constants/itConstants';
import ITDashboard from './components/IT/ITDashboard';
import ITInventario from './components/IT/ITInventario';
import ITMantenimientoPanel from './components/IT/ITMantenimientoPanel';
import ITActaEntrega from './components/IT/ITActaEntrega';
import ITEtiquetasPrint from './components/IT/ITEtiquetasPrint';
import ITBitacora from './components/IT/ITBitacora';
import ITImportadorExcel from './components/IT/ITImportadorExcel';
import ITClasificacionesGlosario from './components/IT/ITClasificacionesGlosario';
import ITFormatos from './components/IT/ITFormatos';
import ITBitacoraDiaria from './components/IT/ITBitacoraDiaria';
import './GestionIT.css';

const SUBMODULOS = [
  { id: 'it_dashboard', label: 'Panel IT', icon: LayoutDashboard },
  { id: 'it_inventario', label: 'Inventario de Activos', icon: Laptop },
  { id: 'it_mantenimiento', label: 'Mantenimientos', icon: Wrench },
  { id: 'it_documentos', label: 'Actas y Etiquetas', icon: FileCheck2 },
  { id: 'it_formatos', label: 'Formatos y Bitácora', icon: FileText },
  { id: 'it_clasificaciones', label: 'Clasificaciones y Glosario', icon: BookMarked },
  { id: 'it_bitacora', label: 'Bitácora e Importación', icon: History },
];

export default function GestionIT({ seccionInicial = 'it_dashboard', usuario, onCambiarSeccion }) {
  const [submodulo, setSubmodulo] = useState(seccionInicial);
  const [docSubTab, setDocSubTab] = useState('acta'); // 'acta' | 'etiquetas'
  const [formatosSubTab, setFormatosSubTab] = useState('formatos'); // 'formatos' | 'bitacora_diaria'
  const [bitSubTab, setBitSubTab] = useState('bitacora'); // 'bitacora' | 'importar'
  const [sedeGlobal, setSedeGlobal] = useState('TODAS'); // 'TODAS' | 'MCBO' | 'CAMPO BOSCAN'
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('sitc_it_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const [data, setData] = useState({
    needsMigration: false,
    needsMigrationV3: false,
    equipos: [],
    monitores: [],
    impresoras: [],
    redInfra: [],
    energiaUps: [],
    camaras: [],
    accesorios: [],
    stockConsumibles: [],
    inactivos: [],
    bitacora: [],
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [directorio, setDirectorio] = useState({ personas: [], gerencias: [] });
  const [activoDeepLink, setActivoDeepLink] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('activo') || '';
    } catch {
      return '';
    }
  });
  const [actaEquipoId, setActaEquipoId] = useState('');
  const [filtroRapidoInv, setFiltroRapidoInv] = useState(null);
  const [estadosSubmodulos, setEstadosSubmodulos] = useState({});

  useEffect(() => {
    fetchITSubmodulosEstado().then(({ estados }) => {
      setEstadosSubmodulos(estados || {});
    });
    const onUpdated = (e) => {
      if (e?.detail) setEstadosSubmodulos(e.detail);
      else fetchITSubmodulosEstado().then(({ estados }) => setEstadosSubmodulos(estados || {}));
    };
    window.addEventListener('sitc-it-submodulos-updated', onUpdated);
    return () => window.removeEventListener('sitc-it-submodulos-updated', onUpdated);
  }, []);

  useEffect(() => {
    if (activoDeepLink) {
      setSubmodulo('it_inventario');
    } else if (seccionInicial && SUBMODULOS.some((s) => s.id === seccionInicial)) {
      setSubmodulo(seccionInicial);
    }
  }, [seccionInicial, activoDeepLink]);

  const toggleTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    try {
      localStorage.setItem('sitc_it_theme', next);
    } catch {
      // ignore storage errors
    }
  };

  const cargarDatos = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetchAllITData();
      setData(res);
    } catch (err) {
      console.error('[GestionIT] Error cargando datos:', err);
      toast.error(`Error cargando inventario IT: ${err.message || 'Error desconocido'}`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos(false);
    fetchDirectorioPersonalIT()
      .then((dir) => setDirectorio(dir))
      .catch((err) => console.warn('[GestionIT] Directorio personal no disponible:', err));
  }, [cargarDatos]);

  const ejecutadoPor = useMemo(() => {
    if (!usuario) return 'COORDINACIÓN IT';
    const full = `${usuario.nombre || ''} ${usuario.apellido || ''}`.trim();
    return full ? full.toUpperCase() : usuario.correo || 'COORDINACIÓN IT';
  }, [usuario]);

  // Datos filtrados por sede global
  const dataFiltrada = useMemo(() => {
    if (sedeGlobal === 'TODAS') return data;
    return {
      ...data,
      equipos: data.equipos.filter((r) => r.sucursal === sedeGlobal),
      monitores: data.monitores.filter((r) => r.sucursal === sedeGlobal),
      impresoras: data.impresoras.filter((r) => r.sucursal === sedeGlobal),
      redInfra: data.redInfra.filter((r) => r.sucursal === sedeGlobal),
      energiaUps: data.energiaUps.filter((r) => r.sucursal === sedeGlobal),
      camaras: data.camaras.filter((r) => r.sucursal === sedeGlobal),
      accesorios: (data.accesorios || []).filter((r) => r.sucursal === sedeGlobal),
      inactivos: data.inactivos.filter((r) => r.sucursal === sedeGlobal),
      bitacora: data.bitacora.filter((r) => r.sucursal === sedeGlobal),
    };
  }, [data, sedeGlobal]);

  // Semáforo consolidado de mantenimiento para topbar y paneles
  const semaforoConsolidado = useMemo(() => {
    const items = [];
    dataFiltrada.equipos.forEach((e) => {
      items.push({
        id: e.id,
        tabla: 'equipos_computo',
        categoria: e.tipo || 'Cómputo',
        codigo: e.id_activo,
        sucursal: e.sucursal,
        departamento: e.departamento,
        responsable: e.responsable,
        descripcion: `${e.marca || ''} ${e.modelo || ''}`.trim(),
        ultimo_mtto: e.ultimo_mtto,
        frecuencia_dias: e.frecuencia_dias,
        proximo_mtto: e.proximo_mtto,
        raw: e,
        semaforo: calcularSemaforoMtto(e.proximo_mtto, e.ultimo_mtto, e.frecuencia_dias),
      });
    });
    dataFiltrada.monitores.forEach((m) => {
      items.push({
        id: m.id,
        tabla: 'monitores',
        categoria: 'Monitor',
        codigo: m.id_monitor,
        sucursal: m.sucursal,
        departamento: m.departamento,
        responsable: m.responsable,
        descripcion: `${m.marca || ''} ${m.tamano_pulgadas || ''}`.trim(),
        ultimo_mtto: m.ultimo_mtto,
        frecuencia_dias: m.frecuencia_dias,
        proximo_mtto: m.proximo_mtto,
        raw: m,
        semaforo: calcularSemaforoMtto(m.proximo_mtto, m.ultimo_mtto, m.frecuencia_dias),
      });
    });
    dataFiltrada.impresoras.forEach((i) => {
      items.push({
        id: i.id,
        tabla: 'impresoras',
        categoria: 'Impresora',
        codigo: i.id_impresora,
        sucursal: i.sucursal,
        departamento: i.departamento,
        responsable: i.responsable_usuario,
        descripcion: `${i.marca || ''} ${i.modelo || ''}`.trim(),
        ultimo_mtto: i.ultimo_mtto,
        frecuencia_dias: i.frecuencia_dias,
        proximo_mtto: i.proximo_mtto,
        raw: i,
        semaforo: calcularSemaforoMtto(i.proximo_mtto, i.ultimo_mtto, i.frecuencia_dias),
      });
    });
    dataFiltrada.redInfra.forEach((r) => {
      items.push({
        id: r.id,
        tabla: 'red_infraestructura',
        categoria: r.categoria || 'Red',
        codigo: r.id_activo,
        sucursal: r.sucursal,
        departamento: r.departamento,
        responsable: r.ubicacion_nodo,
        descripcion: `${r.marca || ''} ${r.modelo || ''}`.trim(),
        ultimo_mtto: r.ultimo_mtto,
        frecuencia_dias: r.frecuencia_dias,
        proximo_mtto: r.proximo_mtto,
        raw: r,
        semaforo: calcularSemaforoMtto(r.proximo_mtto, r.ultimo_mtto, r.frecuencia_dias),
      });
    });
    dataFiltrada.energiaUps.forEach((u) => {
      items.push({
        id: u.id,
        tabla: 'energia_ups',
        categoria: u.categoria || 'UPS',
        codigo: u.id_activo,
        sucursal: u.sucursal,
        departamento: u.departamento,
        responsable: u.responsable_equipo,
        descripcion: `${u.marca || ''} ${u.modelo || ''}`.trim(),
        ultimo_mtto: u.ultimo_mtto,
        frecuencia_dias: u.frecuencia_dias,
        proximo_mtto: u.proximo_mtto,
        raw: u,
        semaforo: calcularSemaforoMtto(u.proximo_mtto, u.ultimo_mtto, u.frecuencia_dias),
      });
    });
    dataFiltrada.camaras.forEach((c) => {
      items.push({
        id: c.id,
        tabla: 'camaras_cctv',
        categoria: c.tipo || 'CCTV',
        codigo: c.id_camara,
        sucursal: c.sucursal,
        departamento: 'SEGURIDAD / CCTV',
        responsable: c.zona_ubicacion,
        descripcion: `${c.marca || ''} ${c.modelo || ''}`.trim(),
        ultimo_mtto: c.ultimo_mtto,
        frecuencia_dias: c.frecuencia_dias,
        proximo_mtto: c.proximo_mtto,
        raw: c,
        semaforo: calcularSemaforoMtto(c.proximo_mtto, c.ultimo_mtto, c.frecuencia_dias),
      });
    });
    return items;
  }, [dataFiltrada]);

  const alertasResumen = useMemo(() => {
    const sinMtto = semaforoConsolidado.filter((x) => x.semaforo.estado === 'SIN_MTTO').length;
    const vencidos = semaforoConsolidado.filter((x) => x.semaforo.estado === 'VENCIDO').length;
    const proximos = semaforoConsolidado.filter((x) => x.semaforo.estado === 'PROXIMO').length;
    const vigentes = semaforoConsolidado.filter((x) => x.semaforo.estado === 'VIGENTE').length;
    const actasPendientes = dataFiltrada.equipos.filter((e) => e.acta_entrega === 'PENDIENTE').length;
    return { sinMtto, vencidos, proximos, vigentes, actasPendientes };
  }, [semaforoConsolidado, dataFiltrada.equipos]);

  const cambiarSubmodulo = (id) => {
    setSubmodulo(id);
    if (onCambiarSeccion && id !== 'it_clasificaciones') onCambiarSeccion(id);
  };

  const abrirActaParaEquipo = (idActivo) => {
    setActaEquipoId(idActivo);
    setDocSubTab('acta');
    cambiarSubmodulo('it_documentos');
  };

  return (
    <div className="it-shell" data-it-theme={theme}>
      {/* TOPBAR COMMAND CENTER */}
      <div className="it-topbar it-no-print">
        <div className="it-title-group">
          <h1>
            <span>Gestión de Activos IT</span>
            <span className="it-badge primary" style={{ fontSize: '0.68rem' }}>
              Total Clean, C.A.
            </span>
          </h1>
          <p>Control patrimonial, custodia, mantenimiento preventivo y trazabilidad • MCBO & Campo Boscán</p>
        </div>

        <div className="it-topbar-actions">
          {/* Pills de alerta en vivo */}
          {(estadosSubmodulos.it_mantenimiento || 'activo') === 'activo' && (
            alertasResumen.vencidos + alertasResumen.sinMtto > 0 ? (
              <button
                type="button"
                className="it-alert-pill danger"
                onClick={() => cambiarSubmodulo('it_mantenimiento')}
                title="Ver equipos sin mantenimiento o vencidos"
              >
                <AlertTriangle size={14} />
                <span>
                  {alertasResumen.vencidos + alertasResumen.sinMtto} Sin Mtto. / Vencido{alertasResumen.vencidos + alertasResumen.sinMtto > 1 ? 's' : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className="it-alert-pill success"
                onClick={() => cambiarSubmodulo('it_mantenimiento')}
                title="Mantenimiento al día"
              >
                <CheckCircle2 size={14} />
                <span>0 Vencidos</span>
              </button>
            )
          )}

          {alertasResumen.actasPendientes > 0 && (
            <button
              type="button"
              className="it-alert-pill warning"
              onClick={() => {
                setFiltroRapidoInv({ acta: 'PENDIENTE', ts: Date.now() });
                cambiarSubmodulo('it_inventario');
              }}
              title="Filtrar equipos con acta pendiente"
            >
              <FileWarning size={14} />
              <span>{alertasResumen.actasPendientes} Actas Pendientes</span>
            </button>
          )}

          {/* Selector rápido de sede */}
          <div className="it-segmented" role="group" aria-label="Filtro de sede">
            {['TODAS', 'MCBO', 'CAMPO BOSCAN'].map((sede) => (
              <button
                key={sede}
                type="button"
                className={`it-segmented-btn ${sedeGlobal === sede ? 'active' : ''}`}
                onClick={() => setSedeGlobal(sede)}
              >
                {sede === 'TODAS' ? 'Todas' : sede === 'MCBO' ? 'MCBO' : 'Boscán'}
              </button>
            ))}
          </div>

          {/* Exportar Excel */}
          <button
            type="button"
            className="it-btn it-btn-sm"
            onClick={() => {
              exportarInventarioITExcel(dataFiltrada);
              toast.success('Inventario IT exportado a Excel');
            }}
            title="Exportar inventario completo a .xlsx"
          >
            <Download size={14} />
            <span>Excel</span>
          </button>

          {/* Recargar */}
          <button
            type="button"
            className="it-btn it-btn-icon"
            onClick={() => cargarDatos(true)}
            disabled={refreshing}
            title="Sincronizar con Supabase"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>

          {/* Toggle Tema Claro / Oscuro */}
          <button
            type="button"
            className="it-btn it-btn-icon"
            onClick={toggleTheme}
            title={theme === 'light' ? 'Cambiar a Modo Oscuro' : 'Cambiar a Modo Claro'}
          >
            {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
          </button>
        </div>
      </div>

      {/* SUB-NAVEGACIÓN DE LOS SUBMÓDULOS */}
      <div className="it-subnav it-no-print">
        {SUBMODULOS.map((sm) => {
          const Icon = sm.icon;
          const active = submodulo === sm.id;
          const est = estadosSubmodulos[sm.id] || 'activo';
          return (
            <button
              key={sm.id}
              type="button"
              className={`it-subnav-tab ${active ? 'active' : ''}`}
              onClick={() => cambiarSubmodulo(sm.id)}
            >
              <Icon size={15} />
              <span>{sm.label}</span>
              {est === 'beta' && (
                <span
                  style={{
                    fontSize: '0.6rem',
                    fontWeight: 900,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: 'rgba(245, 158, 11, 0.2)',
                    color: '#d97706',
                    border: '1px solid rgba(245, 158, 11, 0.45)',
                    letterSpacing: '0.03em',
                  }}
                >
                  BETA
                </span>
              )}
              {est === 'no_disponible' && (
                <span
                  style={{
                    fontSize: '0.6rem',
                    fontWeight: 900,
                    padding: '1px 6px',
                    borderRadius: 999,
                    background: 'rgba(239, 68, 68, 0.18)',
                    color: '#dc2626',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    letterSpacing: '0.03em',
                  }}
                >
                  EN OBRA
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* AVISO SI LAS TABLAS AÚN NO SE HAN MIGRADO EN SUPABASE */}
      {data.needsMigration ? (
        <div className="it-panel" style={{ maxWidth: 720, margin: '30px auto', textAlign: 'center', padding: 32 }}>
          <Database size={40} style={{ color: 'var(--it-primary)', margin: '0 auto 12px' }} />
          <h2 style={{ margin: '0 0 8px', fontSize: '1.1rem', fontWeight: 800 }}>
            Falta ejecutar la migración SQL del Módulo IT en Supabase
          </h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--it-text-muted)', lineHeight: 1.6, marginBottom: 18 }}>
            Ejecuta los scripts en el SQL Editor de Supabase en este orden:
            <br />
            <code className="it-code-chip">supabase/migrations/20261203_modulo_gestion_it.sql</code>
            <br />
            <code className="it-code-chip" style={{ marginTop: 6, display: 'inline-block' }}>
              supabase/migrations/20261203_seed_gestion_it_2026.sql
            </code>
          </p>
          <button type="button" className="it-btn it-btn-primary" onClick={() => cargarDatos(false)}>
            <RefreshCw size={14} /> Reintentar conexión
          </button>
        </div>
      ) : loading ? (
        <div className="it-panel" style={{ textAlign: 'center', padding: 48, color: 'var(--it-text-subtle)' }}>
          Cargando inventario de infraestructura IT...
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={submodulo}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
          >
            {(estadosSubmodulos[submodulo] || 'activo') === 'beta' ||
            (estadosSubmodulos[submodulo] || 'activo') === 'no_disponible' ? (
              (() => {
                const esBeta = estadosSubmodulos[submodulo] === 'beta';
                const nombreSub = SUBMODULOS.find((s) => s.id === submodulo)?.label || 'Esta sección';
                return (
                  <div
                    className="it-panel"
                    style={{
                      maxWidth: 480,
                      margin: '48px auto',
                      padding: '28px 26px',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                      {esBeta ? (
                        <FlaskConical size={16} style={{ color: '#b45309' }} />
                      ) : (
                        <Construction size={16} style={{ color: '#64748b' }} />
                      )}
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          color: esBeta ? '#b45309' : '#64748b',
                        }}
                      >
                        {esBeta ? 'Fase Beta' : 'No disponible'}
                      </span>
                    </div>

                    {esBeta ? (
                      <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--it-text)' }}>
                        Se está trabajando
                      </h3>
                    ) : (
                      <>
                        <h3 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 700, color: 'var(--it-text)' }}>
                          {nombreSub} — no disponible
                        </h3>
                        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--it-text-muted)', lineHeight: 1.55 }}>
                          Esta sección no está disponible por el momento.
                        </p>
                      </>
                    )}
                  </div>
                );
              })()
            ) : (
              <>
            {submodulo === 'it_dashboard' && (
              <ITDashboard
                data={dataFiltrada}
                semaforo={semaforoConsolidado}
                alertas={alertasResumen}
                theme={theme}
                estadoMtto={estadosSubmodulos.it_mantenimiento || 'activo'}
                onIrInventario={(filtro) => {
                  setFiltroRapidoInv(filtro ? { ...filtro, ts: Date.now() } : null);
                  cambiarSubmodulo('it_inventario');
                }}
                onIrMantenimiento={() => cambiarSubmodulo('it_mantenimiento')}
              />
            )}

            {submodulo === 'it_inventario' && (
              <ITInventario
                data={dataFiltrada}
                allData={data}
                allEquipos={data.equipos}
                directorio={directorio}
                ejecutadoPor={ejecutadoPor}
                filtroRapido={filtroRapidoInv}
                activoDeepLink={activoDeepLink}
                onDeepLinkHandled={() => setActivoDeepLink('')}
                onReload={() => cargarDatos(true)}
                onGenerarActa={abrirActaParaEquipo}
              />
            )}

            {submodulo === 'it_mantenimiento' && (
              <ITMantenimientoPanel
                semaforo={semaforoConsolidado}
                alertas={alertasResumen}
                ejecutadoPor={ejecutadoPor}
                onReload={() => cargarDatos(true)}
              />
            )}

            {submodulo === 'it_documentos' && (
              <div>
                <div className="it-segmented it-no-print" style={{ marginBottom: 16 }}>
                  <button
                    type="button"
                    className={`it-segmented-btn ${docSubTab === 'acta' ? 'active' : ''}`}
                    onClick={() => setDocSubTab('acta')}
                  >
                    Acta de Entrega (Imprimible / PDF)
                  </button>
                  <button
                    type="button"
                    className={`it-segmented-btn ${docSubTab === 'etiquetas' ? 'active' : ''}`}
                    onClick={() => setDocSubTab('etiquetas')}
                  >
                    Etiquetas Adhesivas (3 Columnas + QR)
                  </button>
                </div>

                {docSubTab === 'acta' ? (
                  <ITActaEntrega
                    equipos={data.equipos}
                    monitores={data.monitores}
                    impresoras={data.impresoras}
                    energiaUps={data.energiaUps}
                    equipoInicialCodigo={actaEquipoId}
                    onReload={() => cargarDatos(true)}
                  />
                ) : (
                  <ITEtiquetasPrint
                    equipos={dataFiltrada.equipos}
                    monitores={dataFiltrada.monitores}
                    impresoras={dataFiltrada.impresoras}
                    redInfra={dataFiltrada.redInfra}
                    energiaUps={dataFiltrada.energiaUps}
                    camaras={dataFiltrada.camaras}
                    accesorios={dataFiltrada.accesorios}
                    bitacora={data.bitacora}
                  />
                )}
              </div>
            )}

            {submodulo === 'it_formatos' && (
              <div>
                <div className="it-segmented it-no-print" style={{ marginBottom: 16 }}>
                  <button
                    type="button"
                    className={`it-segmented-btn ${formatosSubTab === 'formatos' ? 'active' : ''}`}
                    onClick={() => setFormatosSubTab('formatos')}
                  >
                    Formatos Oficiales (FOR-TI-001 / FOR-TI-003)
                  </button>
                  <button
                    type="button"
                    className={`it-segmented-btn ${formatosSubTab === 'bitacora_diaria' ? 'active' : ''}`}
                    onClick={() => setFormatosSubTab('bitacora_diaria')}
                  >
                    Bitácora Diaria IT (Corrector Ortográfico)
                  </button>
                </div>

                {formatosSubTab === 'formatos' ? (
                  <ITFormatos data={data} directorio={directorio} />
                ) : (
                  <ITBitacoraDiaria
                    data={data}
                    directorio={directorio}
                    ejecutadoPor={ejecutadoPor}
                  />
                )}
              </div>
            )}

            {submodulo === 'it_clasificaciones' && (
              <ITClasificacionesGlosario
                data={dataFiltrada}
                onIrInventario={(filtro) => {
                  setFiltroRapidoInv(filtro ? { ...filtro, ts: Date.now() } : null);
                  cambiarSubmodulo('it_inventario');
                }}
                onReload={() => cargarDatos(true)}
              />
            )}

            {submodulo === 'it_bitacora' && (
              <div>
                <div className="it-segmented" style={{ marginBottom: 16 }}>
                  <button
                    type="button"
                    className={`it-segmented-btn ${bitSubTab === 'bitacora' ? 'active' : ''}`}
                    onClick={() => setBitSubTab('bitacora')}
                  >
                    Bitácora de Movimientos ({dataFiltrada.bitacora.length})
                  </button>
                  <button
                    type="button"
                    className={`it-segmented-btn ${bitSubTab === 'importar' ? 'active' : ''}`}
                    onClick={() => setBitSubTab('importar')}
                  >
                    Importador Masivo Excel (.xlsx)
                  </button>
                </div>

                {bitSubTab === 'bitacora' ? (
                  <ITBitacora bitacora={dataFiltrada.bitacora} />
                ) : (
                  <ITImportadorExcel onImported={() => cargarDatos(true)} />
                )}
              </div>
            )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
