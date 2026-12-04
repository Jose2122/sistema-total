import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { X, AlertOctagon } from 'lucide-react';
import { DISPOSICIONES_BAJA } from '../../constants/itConstants';
import { darDeBajaActivo } from '../../services/itService';

export default function ITBajaModal({ tabla, activo, ejecutadoPor, onClose, onSaved }) {
  const codigo = activo.id_activo || activo.id_monitor || activo.id_impresora || activo.id_camara;
  const [disposicion, setDisposicion] = useState('EN TALLER');
  const [motivoFalla, setMotivoFalla] = useState('');
  const [specsRescatables, setSpecsRescatables] = useState(
    tabla === 'equipos_computo'
      ? `${activo.procesador || ''} | ${activo.ram_gb || 0}GB ${activo.tipo_ram || ''} | ${activo.disco_gb || 0}GB ${activo.tipo_disco || ''}`
      : activo.descripcion_completa || activo.capacidad_puertos || ''
  );
  const [retirarDeActivos, setRetirarDeActivos] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const baja = await darDeBajaActivo(
        tabla,
        activo,
        {
          disposicion_final: disposicion,
          motivo_falla: motivoFalla,
          especificaciones_rescatables: specsRescatables,
          retirarDeActivos,
          desvincularPerifericos: true,
        },
        ejecutadoPor
      );
      toast.success(`Registrado en Equipos Inactivos (${baja.id_baja}) y bitácora`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(`Error procesando baja: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="it-overlay" onClick={onClose}>
      <div className="it-modal" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
        <div className="it-modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--it-danger)' }}>
              <AlertOctagon size={17} />
              Enviar a Taller / Baja — <span className="it-code-chip">{codigo}</span>
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
              Crea el expediente en Equipos Inactivos y registra el evento en bitácora.
            </div>
          </div>
          <button type="button" className="it-btn it-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="it-modal-body">
            <div className="it-form-grid">
              <div className="it-field full">
                <label>Disposición Final</label>
                <select className="it-select" value={disposicion} onChange={(e) => setDisposicion(e.target.value)}>
                  {DISPOSICIONES_BAJA.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="it-field full">
                <label>Motivo de Falla / Diagnóstico *</label>
                <textarea
                  rows={2}
                  className="it-textarea"
                  value={motivoFalla}
                  onChange={(e) => setMotivoFalla(e.target.value)}
                  placeholder="Ej. Falla de fuente de poder / Tarjeta madre dañada..."
                  required
                />
              </div>
              <div className="it-field full">
                <label>Especificaciones / Componentes Rescatables</label>
                <textarea
                  rows={2}
                  className="it-textarea"
                  value={specsRescatables}
                  onChange={(e) => setSpecsRescatables(e.target.value)}
                />
              </div>
              <label className="it-field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.78rem' }}>
                <input
                  type="checkbox"
                  checked={retirarDeActivos}
                  onChange={(e) => setRetirarDeActivos(e.target.checked)}
                />
                <span>Retirar definitivamente de la tabla de activos vigentes (marcar solo para baja definitiva)</span>
              </label>
            </div>
          </div>

          <div className="it-modal-footer">
            <button type="button" className="it-btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="it-btn it-btn-danger" disabled={saving}>
              {saving ? 'Procesando...' : 'Confirmar Baja / Taller'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
