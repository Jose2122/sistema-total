import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { X, Save } from 'lucide-react';
import {
  SUCURSALES_IT,
  DEPARTAMENTOS_IT,
  TIPOS_EQUIPO,
  ESTATUS_EQUIPO,
  ACTA_ESTADOS,
  TIPOS_RAM,
  TIPOS_DISCO,
  ESTADOS_BATERIA,
  ESTADOS_OPERATIVO,
  ESTADOS_IMPRESORA,
  CONEXIONES_IMPRESORA,
  CATEGORIAS_RED_INFRA,
  CATEGORIAS_ENERGIA,
  TIPOS_CAMARA,
  ESTADOS_CAMARA,
  RESOLUCIONES_CAMARA,
  DISPOSICIONES_BAJA,
  getHoyISO,
  getFrecuenciaDefault,
} from '../../constants/itConstants';
import { createActivo, updateActivo } from '../../services/itService';

function getInitialForm(tabla, registro) {
  if (registro) return { ...registro };
  const hoy = getHoyISO();
  if (tabla === 'equipos_computo') {
    return {
      id_activo: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      departamento: 'SIN ASIGNAR',
      responsable: '',
      hostname: '',
      tipo: 'PC',
      marca: 'DELL',
      modelo: '',
      serial_equipo: '',
      estatus: 'USADO',
      acta_entrega: 'PENDIENTE',
      nro_acta: 'SIN ACTA',
      tarjeta_madre: 'N/A',
      procesador: '',
      ram_gb: 8,
      tipo_ram: 'DDR4',
      detalle_ram_seriales: '',
      disco_gb: 256,
      tipo_disco: 'SSD',
      detalle_disco_serial: '',
      sistema_operativo: 'Windows 11 Pro x64',
      mac_ethernet: 'N/A',
      mac_wifi: 'N/A',
      estado_bateria: 'N/A (ESCRITORIO)',
      teclado: 'N/A',
      mouse: 'N/A',
      ultimo_mtto: hoy,
      frecuencia_dias: 180,
      observaciones: '',
    };
  }
  if (tabla === 'monitores') {
    return {
      id_monitor: '',
      sucursal: 'MCBO',
      departamento: 'SIN ASIGNAR',
      responsable: '',
      equipo_asociado_id: '',
      marca: '',
      tamano_pulgadas: '22"',
      serial_monitor: '',
      descripcion_completa: '',
      ultimo_mtto: hoy,
      frecuencia_dias: 365,
      estado: 'OPERATIVO',
    };
  }
  if (tabla === 'impresoras') {
    return {
      id_impresora: '',
      sucursal: 'MCBO',
      departamento: 'SIN ASIGNAR',
      responsable_usuario: '',
      equipo_asociado_id: '',
      marca: 'CANON',
      modelo: '',
      serial_impresora: '',
      conexion: 'USB / WI-FI',
      descripcion_completa: '',
      ultimo_mtto: hoy,
      frecuencia_dias: 90,
      estado: 'OPERATIVA',
    };
  }
  if (tabla === 'red_infraestructura') {
    return {
      id_activo: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      categoria: 'ROUTER',
      departamento: 'INFRAESTRUCTURA / RED',
      ubicacion_nodo: 'NODO PRINCIPAL',
      marca: '',
      modelo: '',
      ip_gestion: 'N/A',
      capacidad_puertos: '',
      serial: '',
      ssid_red: 'N/A',
      respaldo_mini_ups: 'N/A',
      credenciales_acceso: '',
      ultimo_mtto: hoy,
      frecuencia_dias: 180,
      notas_tecnicas: '',
      estado: 'OPERATIVO',
    };
  }
  if (tabla === 'energia_ups') {
    return {
      id_activo: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      categoria: 'UPS / RESPALDO',
      departamento: 'SIN ASIGNAR',
      responsable_equipo: '',
      equipo_asociado_id: '',
      marca: '',
      modelo: '',
      capacidad_va: '750 VA',
      nro_tomas: '4 TOMAS',
      serial: '',
      fecha_cambio_bateria: '',
      ultimo_mtto: hoy,
      frecuencia_dias: 180,
      notas_tecnicas: '',
      estado: 'OPERATIVO',
    };
  }
  if (tabla === 'camaras_cctv') {
    return {
      id_camara: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      zona_ubicacion: '',
      tipo: 'CAMARA IP',
      marca: 'DAHUA',
      modelo: '',
      serial: '',
      ip_o_canal: '',
      dvr_nvr_asociado: '',
      resolucion: '2MP',
      vision_nocturna: true,
      respaldo_ups: 'N/A',
      credenciales_acceso: '',
      ultimo_mtto: hoy,
      frecuencia_dias: 180,
      observaciones: '',
      estado: 'OPERATIVA',
    };
  }
  return {
    id_baja: '',
    fecha_baja: hoy,
    sucursal: 'MCBO',
    departamento_origen: 'SIN ASIGNAR',
    ultimo_responsable: '',
    tipo: 'PC',
    marca: '',
    modelo: '',
    serial: '',
    especificaciones_rescatables: '',
    motivo_falla: '',
    disposicion_final: 'EN TALLER',
  };
}

