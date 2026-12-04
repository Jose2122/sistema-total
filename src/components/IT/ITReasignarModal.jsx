import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { X, ArrowLeftRight, UserMinus } from 'lucide-react';
import { SUCURSALES_IT, DEPARTAMENTOS_IT, ESTATUS_EQUIPO, ACTA_ESTADOS } from '../../constants/itConstants';
import { reasignarEquipo } from '../../services/itService';

export default function ITReasignarModal({ equipo, ejecutadoPor, onClose, onSaved }) {
  const [responsable, setResponsable] = useState(equipo.responsable || '');
  const [departamento, setDepartamento] = useState(equipo.departamento || 'SIN ASIGNAR');
  const [sucursal, setSucursal] = useState(equipo.sucursal || 'MCBO');
  const [estatus, setEstatus] = useState(equipo.estatus || 'USADO');
  const [actaEntrega, setActaEntrega] = useState('PENDIENTE');
  const [nroActa, setNroActa] = useState(equipo.nro_acta || 'SIN ACTA');
  const [tipoMovimiento, setTipoMovimiento] = useState('ENTREGA / ASIGNACIÓN');
  const [motivoDetalle, setMotivoDetalle] = useState('');
  const [sincronizarPerifericos, setSincronizarPerifericos] = useState(true);
  const [saving, setSaving] = useState(false);

  const aplicarDevolucionEgreso = () => {
    setResponsable('SIN ASIGNAR');
    setEstatus('DISPONIBLE');
    setActaEntrega('DEVUELTA');
    setTipoMovimiento('DEVOLUCIÓN / EGRESO');
    setMotivoDetalle(`Devolución por egreso de ${equipo.responsable || 'colaborador'} — Equipo disponible para reasignación`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tipoFinal =
        sucursal !== equipo.sucursal && tipoMovimiento === 'ENTREGA / ASIGNACIÓN'
          ? 'TRASLADO DE SEDE'
          : tipoMovimiento;

      await reasignarEquipo(
        equipo,
        {
          responsable: responsable.trim() || 'SIN ASIGNAR',
          departamento: departamento.trim() || 'SIN ASIGNAR',
          sucursal,
          estatus,
          acta_entrega: actaEntrega,
          nro_acta: nroActa,
          tipo_movimiento: tipoFinal,
          motivo_detalle: motivoDetalle.trim() || `Reasignación de ${equipo.responsable} a ${responsable || 'SIN ASIGNAR'}`,
          sincronizarPerifericos,
        },
        ejecutadoPor
      );
      toast.success(`Custodia de ${equipo.id_activo} actualizada y registrada en bitácora`);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(`Error al reasignar: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="it-overlay" onClick={onClose}>
      <div className="it-modal" style={{ maxWidth: 580 }} onClick={(e) => e.stopPropagation()}>
        <div className="it-modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ArrowLeftRight size={17} style={{ color: 'var(--it-primary)' }} />
              Reasignar / Devolver — <span className="it-code-chip">{equipo.id_activo}</span>
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
              Custodio actual: <strong>{equipo.responsable || 'SIN ASIGNAR'}</strong> ({equipo.sucursal})
            </div>
          </div>
          <button type="button" className="it-btn it-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="it-modal-body">
            <div style={{ marginBottom: 14 }}>
              <button type="button" className="it-btn it-btn-sm" onClick={aplicarDevolucionEgreso}>
                <UserMinus size={14} />
                <span>Acción rápida: Marcar Devolución por Egreso (DISPONIBLE)</span>
              </button>
            </div>

            <div className="it-form-grid">
              <div className="it-field">
                <label>Tipo de Movimiento</label>
                <select className="it-select" value={tipoMovimiento} onChange={(e) => setTipoMovimiento(e.target.value)}>
                  <option value="ENTREGA / ASIGNACIÓN">ENTREGA / ASIGNACIÓN</option>
                  <option value="DEVOLUCIÓN / EGRESO">DEVOLUCIÓN / EGRESO</option>
                  <option value="TRASLADO DE SEDE">TRASLADO DE SEDE</option>
                </select>
              </div>
              <div className="it-field">
                <label>Nuevo Responsable</label>
                <input className="it-input" value={responsable} onChange={(e) => setResponsable(e.target.value)} placeholder="Nombre del nuevo custodio o SIN ASIGNAR" />
              </div>

              <div className="it-field">
                <label>Departamento</label>
                <input list="it-reasign-dptos" className="it-input" value={departamento} onChange={(e) => setDepartamento(e.target.value)} />
                <datalist id="it-reasign-dptos">
                  {DEPARTAMENTOS_IT.map((d) => <option key={d} value={d} />)}
                </datalist>
              </div>
              <div className="it-field">
                <label>Sucursal / Sede</label>
                <select className="it-select" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                  {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>

              <div className="it-field">
                <label>Nuevo Estatus</label>
                <select className="it-select" value={estatus} onChange={(e) => setEstatus(e.target.value)}>
                  {ESTATUS_EQUIPO.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="it-field">
                <label>Estado de Acta</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <select className="it-select" style={{ flex: 1 }} value={actaEntrega} onChange={(e) => setActaEntrega(e.target.value)}>
                    {ACTA_ESTADOS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <input className="it-input" style={{ width: 95 }} value={nroActa} onChange={(e) => setNroActa(e.target.value)} placeholder="Nro." />
                </div>
              </div>

              <div className="it-field full">
                <label>Motivo / Detalle para Bitácora *</label>
                <textarea
                  rows={2}
                  className="it-textarea"
                  value={motivoDetalle}
                  onChange={(e) => setMotivoDetalle(e.target.value)}
                  placeholder="Ej. Entrega por ingreso de analista / Traslado a Campo Boscán..."
                  required
                />
              </div>

              <label className="it-field full" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.78rem' }}>
                <input
                  type="checkbox"
                  checked={sincronizarPerifericos}
                  onChange={(e) => setSincronizarPerifericos(e.target.checked)}
                />
                <span>Actualizar también responsable, departamento y sede en monitores, impresoras y UPS vinculados</span>
              </label>
            </div>
          </div>

          <div className="it-modal-footer">
            <button type="button" className="it-btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="it-btn it-btn-primary" disabled={saving}>
              <ArrowLeftRight size={14} />
              <span>{saving ? 'Procesando...' : 'Confirmar Movimiento'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
