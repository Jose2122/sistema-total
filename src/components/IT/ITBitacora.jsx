import React, { useState, useMemo } from 'react';
import { Search, History } from 'lucide-react';
import { TIPOS_MOVIMIENTO, formatearFecha } from '../../constants/itConstants';

export default function ITBitacora({ bitacora }) {
  const [busqueda, setBusqueda] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('TODOS');

  const filtrada = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return (bitacora || []).filter((m) => {
      if (filtroTipo !== 'TODOS' && m.tipo_movimiento !== filtroTipo) return false;
      if (q) {
        const blob = `${m.id_movimiento} ${m.id_activo} ${m.sucursal} ${m.tipo_movimiento} ${m.usuario_anterior} ${m.usuario_nuevo} ${m.departamento} ${m.motivo_detalle}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [bitacora, busqueda, filtroTipo]);

  const toneForMov = (tipo) => {
    if (!tipo) return 'neutral';
    if (tipo.includes('MANTENIMIENTO')) return 'teal';
    if (tipo.includes('BAJA') || tipo.includes('TALLER')) return 'danger';
    if (tipo.includes('DEVOLUCI') || tipo.includes('PENDIENTE')) return 'warning';
    if (tipo.includes('ENTREGA') || tipo.includes('TRASLADO')) return 'primary';
    return 'success';
  };

  return (
    <div>
      <div className="it-toolbar">
        <div className="it-search-box">
          <Search size={15} />
          <input
            className="it-input"
            placeholder="Buscar en bitácora por ID activo, usuario, motivo o movimiento..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>
        <select className="it-select" value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
          <option value="TODOS">Todos los movimientos</option>
          {TIPOS_MOVIMIENTO.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      <div className="it-table-wrap">
        <table className="it-table">
          <thead>
            <tr>
              <th>ID Mov.</th>
              <th>Fecha</th>
              <th>Activo</th>
              <th>Sede</th>
              <th>Tipo Movimiento</th>
              <th>Custodia (Anterior → Nuevo)</th>
              <th>Departamento</th>
              <th>Motivo / Detalle</th>
              <th>Ejecutado Por</th>
            </tr>
          </thead>
          <tbody>
            {filtrada.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: 36, color: 'var(--it-text-subtle)' }}>
                  <History size={24} style={{ margin: '0 auto 6px', opacity: 0.5 }} />
                  <div>No se encontraron movimientos en la bitácora.</div>
                </td>
              </tr>
            ) : (
              filtrada.map((m) => (
                <tr key={m.id}>
                  <td><span className="it-code-chip">{m.id_movimiento}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatearFecha(m.fecha)}</td>
                  <td><span className="it-code-chip" style={{ color: 'var(--it-primary)', fontWeight: 700 }}>{m.id_activo}</span></td>
                  <td><span className={`it-badge ${m.sucursal === 'MCBO' ? 'primary' : 'teal'}`}>{m.sucursal}</span></td>
                  <td><span className={`it-badge ${toneForMov(m.tipo_movimiento)}`}>{m.tipo_movimiento}</span></td>
                  <td style={{ fontSize: '0.75rem' }}>
                    <span style={{ color: 'var(--it-text-subtle)' }}>{m.usuario_anterior}</span>
                    {' → '}
                    <strong>{m.usuario_nuevo}</strong>
                  </td>
                  <td style={{ fontSize: '0.74rem' }}>{m.departamento}</td>
                  <td style={{ fontSize: '0.74rem', color: 'var(--it-text-muted)', maxWidth: 260 }}>{m.motivo_detalle || '—'}</td>
                  <td style={{ fontSize: '0.73rem', fontWeight: 600 }}>{m.ejecutado_por}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