const TITULOS = {
  equipos_computo: 'Equipo de Cómputo',
  monitores: 'Monitor Externo',
  impresoras: 'Impresora / Multifuncional',
  red_infraestructura: 'Equipo de Red (Router / Switch / Starlink)',
  energia_ups: 'Respaldo Eléctrico (UPS / Mini UPS)',
  camaras_cctv: 'Cámara / DVR / NVR (CCTV)',
  equipos_inactivos: 'Registro de Baja / Inactivo',
};

export default function ITActivoFormModal({ tabla, registro, equipos, ejecutadoPor, onClose, onSaved }) {
  const [form, setForm] = useState(() => getInitialForm(tabla, registro));
  const [saving, setSaving] = useState(false);
  const esEdicion = Boolean(registro?.id);

  useEffect(() => {
    setForm(getInitialForm(tabla, registro));
  }, [tabla, registro]);

  const setField = (k, v) => {
    setForm((prev) => {
      const next = { ...prev, [k]: v };
      if ((tabla === 'equipos_computo' || tabla === 'camaras_cctv') && k === 'sucursal' && !esEdicion) {
        next.frecuencia_dias = getFrecuenciaDefault(tabla, v);
      }
      if (tabla === 'equipos_computo' && k === 'tipo' && !esEdicion) {
        next.estado_bateria = v === 'LAPTOP' ? 'OPERATIVA' : 'N/A (ESCRITORIO)';
      }
      return next;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (tabla === 'equipos_computo') {
        payload.ram_gb = parseInt(payload.ram_gb || 0, 10) || 0;
        payload.disco_gb = parseInt(payload.disco_gb || 0, 10) || 0;
        payload.frecuencia_dias = parseInt(payload.frecuencia_dias || 180, 10) || 180;
      } else if (tabla !== 'equipos_inactivos') {
        payload.frecuencia_dias = parseInt(payload.frecuencia_dias || getFrecuenciaDefault(tabla), 10);
      }

      if (esEdicion) {
        await updateActivo(tabla, registro.id, payload);
        toast.success('Activo actualizado correctamente');
      } else {
        const created = await createActivo(tabla, payload, ejecutadoPor);
        const cod = created.id_activo || created.id_monitor || created.id_impresora || created.id_camara || created.id_baja;
        toast.success(`Activo creado: ${cod}`);
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(`Error al guardar: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="it-overlay" onClick={onClose}>
      <div className="it-modal" onClick={(e) => e.stopPropagation()}>
        <div className="it-modal-header">
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
              {esEdicion ? `Editar ${TITULOS[tabla]}` : `Registrar ${TITULOS[tabla]}`}
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)', marginTop: 2 }}>
              {esEdicion
                ? 'Actualiza las especificaciones o datos de custodia.'
                : 'Si dejas el código vacío, el sistema autogenerará el correlativo y registrará en bitácora.'}
            </div>
          </div>
          <button type="button" className="it-btn it-btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="it-modal-body">
            {tabla === 'equipos_computo' && (
              <div className="it-form-grid-3">
                <div className="it-field">
                  <label>ID Activo (Auto si vacío)</label>
                  <input className="it-input" value={form.id_activo || ''} onChange={(e) => setField('id_activo', e.target.value)} placeholder="TC-MCBO-011 / TC-CB-027" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sucursal *</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Fecha Registro</label>
                  <input type="date" className="it-input" value={form.fecha_registro || ''} onChange={(e) => setField('fecha_registro', e.target.value)} />
                </div>

                <div className="it-field">
                  <label>Departamento</label>
                  <input list="it-dptos-list" className="it-input" value={form.departamento || ''} onChange={(e) => setField('departamento', e.target.value)} />
                  <datalist id="it-dptos-list">
                    {DEPARTAMENTOS_IT.map((d) => <option key={d} value={d} />)}
                  </datalist>
                </div>
                <div className="it-field">
                  <label>Responsable / Custodio</label>
                  <input className="it-input" value={form.responsable || ''} onChange={(e) => setField('responsable', e.target.value)} placeholder="Nombre completo" />
                </div>
                <div className="it-field">
                  <label>Hostname</label>
                  <input className="it-input" value={form.hostname || ''} onChange={(e) => setField('hostname', e.target.value)} placeholder="Ej. TC-DELL30" />
                </div>

                <div className="it-field">
                  <label>Tipo *</label>
                  <select className="it-select" value={form.tipo} onChange={(e) => setField('tipo', e.target.value)}>
                    {TIPOS_EQUIPO.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Marca</label>
                  <input className="it-input" value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} placeholder="DELL, HP, LENOVO..." />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} />
                </div>

                <div className="it-field">
                  <label>Serial del Equipo</label>
                  <input className="it-input" value={form.serial_equipo || ''} onChange={(e) => setField('serial_equipo', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Estatus</label>
                  <select className="it-select" value={form.estatus} onChange={(e) => setField('estatus', e.target.value)}>
                    {ESTATUS_EQUIPO.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Acta de Entrega / Nro.</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <select className="it-select" style={{ flex: 1 }} value={form.acta_entrega} onChange={(e) => setField('acta_entrega', e.target.value)}>
                      {ACTA_ESTADOS.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                    <input className="it-input" style={{ width: 95 }} value={form.nro_acta || ''} onChange={(e) => setField('nro_acta', e.target.value)} placeholder="Nro." />
                  </div>
                </div>

                <div className="it-section-divider">Hardware, Red y Periféricos</div>

                <div className="it-field">
                  <label>Procesador</label>
                  <input className="it-input" value={form.procesador || ''} onChange={(e) => setField('procesador', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Tarjeta Madre</label>
                  <input className="it-input" value={form.tarjeta_madre || ''} onChange={(e) => setField('tarjeta_madre', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Sistema Operativo</label>
                  <input className="it-input" value={form.sistema_operativo || ''} onChange={(e) => setField('sistema_operativo', e.target.value)} />
                </div>

                <div className="it-field">
                  <label>RAM (GB) / Tipo</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="number" className="it-input" style={{ width: 75 }} value={form.ram_gb ?? 0} onChange={(e) => setField('ram_gb', e.target.value)} />
                    <select className="it-select" style={{ flex: 1 }} value={form.tipo_ram} onChange={(e) => setField('tipo_ram', e.target.value)}>
                      {TIPOS_RAM.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                  </div>
                </div>
                <div className="it-field">
                  <label>Disco (GB) / Tipo</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="number" className="it-input" style={{ width: 85 }} value={form.disco_gb ?? 0} onChange={(e) => setField('disco_gb', e.target.value)} />
                    <select className="it-select" style={{ flex: 1 }} value={form.tipo_disco} onChange={(e) => setField('tipo_disco', e.target.value)}>
                      {TIPOS_DISCO.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>
                <div className="it-field">
                  <label>Estado Batería</label>
                  <select className="it-select" value={form.estado_bateria} onChange={(e) => setField('estado_bateria', e.target.value)}>
                    {ESTADOS_BATERIA.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>

                <div className="it-field">
                  <label>MAC Ethernet</label>
                  <input className="it-input" value={form.mac_ethernet || ''} onChange={(e) => setField('mac_ethernet', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>MAC Wi-Fi</label>
                  <input className="it-input" value={form.mac_wifi || ''} onChange={(e) => setField('mac_wifi', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Teclado / Mouse</label>
                  <input className="it-input" value={form.teclado || ''} onChange={(e) => setField('teclado', e.target.value)} placeholder="Teclado..." />
                </div>

                <div className="it-field">
                  <label>Mouse</label>
                  <input className="it-input" value={form.mouse || ''} onChange={(e) => setField('mouse', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Detalle RAM / Seriales</label>
                  <input className="it-input" value={form.detalle_ram_seriales || ''} onChange={(e) => setField('detalle_ram_seriales', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Detalle Disco / Serial</label>
                  <input className="it-input" value={form.detalle_disco_serial || ''} onChange={(e) => setField('detalle_disco_serial', e.target.value)} />
                </div>

                <div className="it-section-divider">Mantenimiento Preventivo</div>

                <div className="it-field">
                  <label>Último Mantenimiento</label>
                  <input type="date" className="it-input" value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Frecuencia (Días)</label>
                  <input type="number" className="it-input" value={form.frecuencia_dias ?? 180} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                </div>
                <div className="it-field full">
                  <label>Observaciones</label>
                  <textarea rows={2} className="it-textarea" value={form.observaciones || ''} onChange={(e) => setField('observaciones', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'monitores' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Monitor (Auto si vacío)</label>
                  <input className="it-input" value={form.id_monitor || ''} onChange={(e) => setField('id_monitor', e.target.value)} placeholder="TC-MON-018" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Departamento</label>
                  <input list="it-dptos-mon" className="it-input" value={form.departamento || ''} onChange={(e) => setField('departamento', e.target.value)} />
                  <datalist id="it-dptos-mon">{DEPARTAMENTOS_IT.map((d) => <option key={d} value={d} />)}</datalist>
                </div>
                <div className="it-field">
                  <label>Responsable</label>
                  <input className="it-input" value={form.responsable || ''} onChange={(e) => setField('responsable', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Equipo Asociado (PC/Laptop)</label>
                  <select className="it-select" value={form.equipo_asociado_id || ''} onChange={(e) => setField('equipo_asociado_id', e.target.value)}>
                    <option value="">— Sin equipo vinculado —</option>
                    {(equipos || []).map((eq) => (
                      <option key={eq.id} value={eq.id}>{eq.id_activo} — {eq.responsable} ({eq.sucursal})</option>
                    ))}
                  </select>
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_OPERATIVO.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Marca</label>
                  <input className="it-input" value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Tamaño (Pulgadas)</label>
                  <input className="it-input" value={form.tamano_pulgadas || ''} onChange={(e) => setField('tamano_pulgadas', e.target.value)} placeholder='24"' />
                </div>
                <div className="it-field">
                  <label>Serial Monitor</label>
                  <input className="it-input" value={form.serial_monitor || ''} onChange={(e) => setField('serial_monitor', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="date" className="it-input" style={{ flex: 1 }} value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                    <input type="number" className="it-input" style={{ width: 80 }} value={form.frecuencia_dias ?? 365} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Descripción Completa</label>
                  <textarea rows={2} className="it-textarea" value={form.descripcion_completa || ''} onChange={(e) => setField('descripcion_completa', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'impresoras' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Impresora (Auto si vacío)</label>
                  <input className="it-input" value={form.id_impresora || ''} onChange={(e) => setField('id_impresora', e.target.value)} placeholder="TC-IMP-015" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Departamento</label>
                  <input list="it-dptos-imp" className="it-input" value={form.departamento || ''} onChange={(e) => setField('departamento', e.target.value)} />
                  <datalist id="it-dptos-imp">{DEPARTAMENTOS_IT.map((d) => <option key={d} value={d} />)}</datalist>
                </div>
                <div className="it-field">
                  <label>Responsable / Usuario</label>
                  <input className="it-input" value={form.responsable_usuario || ''} onChange={(e) => setField('responsable_usuario', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Equipo Asociado</label>
                  <select className="it-select" value={form.equipo_asociado_id || ''} onChange={(e) => setField('equipo_asociado_id', e.target.value)}>
                    <option value="">— Sin equipo vinculado —</option>
                    {(equipos || []).map((eq) => (
                      <option key={eq.id} value={eq.id}>{eq.id_activo} — {eq.responsable}</option>
                    ))}
                  </select>
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_IMPRESORA.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Marca</label>
                  <input className="it-input" value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Serial Impresora</label>
                  <input className="it-input" value={form.serial_impresora || ''} onChange={(e) => setField('serial_impresora', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Conexión</label>
                  <select className="it-select" value={form.conexion} onChange={(e) => setField('conexion', e.target.value)}>
                    {CONEXIONES_IMPRESORA.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="it-field full">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input type="date" className="it-input" style={{ flex: 1 }} value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                    <input type="number" className="it-input" style={{ width: 95 }} value={form.frecuencia_dias ?? 90} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Descripción Completa</label>
                  <textarea rows={2} className="it-textarea" value={form.descripcion_completa || ''} onChange={(e) => setField('descripcion_completa', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'red_infraestructura' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Activo (Auto TC-RED)</label>
                  <input className="it-input" value={form.id_activo || ''} onChange={(e) => setField('id_activo', e.target.value)} disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Categoría de Red</label>
                  <select className="it-select" value={form.categoria} onChange={(e) => setField('categoria', e.target.value)}>
                    {CATEGORIAS_RED_INFRA.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Ubicación / Nodo</label>
                  <input className="it-input" value={form.ubicacion_nodo || ''} onChange={(e) => setField('ubicacion_nodo', e.target.value)} placeholder="Ej. NODO PRINCIPAL / RACK 1" />
                </div>
                <div className="it-field">
                  <label>Marca / Modelo</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} placeholder="Marca" />
                    <input className="it-input" style={{ flex: 1 }} value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                  </div>
                </div>
                <div className="it-field">
                  <label>IP de Gestión / Serial</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.ip_gestion || ''} onChange={(e) => setField('ip_gestion', e.target.value)} placeholder="192.168.1.1" />
                    <input className="it-input" style={{ flex: 1 }} value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} placeholder="Serial" />
                  </div>
                </div>
                <div className="it-field">
                  <label>Capacidad / Puertos</label>
                  <input className="it-input" value={form.capacidad_puertos || ''} onChange={(e) => setField('capacidad_puertos', e.target.value)} placeholder="Ej. 1 WAN + 4 LAN Gigabit" />
                </div>
                <div className="it-field">
                  <label>SSID / Red</label>
                  <input className="it-input" value={form.ssid_red || ''} onChange={(e) => setField('ssid_red', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Respaldo Mini UPS</label>
                  <input className="it-input" value={form.respaldo_mini_ups || ''} onChange={(e) => setField('respaldo_mini_ups', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_OPERATIVO.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="it-field full">
                  <label>Credenciales de Acceso (Se mostrarán ocultas en Ficha Técnica)</label>
                  <input className="it-input" value={form.credenciales_acceso || ''} onChange={(e) => setField('credenciales_acceso', e.target.value)} placeholder="Ej. WiFi: Total2026* | Admin: ..." />
                </div>
                <div className="it-field full">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input type="date" className="it-input" style={{ flex: 1 }} value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                    <input type="number" className="it-input" style={{ width: 95 }} value={form.frecuencia_dias ?? 180} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Notas Técnicas</label>
                  <textarea rows={2} className="it-textarea" value={form.notas_tecnicas || ''} onChange={(e) => setField('notas_tecnicas', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'energia_ups' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Activo (Auto TC-UPS)</label>
                  <input className="it-input" value={form.id_activo || ''} onChange={(e) => setField('id_activo', e.target.value)} disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Categoría</label>
                  <select className="it-select" value={form.categoria} onChange={(e) => setField('categoria', e.target.value)}>
                    {CATEGORIAS_ENERGIA.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Departamento</label>
                  <input list="it-dptos-ups" className="it-input" value={form.departamento || ''} onChange={(e) => setField('departamento', e.target.value)} />
                  <datalist id="it-dptos-ups">{DEPARTAMENTOS_IT.map((d) => <option key={d} value={d} />)}</datalist>
                </div>
                <div className="it-field">
                  <label>Responsable / Puesto</label>
                  <input className="it-input" value={form.responsable_equipo || ''} onChange={(e) => setField('responsable_equipo', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Equipo Asociado (Opcional)</label>
                  <select className="it-select" value={form.equipo_asociado_id || ''} onChange={(e) => setField('equipo_asociado_id', e.target.value)}>
                    <option value="">— Sin equipo vinculado —</option>
                    {(equipos || []).map((eq) => (
                      <option key={eq.id} value={eq.id}>{eq.id_activo} — {eq.responsable}</option>
                    ))}
                  </select>
                </div>
                <div className="it-field">
                  <label>Marca / Modelo</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} placeholder="Marca" />
                    <input className="it-input" style={{ flex: 1 }} value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                  </div>
                </div>
                <div className="it-field">
                  <label>Capacidad (VA/W) / Tomas</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.capacidad_va || ''} onChange={(e) => setField('capacidad_va', e.target.value)} placeholder="750 VA" />
                    <input className="it-input" style={{ flex: 1 }} value={form.nro_tomas || ''} onChange={(e) => setField('nro_tomas', e.target.value)} placeholder="4 TOMAS" />
                  </div>
                </div>
                <div className="it-field">
                  <label>Serial</label>
                  <input className="it-input" value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Último Cambio de Batería</label>
                  <input type="date" className="it-input" value={form.fecha_cambio_bateria || ''} onChange={(e) => setField('fecha_cambio_bateria', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_OPERATIVO.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input type="date" className="it-input" style={{ flex: 1 }} value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                    <input type="number" className="it-input" style={{ width: 80 }} value={form.frecuencia_dias ?? 180} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Notas Técnicas</label>
                  <textarea rows={2} className="it-textarea" value={form.notas_tecnicas || ''} onChange={(e) => setField('notas_tecnicas', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'camaras_cctv' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Cámara / NVR (Auto TC-CAM / TC-NVR)</label>
                  <input className="it-input" value={form.id_camara || ''} onChange={(e) => setField('id_camara', e.target.value)} disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Tipo de Equipo CCTV</label>
                  <select className="it-select" value={form.tipo} onChange={(e) => setField('tipo', e.target.value)}>
                    {TIPOS_CAMARA.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Zona / Punto Vigilado *</label>
                  <input className="it-input" value={form.zona_ubicacion || ''} onChange={(e) => setField('zona_ubicacion', e.target.value)} placeholder="Ej. Portón Principal / Almacén 1 / Patio Vacuum" required />
                </div>
                <div className="it-field">
                  <label>Marca / Modelo</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} placeholder="DAHUA, HIKVISION..." />
                    <input className="it-input" style={{ flex: 1 }} value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                  </div>
                </div>
                <div className="it-field">
                  <label>Serial</label>
                  <input className="it-input" value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Dirección IP o Canal</label>
                  <input className="it-input" value={form.ip_o_canal || ''} onChange={(e) => setField('ip_o_canal', e.target.value)} placeholder="Ej. 192.168.1.55 o CH-04" />
                </div>
                <div className="it-field">
                  <label>DVR / NVR Asociado</label>
                  <input className="it-input" value={form.dvr_nvr_asociado || ''} onChange={(e) => setField('dvr_nvr_asociado', e.target.value)} placeholder="Ej. NVR-PRINCIPAL-CB" />
                </div>
                <div className="it-field">
                  <label>Resolución / Visión Nocturna</label>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <select className="it-select" style={{ flex: 1 }} value={form.resolucion || '2MP'} onChange={(e) => setField('resolucion', e.target.value)}>
                      {RESOLUCIONES_CAMARA.map((r) => <option key={r} value={r}>{r}</option>)}
                    </select>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.73rem', cursor: 'pointer' }}>
                      <input type="checkbox" checked={Boolean(form.vision_nocturna)} onChange={(e) => setField('vision_nocturna', e.target.checked)} />
                      IR Noct.
                    </label>
                  </div>
                </div>
                <div className="it-field">
                  <label>Respaldo UPS / Estado</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.respaldo_ups || ''} onChange={(e) => setField('respaldo_ups', e.target.value)} placeholder="UPS Rack" />
                    <select className="it-select" style={{ flex: 1 }} value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                      {ESTADOS_CAMARA.map((e) => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>
                </div>
                <div className="it-field full">
                  <label>Credenciales de Acceso (Ocultas en Ficha Técnica)</label>
                  <input className="it-input" value={form.credenciales_acceso || ''} onChange={(e) => setField('credenciales_acceso', e.target.value)} placeholder="Usuario / Clave NVR o Cámara IP" />
                </div>
                <div className="it-field full">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input type="date" className="it-input" style={{ flex: 1 }} value={form.ultimo_mtto || ''} onChange={(e) => setField('ultimo_mtto', e.target.value)} />
                    <input type="number" className="it-input" style={{ width: 95 }} value={form.frecuencia_dias ?? 180} onChange={(e) => setField('frecuencia_dias', e.target.value)} />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Observaciones</label>
                  <textarea rows={2} className="it-textarea" value={form.observaciones || ''} onChange={(e) => setField('observaciones', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'equipos_inactivos' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Baja (Auto si vacío)</label>
                  <input className="it-input" value={form.id_baja || ''} onChange={(e) => setField('id_baja', e.target.value)} disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Fecha Baja</label>
                  <input type="date" className="it-input" value={form.fecha_baja || ''} onChange={(e) => setField('fecha_baja', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Disposición Final</label>
                  <select className="it-select" value={form.disposicion_final} onChange={(e) => setField('disposicion_final', e.target.value)}>
                    {DISPOSICIONES_BAJA.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="it-field">
                  <label>Departamento Origen</label>
                  <input className="it-input" value={form.departamento_origen || ''} onChange={(e) => setField('departamento_origen', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Último Responsable</label>
                  <input className="it-input" value={form.ultimo_responsable || ''} onChange={(e) => setField('ultimo_responsable', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Tipo / Marca</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.tipo || ''} onChange={(e) => setField('tipo', e.target.value)} placeholder="PC, MONITOR..." />
                    <input className="it-input" style={{ flex: 1 }} value={form.marca || ''} onChange={(e) => setField('marca', e.target.value)} placeholder="Marca" />
                  </div>
                </div>
                <div className="it-field">
                  <label>Modelo / Serial</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                    <input className="it-input" style={{ flex: 1 }} value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} placeholder="Serial" />
                  </div>
                </div>
                <div className="it-field full">
                  <label>Especificaciones Rescatables</label>
                  <textarea rows={2} className="it-textarea" value={form.especificaciones_rescatables || ''} onChange={(e) => setField('especificaciones_rescatables', e.target.value)} />
                </div>
                <div className="it-field full">
                  <label>Motivo de Falla / Baja</label>
                  <textarea rows={2} className="it-textarea" value={form.motivo_falla || ''} onChange={(e) => setField('motivo_falla', e.target.value)} />
                </div>
              </div>
            )}
          </div>

          <div className="it-modal-footer">
            <button type="button" className="it-btn" onClick={onClose}>Cancelar</button>
            <button type="submit" className="it-btn it-btn-primary" disabled={saving}>
              <Save size={14} />
              <span>{saving ? 'Guardando...' : esEdicion ? 'Guardar Cambios' : 'Registrar Activo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
