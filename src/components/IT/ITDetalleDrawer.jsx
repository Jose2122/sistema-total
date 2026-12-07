import React, { useState } from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  X,
  Wrench,
  ArrowLeftRight,
  FileText,
  Upload,
  ExternalLink,
  AlertOctagon,
  Monitor,
  Printer,
  Zap,
  History,
  Pencil,
  Eye,
  EyeOff,
  Copy,
  KeyRound,
} from 'lucide-react';
import { calcularSemaforoMtto, calcularAlertaBateriaUPS, formatearFecha } from '../../constants/itConstants';
import { adjuntarActaFirmada, registrarMantenimiento } from '../../services/itService';

export default function ITDetalleDrawer({
  tabla,
  activo,
  data,
  ejecutadoPor,
  onClose,
  onEdit,
  onReasignar,
  onBaja,
  onGenerarActa,
  onReload,
}) {
  const [subiendoActa, setSubiendoActa] = useState(false);
  const [registrandoMtto, setRegistrandoMtto] = useState(false);
  const [mostrarCredenciales, setMostrarCredenciales] = useState(false);

  if (!activo) return null;

  const codigo = activo.id_activo || activo.id_monitor || activo.id_impresora || activo.id_camara || activo.id_baja;
  const esEquipo = tabla === 'equipos_computo';
  const semaforo = tabla !== 'equipos_inactivos' && tabla !== 'accesorios_movilidad'
    ? calcularSemaforoMtto(activo.proximo_mtto, activo.ultimo_mtto, activo.frecuencia_dias)
    : null;
  const alertaBatUps = tabla === 'energia_ups' ? calcularAlertaBateriaUPS(activo.fecha_cambio_bateria) : null;

  const monitoresVinc = esEquipo
    ? (data.monitores || []).filter((m) => m.equipo_asociado_id === activo.id)
    : [];
  const impresorasVinc = esEquipo
    ? (data.impresoras || []).filter((i) => i.equipo_asociado_id === activo.id)
    : [];
  const upsVinc = esEquipo
    ? (data.energiaUps || []).filter((r) => r.equipo_asociado_id === activo.id)
    : [];

  const historial = (data.bitacora || []).filter((b) => b.id_activo === codigo).slice(0, 8);

  const handleMtto = async () => {
    setRegistrandoMtto(true);
    try {
      await registrarMantenimiento(tabla, activo, '', ejecutadoPor);
      toast.success(`Mantenimiento registrado para ${codigo}`);
      onReload();
    } catch (err) {
      toast.error(`Error: ${err.message}`);
    } finally {
      setRegistrandoMtto(false);
    }
  };

  const handleSubirActa = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubiendoActa(true);
    try {
      await adjuntarActaFirmada(activo.id, file, activo.id_activo, activo.nro_acta);
      toast.success('Acta firmada adjuntada correctamente');
      onReload();
    } catch (err) {
      toast.error(`No se pudo subir el acta: ${err.message}`);
    } finally {
      setSubiendoActa(false);
      e.target.value = '';
    }
  };

  return (
    <div className="it-drawer-overlay" onClick={onClose}>
      <motion.div
        className="it-drawer"
        initial={{ x: 420, opacity: 0.6 }}
        animate={{ x: 0, opacity: 1 }}
        exit={{ x: 420, opacity: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="it-modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="it-code-id">{codigo}</span>
              <span className={`it-badge ${activo.sucursal === 'MCBO' ? 'primary' : 'teal'}`}>
                {activo.sucursal}
              </span>
              {semaforo && <span className={`it-badge ${semaforo.tone}`}>{semaforo.label}</span>}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--it-text-subtle)', marginTop: 3 }}>
              {activo.marca} {activo.modelo || activo.tamano_pulgadas || ''} • {activo.departamento || activo.departamento_origen}
            </div>
          </div>
          <button type="button" className="it-btn it-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Acciones Rápidas */}
        <div style={{ padding: '12px 22px', borderBottom: '1px solid var(--it-border)', display: 'flex', flexWrap: 'wrap', gap: 8, background: 'var(--it-surface-2)' }}>
          <button type="button" className="it-btn it-btn-sm" onClick={() => { onClose(); onEdit(activo); }}>
            <Pencil size={13} /> Editar
          </button>
          {tabla !== 'equipos_inactivos' && tabla !== 'accesorios_movilidad' && (
            <button type="button" className="it-btn it-btn-teal it-btn-sm" onClick={handleMtto} disabled={registrandoMtto}>
              <Wrench size={13} /> {registrandoMtto ? 'Guardando...' : 'Registrar Mtto'}
            </button>
          )}
          {esEquipo && (
            <>
              <button type="button" className="it-btn it-btn-primary it-btn-sm" onClick={() => { onClose(); onReasignar(activo); }}>
                <ArrowLeftRight size={13} /> Reasignar
              </button>
              <button type="button" className="it-btn it-btn-sm" onClick={() => { onClose(); onGenerarActa(activo.id_activo); }}>
                <FileText size={13} /> Acta
              </button>
            </>
          )}
          {tabla !== 'equipos_inactivos' && (
            <button type="button" className="it-btn it-btn-danger it-btn-sm" onClick={() => { onClose(); onBaja(activo); }}>
              <AlertOctagon size={13} /> Baja / Taller
            </button>
          )}
        </div>

        {/* Body */}
        <div className="it-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Custodia y Especificaciones */}
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--it-primary)', marginBottom: 8 }}>
              Ficha Técnica y Custodia
            </div>
            <div className="it-kv-list" style={{ background: 'var(--it-surface-2)', padding: 14, borderRadius: 12, border: '1px solid var(--it-border)' }}>
              {esEquipo ? (
                <>
                  <div className="it-kv-row"><span className="it-kv-label">Responsable</span><span className="it-kv-val">{activo.responsable || 'SIN ASIGNAR'}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Hostname</span><span className="it-kv-val" style={{ fontFamily: 'var(--it-mono)' }}>{activo.hostname}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Serial</span><span className="it-kv-val" style={{ fontFamily: 'var(--it-mono)' }}>{activo.serial_equipo}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Estatus / Acta</span><span className="it-kv-val">{activo.estatus} • {activo.acta_entrega} ({activo.nro_acta})</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Procesador</span><span className="it-kv-val">{activo.procesador}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">RAM</span><span className="it-kv-val">{activo.ram_gb} GB {activo.tipo_ram}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Almacenamiento</span><span className="it-kv-val">{activo.disco_gb} GB {activo.tipo_disco}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Sistema Operativo</span><span className="it-kv-val">{activo.sistema_operativo}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">MAC Ethernet / Wi-Fi</span><span className="it-kv-val" style={{ fontFamily: 'var(--it-mono)', fontSize: '0.72rem' }}>{activo.mac_ethernet} | {activo.mac_wifi}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Batería</span><span className="it-kv-val">{activo.estado_bateria}</span></div>
                  <div className="it-kv-row"><span className="it-kv-label">Último / Próximo Mtto.</span><span className="it-kv-val">{formatearFecha(activo.ultimo_mtto)} → {formatearFecha(activo.proximo_mtto)} ({activo.frecuencia_dias}d)</span></div>
                  {activo.observaciones && (
                    <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--it-border)', fontSize: '0.74rem', color: 'var(--it-text-muted)' }}>
                      <strong>Observaciones:</strong> {activo.observaciones}
                    </div>
                  )}
                </>
              ) : (
                Object.entries(activo)
                  .filter(([k]) => !['id', 'created_at', 'updated_at', 'equipo_asociado_id', 'credenciales_acceso'].includes(k))
                  .map(([k, v]) => (
                    <div className="it-kv-row" key={k}>
                      <span className="it-kv-label" style={{ textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                      <span className="it-kv-val">{typeof v === 'boolean' ? (v ? 'Sí' : 'No') : v !== null && v !== '' ? String(v) : '—'}</span>
                    </div>
                  ))
              )}
            </div>
          </div>

          {/* Bóveda de Credenciales Protegida (Red / Cámaras) */}
          {activo.credenciales_acceso && (
            <div style={{ background: 'var(--it-surface-2)', padding: 14, borderRadius: 12, border: '1px solid var(--it-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', fontWeight: 800, color: 'var(--it-warning)' }}>
                  <KeyRound size={14} /> Credenciales de Acceso (Protegidas)
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="it-btn it-btn-sm"
                    onClick={() => setMostrarCredenciales((v) => !v)}
                  >
                    {mostrarCredenciales ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{mostrarCredenciales ? 'Ocultar' : 'Revelar'}</span>
                  </button>
                  <button
                    type="button"
                    className="it-btn it-btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(activo.credenciales_acceso);
                      toast.success('Credenciales copiadas al portapapeles');
                    }}
                  >
                    <Copy size={13} />
                  </button>
                </div>
              </div>
              <div style={{ fontFamily: 'var(--it-mono)', fontSize: '0.78rem', padding: '6px 10px', borderRadius: 8, background: 'var(--it-surface)', border: '1px solid var(--it-border)' }}>
                {mostrarCredenciales ? activo.credenciales_acceso : '••••••••••••••••••••••••'}
              </div>
            </div>
          )}

          {/* Alerta de Vida Útil de Batería (UPS) */}
          {alertaBatUps && (
            <div style={{ padding: '10px 14px', borderRadius: 12, background: `var(--it-${alertaBatUps.tone}-soft)`, color: `var(--it-${alertaBatUps.tone})`, fontSize: '0.78rem', fontWeight: 700 }}>
              Vida útil de batería UPS: {alertaBatUps.label} (último cambio: {formatearFecha(activo.fecha_cambio_bateria)})
            </div>
          )}

          {/* Acta Firmada Adjunta (Solo Equipos de Cómputo) */}
          {esEquipo && (
            <div style={{ background: 'var(--it-surface-2)', padding: 14, borderRadius: 12, border: '1px solid var(--it-border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800 }}>Respaldo Digital de Acta Firmada</div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--it-text-subtle)' }}>
                    {activo.acta_url ? 'Documento escaneado disponible en servidor' : 'Adjunta el PDF o foto del acta firmada por el colaborador'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {activo.acta_url && (
                    <a href={activo.acta_url} target="_blank" rel="noreferrer" className="it-btn it-btn-sm">
                      <ExternalLink size={13} /> Ver
                    </a>
                  )}
                  <label className="it-btn it-btn-primary it-btn-sm" style={{ cursor: 'pointer' }}>
                    <Upload size={13} />
                    <span>{subiendoActa ? 'Subiendo...' : 'Adjuntar'}</span>
                    <input type="file" accept=".pdf,image/*" hidden onChange={handleSubirActa} disabled={subiendoActa} />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Periféricos Vinculados */}
          {esEquipo && (
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--it-teal)', marginBottom: 8 }}>
                Periféricos Vinculados al Puesto ({monitoresVinc.length + impresorasVinc.length + upsVinc.length})
              </div>
              {monitoresVinc.length + impresorasVinc.length + upsVinc.length === 0 ? (
                <div style={{ fontSize: '0.76rem', color: 'var(--it-text-subtle)', padding: 10, borderRadius: 10, border: '1px dashed var(--it-border)' }}>
                  No hay monitores, impresoras ni UPS vinculados a este equipo.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {monitoresVinc.map((m) => (
                    <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 10, background: 'var(--it-surface-2)', border: '1px solid var(--it-border)' }}>
                      <Monitor size={15} style={{ color: 'var(--it-primary)' }} />
                      <div style={{ fontSize: '0.76rem' }}>
                        <strong>{m.id_monitor}</strong> — {m.marca} {m.tamano_pulgadas} <span style={{ color: 'var(--it-text-subtle)' }}>(S/N: {m.serial_monitor})</span>
                      </div>
                    </div>
                  ))}
                  {impresorasVinc.map((i) => (
                    <div key={i.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 10, background: 'var(--it-surface-2)', border: '1px solid var(--it-border)' }}>
                      <Printer size={15} style={{ color: 'var(--it-teal)' }} />
                      <div style={{ fontSize: '0.76rem' }}>
                        <strong>{i.id_impresora}</strong> — {i.marca} {i.modelo} ({i.conexion}) <span className={`it-badge ${i.estado === 'OPERATIVA' ? 'success' : 'danger'}`}>{i.estado}</span>
                      </div>
                    </div>
                  ))}
                  {upsVinc.map((r) => (
                    <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 10, background: 'var(--it-surface-2)', border: '1px solid var(--it-border)' }}>
                      <Zap size={15} style={{ color: 'var(--it-warning)' }} />
                      <div style={{ fontSize: '0.76rem' }}>
                        <strong>{r.id_activo}</strong> — {r.categoria} {r.marca} {r.modelo} ({r.capacidad_va})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Historial en Bitácora */}
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--it-text-subtle)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <History size={13} /> Trazabilidad en Bitácora ({historial.length})
            </div>
            {historial.length === 0 ? (
              <div style={{ fontSize: '0.75rem', color: 'var(--it-text-subtle)' }}>Sin movimientos registrados para este código.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {historial.map((h) => (
                  <div key={h.id} style={{ padding: '8px 12px', borderRadius: 10, background: 'var(--it-surface-2)', border: '1px solid var(--it-border)', fontSize: '0.74rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                      <span>{h.tipo_movimiento}</span>
                      <span style={{ color: 'var(--it-text-subtle)', fontFamily: 'var(--it-mono)' }}>{formatearFecha(h.fecha)}</span>
                    </div>
                    <div style={{ color: 'var(--it-text-muted)', marginTop: 2 }}>
                      {h.usuario_anterior} → <strong>{h.usuario_nuevo}</strong>
                    </div>
                    {h.motivo_detalle && <div style={{ color: 'var(--it-text-subtle)', marginTop: 2 }}>{h.motivo_detalle}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
}
