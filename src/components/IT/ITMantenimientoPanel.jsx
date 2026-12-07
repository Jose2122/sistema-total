import React, { useState, useMemo } from 'react';
import toast from 'react-hot-toast';
import { Wrench, Search, CheckCircle2, Clock, AlertTriangle, BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { MATRIZ_MANTENIMIENTO, formatearFecha } from '../../constants/itConstants';
import { registrarMantenimiento } from '../../services/itService';

export default function ITMantenimientoPanel({ semaforo, alertas, ejecutadoPor, onReload }) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [filtroCat, setFiltroCat] = useState('TODAS');
  const [verMatriz, setVerMatriz] = useState(false);
  const [procesandoId, setProcesandoId] = useState(null);

  const listaOrdenada = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return [...(semaforo || [])]
      .filter((item) => {
        if (filtroEstado !== 'TODOS' && item.semaforo.estado !== filtroEstado) return false;
        if (filtroCat !== 'TODAS' && item.tabla !== filtroCat) return false;
        if (q) {
          const blob = `${item.codigo} ${item.responsable} ${item.departamento} ${item.descripcion} ${item.sucursal}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.semaforo.diasRestantes ?? 9999) - (b.semaforo.diasRestantes ?? 9999));
  }, [semaforo, busqueda, filtroEstado, filtroCat]);

  const handleMttoRapido = async (item) => {
    setProcesandoId(`${item.tabla}-${item.id}`);
    try {
      await registrarMantenimiento(item.tabla, item.raw, '', ejecutadoPor);
      toast.success(`Mantenimiento registrado para ${item.codigo}`);
      onReload();
    } catch (err) {
      toast.error(`Error al registrar mantenimiento: ${err.message}`);
    } finally {
      setProcesandoId(null);
    }
  };

  return (
    <div>
      {/* Resumen Semáforo */}
      <div className="it-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
        <div className="it-kpi-card" onClick={() => setFiltroEstado('SIN_MTTO')} style={{ cursor: 'pointer' }}>
          <div className="it-kpi-top">
            <span className="it-kpi-label">Sin Mantenimiento</span>
            <div className="it-kpi-icon" style={{ background: 'rgba(234, 88, 12, 0.14)', color: '#EA580C' }}>
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="it-kpi-value" style={{ color: '#EA580C' }}>{alertas.sinMtto || 0}</div>
          <div className="it-kpi-sub">Nunca han recibido mtto. preventivo</div>
        </div>

        <div className="it-kpi-card" onClick={() => setFiltroEstado('VENCIDO')} style={{ cursor: 'pointer' }}>
          <div className="it-kpi-top">
            <span className="it-kpi-label">Mantenimientos Vencidos</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-danger-soft)', color: 'var(--it-danger)' }}>
              <AlertTriangle size={17} />
            </div>
          </div>
          <div className="it-kpi-value" style={{ color: 'var(--it-danger)' }}>{alertas.vencidos}</div>
          <div className="it-kpi-sub">Requieren intervención inmediata</div>
        </div>

        <div className="it-kpi-card" onClick={() => setFiltroEstado('PROXIMO')} style={{ cursor: 'pointer' }}>
          <div className="it-kpi-top">
            <span className="it-kpi-label">Próximos (≤ 30 días)</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-warning-soft)', color: 'var(--it-warning)' }}>
              <Clock size={17} />
            </div>
          </div>
          <div className="it-kpi-value" style={{ color: 'var(--it-warning)' }}>{alertas.proximos}</div>
          <div className="it-kpi-sub">Programar visita preventiva</div>
        </div>

        <div className="it-kpi-card" onClick={() => setFiltroEstado('VIGENTE')} style={{ cursor: 'pointer' }}>
          <div className="it-kpi-top">
            <span className="it-kpi-label">Vigentes (&gt; 30 días)</span>
            <div className="it-kpi-icon" style={{ background: 'var(--it-success-soft)', color: 'var(--it-success)' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="it-kpi-value" style={{ color: 'var(--it-success)' }}>{alertas.vigentes}</div>
          <div className="it-kpi-sub">Dentro del ciclo estándar</div>
        </div>
      </div>

      {/* Matriz Corporativa Plegable */}
      <div className="it-panel" style={{ marginBottom: 16, padding: '12px 18px' }}>
        <button
          type="button"
          onClick={() => setVerMatriz((v) => !v)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'none',
            border: 'none',
            color: 'var(--it-text)',
            cursor: 'pointer',
            padding: 0,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '0.84rem' }}>
            <BookOpen size={15} style={{ color: 'var(--it-teal)' }} />
            Matriz Corporativa de Mantenimiento Preventivo IT (Estándares Total Clean, C.A.)
          </span>
          {verMatriz ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {verMatriz && (
          <div className="it-table-wrap" style={{ marginTop: 12 }}>
            <table className="it-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Sede Aplicable</th>
                  <th>Periodicidad</th>
                  <th>Actividades Obligatorias</th>
                </tr>
              </thead>
              <tbody>
                {MATRIZ_MANTENIMIENTO.map((m, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 700 }}>{m.categoria}</td>
                    <td><span className="it-badge neutral">{m.sede}</span></td>
                    <td><span className="it-badge primary">{m.frecuenciaTexto}</span></td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--it-text-muted)' }}>{m.actividades}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="it-toolbar">
        <div className="it-search-box">
          <Search size={15} />
          <input
            type="text"
            className="it-input"
            placeholder="Buscar por código, responsable, departamento..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <select className="it-select" value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
          <option value="TODOS">Todos los estados</option>
          <option value="SIN_MTTO">Sin mantenimiento registrado</option>
          <option value="VENCIDO">Vencidos</option>
          <option value="PROXIMO">Próximos ≤ 30 días</option>
          <option value="VIGENTE">Vigentes</option>
        </select>

        <select className="it-select" value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)}>
          <option value="TODAS">Todas las categorías</option>
          <option value="equipos_computo">Equipos de Cómputo</option>
          <option value="monitores">Monitores</option>
          <option value="impresoras">Impresoras</option>
          <option value="red_infraestructura">Infraestructura de Red</option>
          <option value="energia_ups">Energía y UPS</option>
          <option value="camaras_cctv">Cámaras y CCTV</option>
        </select>
      </div>

      {/* Tabla de Agenda */}
      <div className="it-table-wrap">
        <table className="it-table">
          <thead>
            <tr>
              <th>Código</th>
              <th>Categoría</th>
              <th>Sede</th>
              <th>Responsable / Dpto.</th>
              <th>Último Mtto.</th>
              <th>Frec.</th>
              <th>Próximo Mtto.</th>
              <th>Semáforo</th>
              <th style={{ textAlign: 'right' }}>Acción 1 Clic</th>
            </tr>
          </thead>
          <tbody>
            {listaOrdenada.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--it-text-subtle)' }}>
                  No hay activos que coincidan con el filtro seleccionado.
                </td>
              </tr>
            ) : (
              listaOrdenada.map((item) => {
                const key = `${item.tabla}-${item.id}`;
                return (
                  <tr key={key}>
                    <td><span className="it-code-chip">{item.codigo}</span></td>
                    <td style={{ fontWeight: 600 }}>{item.categoria}</td>
                    <td><span className={`it-badge ${item.sucursal === 'MCBO' ? 'primary' : 'teal'}`}>{item.sucursal}</span></td>
                    <td>
                      <div style={{ fontWeight: 700 }}>{item.responsable || 'SIN ASIGNAR'}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)' }}>{item.departamento}</div>
                    </td>
                    <td>{item.ultimo_mtto ? formatearFecha(item.ultimo_mtto) : <span style={{ color: 'var(--it-text-subtle)', fontStyle: 'italic' }}>Sin registro</span>}</td>
                    <td>{item.frecuencia_dias}d</td>
                    <td style={{ fontWeight: 700 }}>
                      {item.proximo_mtto ? formatearFecha(item.proximo_mtto) : <span style={{ color: '#EA580C' }}>Pendiente</span>}
                    </td>
                    <td><span className={`it-badge ${item.semaforo.tone}`}>{item.semaforo.label}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="it-btn it-btn-teal it-btn-sm"
                        disabled={procesandoId === key}
                        onClick={() => handleMttoRapido(item)}
                      >
                        <Wrench size={13} />
                        <span>{procesandoId === key ? 'Guardando...' : 'Registrar Mtto'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
