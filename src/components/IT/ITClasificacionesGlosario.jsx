import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import { BookMarked, Search, Plus, ArrowRight, Trash2, X, Save, Layers, Package, Tag, FileSpreadsheet } from 'lucide-react';
import { GRUPOS_CLASIFICACION_IT } from '../../constants/itConstants';
import {
  fetchClasificacionesIT,
  createClasificacionIT,
  deleteClasificacionIT,
  exportarClasificacionesITExcel,
} from '../../services/itService';

export default function ITClasificacionesGlosario({ data, onIrInventario, onReload }) {
  const [clasificaciones, setClasificaciones] = useState([]);
  const [source, setSource] = useState('supabase');
  const [loading, setLoading] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtroGrupo, setFiltroGrupo] = useState('TODOS');
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    grupo: 'Movilidad y Periféricos',
    nombre: '',
    sigla: '',
    tipo_control: 'INDIVIDUAL',
    tabla_destino: 'accesorios_movilidad',
    glosario: '',
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchClasificacionesIT();
      setClasificaciones(res.items || []);
      setSource(res.source);
    } catch (err) {
      toast.error(`Error cargando clasificaciones: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // Conteo real en vivo por sigla desde el inventario actual
  const conteoPorSigla = useMemo(() => {
    const map = {};
    const inc = (k, n = 1) => {
      map[k] = (map[k] || 0) + n;
    };

    (data.equipos || []).forEach((e) => {
      if (e.tipo === 'LAPTOP') inc('LAP');
      else inc('PC');
    });
    map.MTR = (data.monitores || []).length;
    map.IMP = (data.impresoras || []).length;
    map.INA = (data.inactivos || []).length;

    (data.redInfra || []).forEach((r) => {
      const cat = String(r.categoria || '').toUpperCase();
      if (cat === 'SWITCH') inc('SW');
      else if (cat === 'ACCESS POINT') inc('AP');
      else if (cat === 'STARLINK') inc('STK');
      else if (cat === 'SERVIDOR FISICO') inc('SRV');
      else inc('RED');
    });

    (data.energiaUps || []).forEach((u) => {
      const cat = String(u.categoria || '').toUpperCase();
      if (cat === 'REGLETA / PROTECTOR' || cat === 'REGULADOR') inc('PRT');
      else inc('UPS');
    });

    (data.camaras || []).forEach((c) => {
      const tipo = String(c.tipo || '').toUpperCase();
      if (tipo === 'BIOMETRICO / HUELLERO') inc('HLL');
      else inc('CMR');
    });

    (data.accesorios || []).forEach((a) => {
      if (a.categoria) inc(String(a.categoria).toUpperCase());
    });

    (data.stockConsumibles || []).forEach((s) => {
      const total = Number(s.stock_mcbo || 0) + Number(s.stock_campo_boscan || 0);
      if (s.sigla) map[String(s.sigla).toUpperCase()] = total;
    });

    return map;
  }, [data]);

  const gruposUnicos = useMemo(() => {
    const set = new Set(GRUPOS_CLASIFICACION_IT);
    clasificaciones.forEach((c) => {
      if (c.grupo) set.add(c.grupo);
    });
    return Array.from(set);
  }, [clasificaciones]);

  const filtradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return clasificaciones.filter((c) => {
      if (filtroGrupo !== 'TODOS' && c.grupo !== filtroGrupo) return false;
      if (q) {
        const blob = `${c.grupo} ${c.nombre} ${c.sigla} ${c.formato_codigo} ${c.glosario}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [clasificaciones, busqueda, filtroGrupo]);

  const resumen = useMemo(() => {
    const total = clasificaciones.length;
    const individuales = clasificaciones.filter((c) => c.tipo_control === 'INDIVIDUAL').length;
    const stock = clasificaciones.filter((c) => c.tipo_control === 'STOCK').length;
    const personalizadas = clasificaciones.filter((c) => !c.es_base).length;
    return { total, individuales, stock, personalizadas };
  }, [clasificaciones]);

  const handleCrear = async (e) => {
    e.preventDefault();
    const siglaClean = form.sigla.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!siglaClean || !form.nombre.trim() || !form.glosario.trim()) {
      toast.error('Completa nombre, sigla y glosario de la clasificación.');
      return;
    }
    setSaving(true);
    try {
      await createClasificacionIT({
        ...form,
        sigla: siglaClean,
      });
      toast.success(`Clasificación "${siglaClean} — ${form.nombre.trim()}" registrada`);
      setShowModal(false);
      setForm({
        grupo: 'Movilidad y Periféricos',
        nombre: '',
        sigla: '',
        tipo_control: 'INDIVIDUAL',
        tabla_destino: 'accesorios_movilidad',
        glosario: '',
      });
      await cargar();
      if (onReload) onReload();
    } catch (err) {
      toast.error(`Error al registrar clasificación: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleEliminar = async (item) => {
    try {
      await deleteClasificacionIT(item);
      toast.success(`Clasificación "${item.sigla}" eliminada`);
      cargar();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const siglaPreview = form.sigla.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'XXX';

  return (
    <div>
      {/* KPIs del Catálogo */}
      <div className="it-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="it-kpi-card">
          <div className="it-kpi-top">
            <span className="it-kpi-label">Clasificaciones Vigentes</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-primary-soft)', color: 'var(--it-primary)' }}>
              <BookMarked size={17} />
            </div>
          </div>
          <div className="it-kpi-value">{resumen.total}</div>
          <div className="it-kpi-sub">{resumen.personalizadas} personalizadas agregadas</div>
        </div>

        <div className="it-kpi-card">
          <div className="it-kpi-top">
            <span className="it-kpi-label">Activos con Correlativo</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-teal-soft)', color: 'var(--it-teal)' }}>
              <Tag size={17} />
            </div>
          </div>
          <div className="it-kpi-value">{resumen.individuales}</div>
          <div className="it-kpi-sub">Control 1 a 1 (TC-TIPO-###)</div>
        </div>

        <div className="it-kpi-card">
          <div className="it-kpi-top">
            <span className="it-kpi-label">Control por Lote / Stock</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-warning-soft)', color: 'var(--it-warning)' }}>
              <Package size={17} />
            </div>
          </div>
          <div className="it-kpi-value">{resumen.stock}</div>
          <div className="it-kpi-sub">Cables y adaptadores por cantidad</div>
        </div>

        <div className="it-kpi-card">
          <div className="it-kpi-top">
            <span className="it-kpi-label">Grupos Taxonómicos</span>
            <div className="it-kpi-icon" style={{ background: 'rgba(99, 102, 241, 0.14)', color: '#6366f1' }}>
              <Layers size={17} />
            </div>
          </div>
          <div className="it-kpi-value">{gruposUnicos.length}</div>
          <div className="it-kpi-sub">Estándar corporativo Total Clean</div>
        </div>
      </div>

      {source === 'local' && (
        <div
          className="it-panel"
          style={{
            marginBottom: 14,
            padding: '10px 16px',
            fontSize: '0.76rem',
            color: 'var(--it-text-muted)',
            borderColor: 'var(--it-warning)',
          }}
        >
          <strong>Nota:</strong> Mostrando el glosario oficial local. Ejecuta{' '}
          <code className="it-code-chip">supabase/migrations/20261207_clasificaciones_glosario_it.sql</code>{' '}
          en Supabase para compartir nuevas clasificaciones entre todos los usuarios.
        </div>
      )}

      {/* Barra de Filtros y Botón Agregar Clasificación */}
      <div className="it-toolbar">
        <div className="it-search-box">
          <Search size={15} />
          <input
            className="it-input"
            placeholder="Buscar clasificación, sigla, código o descripción del glosario..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <select className="it-select" value={filtroGrupo} onChange={(e) => setFiltroGrupo(e.target.value)}>
          <option value="TODOS">Todos los grupos ({clasificaciones.length})</option>
          {gruposUnicos.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>

        <button
          type="button"
          className="it-btn it-btn-teal"
          onClick={() => {
            exportarClasificacionesITExcel(filtradas, conteoPorSigla);
            toast.success('Clasificaciones y glosario exportados a Excel (.xlsx)');
          }}
          title="Exportar glosario de clasificaciones a Excel (.xlsx)"
        >
          <FileSpreadsheet size={15} />
          <span>Exportar Excel</span>
        </button>

        <button type="button" className="it-btn it-btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={15} />
          <span>Nueva Clasificación</span>
        </button>
      </div>

      {/* Tabla Oficial de Clasificaciones Vigentes y Glosario */}
      <div className="it-table-wrap">
        <table className="it-table">
          <thead>
            <tr>
              <th>Grupo</th>
              <th>Clasificación</th>
              <th>Sigla</th>
              <th>Formato / Código</th>
              <th>Ejemplo / Control</th>
              <th>Glosario (Qué contempla)</th>
              <th style={{ textAlign: 'center' }}>Actual</th>
              <th style={{ textAlign: 'right' }}>Acción</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--it-text-subtle)' }}>
                  Cargando clasificaciones vigentes...
                </td>
              </tr>
            ) : filtradas.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--it-text-subtle)' }}>
                  No hay clasificaciones que coincidan con la búsqueda.
                </td>
              </tr>
            ) : (
              filtradas.map((c) => {
                const cantidad = conteoPorSigla[String(c.sigla || '').toUpperCase()] ?? 0;
                return (
                  <tr key={c.id || c.sigla}>
                    <td>
                      <span className="it-badge neutral" style={{ fontSize: '0.65rem' }}>
                        {c.grupo}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{c.nombre}</td>
                    <td>
                      <span className="it-code-chip" style={{ color: 'var(--it-primary)', fontWeight: 800 }}>
                        {c.sigla}
                      </span>
                    </td>
                    <td style={{ fontFamily: 'var(--it-mono)', fontSize: '0.75rem', fontWeight: 700 }}>
                      {c.formato_codigo}
                    </td>
                    <td>
                      <span className={`it-badge ${c.tipo_control === 'STOCK' ? 'warning' : 'teal'}`}>
                        {c.ejemplo_o_control}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--it-text-muted)', maxWidth: 340, lineHeight: 1.4 }}>
                      {c.glosario}
                    </td>
                    <td style={{ textAlign: 'center', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                      {cantidad}
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'inline-flex', gap: 5 }}>
                        <button
                          type="button"
                          className="it-btn it-btn-sm"
                          onClick={() => onIrInventario({ tab: c.tabla_destino || 'equipos_computo' })}
                          title="Ir a esta pestaña en Inventario"
                        >
                          Ver <ArrowRight size={12} />
                        </button>
                        {!c.es_base && (
                          <button
                            type="button"
                            className="it-btn it-btn-icon"
                            title="Eliminar clasificación personalizada"
                            onClick={() => handleEliminar(c)}
                          >
                            <Trash2 size={13} />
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

      {/* Modal para Agregar Nueva Clasificación */}
      {showModal && (
        <div className="it-overlay" onClick={() => setShowModal(false)}>
          <div className="it-modal" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
            <div className="it-modal-header">
              <div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                  Registrar Nueva Clasificación IT
                </h3>
                <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
                  Define la sigla, el formato de código y qué contempla esta categoría en el glosario.
                </div>
              </div>
              <button type="button" className="it-btn it-btn-icon" onClick={() => setShowModal(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCrear}>
              <div className="it-modal-body">
                <div className="it-form-grid">
                  <div className="it-field">
                    <label>Grupo *</label>
                    <select
                      className="it-select"
                      value={form.grupo}
                      onChange={(e) => setForm((p) => ({ ...p, grupo: e.target.value }))}
                    >
                      {gruposUnicos.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>

                  <div className="it-field">
                    <label>Tipo de Control *</label>
                    <select
                      className="it-select"
                      value={form.tipo_control}
                      onChange={(e) => {
                        const tc = e.target.value;
                        setForm((p) => ({
                          ...p,
                          tipo_control: tc,
                          tabla_destino: tc === 'STOCK' ? 'stock_consumibles_it' : 'accesorios_movilidad',
                        }));
                      }}
                    >
                      <option value="INDIVIDUAL">Activo Individual (Correlativo TC-SIGLA-###)</option>
                      <option value="STOCK">Control por Lote / Stock (TC-SIGLA)</option>
                    </select>
                  </div>

                  <div className="it-field">
                    <label>Nombre de la Clasificación *</label>
                    <input
                      className="it-input"
                      value={form.nombre}
                      onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))}
                      placeholder="Ej. Tablet Industrial / Escáner de Mesa"
                      required
                    />
                  </div>

                  <div className="it-field">
                    <label>Sigla Oficial *</label>
                    <input
                      className="it-input"
                      value={form.sigla}
                      onChange={(e) => setForm((p) => ({ ...p, sigla: e.target.value.toUpperCase() }))}
                      placeholder="Ej. TAB / ESC / CBL-USB"
                      required
                    />
                  </div>

                  <div className="it-field full">
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 10,
                        background: 'var(--it-surface-2)',
                        border: '1px solid var(--it-border)',
                        fontSize: '0.76rem',
                        display: 'flex',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <span>
                        <strong>Formato:</strong>{' '}
                        <code className="it-code-chip">
                          {form.tipo_control === 'STOCK' ? `TC-${siglaPreview}` : `TC-${siglaPreview}-###`}
                        </code>
                      </span>
                      <span>
                        <strong>Ejemplo:</strong>{' '}
                        <code className="it-code-chip">
                          {form.tipo_control === 'STOCK' ? 'Control por Lote / Stock' : `TC-${siglaPreview}-001`}
                        </code>
                      </span>
                    </div>
                  </div>

                  <div className="it-field full">
                    <label>Glosario — ¿Qué contempla esta clasificación? *</label>
                    <textarea
                      rows={3}
                      className="it-textarea"
                      value={form.glosario}
                      onChange={(e) => setForm((p) => ({ ...p, glosario: e.target.value }))}
                      placeholder="Describe qué equipos o consumibles pertenecen a esta clasificación, ejemplos de marcas/uso y criterios de asignación..."
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="it-modal-footer">
                <button type="button" className="it-btn" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="it-btn it-btn-primary" disabled={saving}>
                  <Save size={14} />
                  <span>{saving ? 'Guardando...' : 'Guardar Clasificación'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
