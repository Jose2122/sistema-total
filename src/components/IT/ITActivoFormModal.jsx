import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { X, Save, ScanBarcode } from 'lucide-react';
import {
  SUCURSALES_IT,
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
  CATEGORIAS_ACCESORIOS_MOVILIDAD,
  DISPOSICIONES_BAJA,
  getHoyISO,
  getFrecuenciaDefault,
} from '../../constants/itConstants';
import { createActivo, updateActivo } from '../../services/itService';
import ITMarcaSelect from './ITMarcaSelect';
import ITAsignacionSelect from './ITAsignacionSelect';
import ITSerialScannerModal from './ITSerialScannerModal';

function getInitialForm(tabla, registro) {
  if (registro) return { ...registro };
  const hoy = getHoyISO();
  if (tabla === 'equipos_computo') {
    return {
      id_activo: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      departamento: 'SIN ASIGNAR',
      responsable: 'SIN ASIGNAR',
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
      ultimo_mtto: '',
      frecuencia_dias: 180,
      observaciones: '',
    };
  }
  if (tabla === 'monitores') {
    return {
      id_monitor: '',
      sucursal: 'MCBO',
      departamento: 'SIN ASIGNAR',
      responsable: 'SIN ASIGNAR',
      equipo_asociado_id: '',
      marca: 'DAHUA',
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
      responsable_usuario: 'SIN ASIGNAR',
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
      marca: 'TP-LINK',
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
      responsable_equipo: 'SIN ASIGNAR',
      equipo_asociado_id: '',
      marca: 'BEGPROD',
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
      marca: 'IMOU',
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
  if (tabla === 'accesorios_movilidad') {
    return {
      id_activo: '',
      fecha_registro: hoy,
      sucursal: 'MCBO',
      categoria: 'CLL',
      departamento: 'SIN ASIGNAR',
      responsable: 'SIN ASIGNAR',
      equipo_asociado_id: '',
      marca: 'SAMSUNG',
      modelo: '',
      serial: '',
      detalle_adicional: '',
      estado: 'OPERATIVO',
      observaciones: '',
    };
  }
  if (tabla === 'stock_consumibles_it') {
    return {
      codigo: '',
      sigla: '',
      nombre: '',
      descripcion: '',
      stock_mcbo: 0,
      stock_campo_boscan: 0,
      stock_minimo: 2,
      unidad: 'UND',
    };
  }
  return {
    id_baja: '',
    fecha_baja: hoy,
    sucursal: 'MCBO',
    departamento_origen: 'SIN ASIGNAR',
    ultimo_responsable: 'SIN ASIGNAR',
    tipo: 'PC',
    marca: 'DELL',
    modelo: '',
    serial: '',
    especificaciones_rescatables: '',
    motivo_falla: '',
    disposicion_final: 'EN TALLER',
  };
}

const TITULOS = {
  equipos_computo: 'Equipo de Cómputo (PC / Laptop)',
  monitores: 'Monitor Externo',
  impresoras: 'Impresora / Multifuncional',
  red_infraestructura: 'Infraestructura de Red / Servidor',
  energia_ups: 'Energía y Protección (UPS / Regleta)',
  camaras_cctv: 'Seguridad y Control (Cámara / Biométrico / NVR)',
  accesorios_movilidad: 'Movilidad / Accesorio / Periférico',
  stock_consumibles_it: 'Consumible / Cable (Control de Stock)',
  equipos_inactivos: 'Registro de Baja / Inactivo',
};

export default function ITActivoFormModal({
  tabla,
  registro,
  equipos,
  directorio,
  responsablesInventario = [],
  marcasExistentes = [],
  ejecutadoPor,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(() => getInitialForm(tabla, registro));
  const [saving, setSaving] = useState(false);
  const [serialScannerOpen, setSerialScannerOpen] = useState(false);
  const esEdicion = Boolean(registro?.id);

  const campoSerialTabla =
    tabla === 'equipos_computo'
      ? 'serial_equipo'
      : tabla === 'monitores'
        ? 'serial_monitor'
        : tabla === 'impresoras'
          ? 'serial_impresora'
          : tabla === 'stock_consumibles_it'
            ? null
            : 'serial';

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
      } else if (tabla === 'stock_consumibles_it') {
        payload.stock_mcbo = parseInt(payload.stock_mcbo || 0, 10) || 0;
        payload.stock_campo_boscan = parseInt(payload.stock_campo_boscan || 0, 10) || 0;
        payload.stock_minimo = parseInt(payload.stock_minimo || 2, 10) || 0;
      } else if (tabla !== 'equipos_inactivos' && tabla !== 'accesorios_movilidad') {
        payload.frecuencia_dias = parseInt(payload.frecuencia_dias || getFrecuenciaDefault(tabla), 10);
      }

      if (esEdicion) {
        await updateActivo(tabla, registro.id, payload, registro, ejecutadoPor);
        toast.success('Activo actualizado correctamente');
      } else {
        const created = await createActivo(tabla, payload, ejecutadoPor);
        const cod = created.id_activo || created.id_monitor || created.id_impresora || created.id_camara || created.codigo || created.id_baja;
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
                ? 'Si cambias la Gerencia, Responsable o Sede, el movimiento se guardará automáticamente en la bitácora.'
                : 'Si dejas el código vacío, el sistema autogenerará el correlativo oficial y lo registrará en bitácora.'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {campoSerialTabla && (
              <button
                type="button"
                className="it-btn it-btn-sm it-btn-teal"
                onClick={() => setSerialScannerOpen(true)}
                title="Escanear código de barras o QR del serial con la cámara"
              >
                <ScanBarcode size={14} />
                <span>Escanear Serial</span>
              </button>
            )}
            <button type="button" className="it-btn it-btn-icon" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          <div className="it-modal-body">
            {tabla === 'equipos_computo' && (
              <div className="it-form-grid-3">
                <div className="it-field">
                  <label>ID Activo (Auto TC-PC / TC-LAP)</label>
                  <input className="it-input" value={form.id_activo || ''} onChange={(e) => setField('id_activo', e.target.value)} placeholder="TC-PC-001 / TC-LAP-001" disabled={esEdicion} />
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

                <ITAsignacionSelect
                  departamento={form.departamento}
                  responsable={form.responsable}
                  onChangeDepartamento={(v) => setField('departamento', v)}
                  onChangeResponsable={(v) => setField('responsable', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                />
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
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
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
                  <label>Teclado</label>
                  <input className="it-input" value={form.teclado || ''} onChange={(e) => setField('teclado', e.target.value)} />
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
                  <label>ID Monitor (Auto TC-MON)</label>
                  <input className="it-input" value={form.id_monitor || ''} onChange={(e) => setField('id_monitor', e.target.value)} placeholder="TC-MON-018" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <ITAsignacionSelect
                  departamento={form.departamento}
                  responsable={form.responsable}
                  onChangeDepartamento={(v) => setField('departamento', v)}
                  onChangeResponsable={(v) => setField('responsable', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                />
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
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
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
                  <label>ID Impresora (Auto TC-IMP)</label>
                  <input className="it-input" value={form.id_impresora || ''} onChange={(e) => setField('id_impresora', e.target.value)} placeholder="TC-IMP-015" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <ITAsignacionSelect
                  departamento={form.departamento}
                  responsable={form.responsable_usuario}
                  onChangeDepartamento={(v) => setField('departamento', v)}
                  onChangeResponsable={(v) => setField('responsable_usuario', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                  labelResponsable="Responsable / Usuario"
                />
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
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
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
                  <label>ID Activo (Auto TC-RED/SW/AP/STK/SRV)</label>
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
                  <label>Marca</label>
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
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
                  <label>Respaldo Mini UPS / Estado</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input className="it-input" style={{ flex: 1 }} value={form.respaldo_mini_ups || ''} onChange={(e) => setField('respaldo_mini_ups', e.target.value)} />
                    <select className="it-select" style={{ flex: 1 }} value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                      {ESTADOS_OPERATIVO.map((e) => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>
                </div>
                <div className="it-field full">
                  <label>Credenciales de Acceso (Ocultas en Ficha Técnica)</label>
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
                  <label>ID Activo (Auto TC-UPS / TC-PRT)</label>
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
                  <label>Equipo Asociado (Opcional)</label>
                  <select className="it-select" value={form.equipo_asociado_id || ''} onChange={(e) => setField('equipo_asociado_id', e.target.value)}>
                    <option value="">— Sin equipo vinculado —</option>
                    {(equipos || []).map((eq) => (
                      <option key={eq.id} value={eq.id}>{eq.id_activo} — {eq.responsable}</option>
                    ))}
                  </select>
                </div>
                <ITAsignacionSelect
                  departamento={form.departamento}
                  responsable={form.responsable_equipo}
                  onChangeDepartamento={(v) => setField('departamento', v)}
                  onChangeResponsable={(v) => setField('responsable_equipo', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                  labelResponsable="Responsable / Puesto"
                />
                <div className="it-field">
                  <label>Marca</label>
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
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
                <div className="it-field full">
                  <label>Último Mtto. / Frecuencia (días)</label>
                  <div style={{ display: 'flex', gap: 6 }}>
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

            {tabla === 'camaras_cctv' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Equipo (Auto TC-CMR / TC-HLL / TC-NVR)</label>
                  <input className="it-input" value={form.id_camara || ''} onChange={(e) => setField('id_camara', e.target.value)} disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Tipo de Equipo</label>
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
                  <label>Marca</label>
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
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
                  <label>Respaldo UPS</label>
                  <input className="it-input" value={form.respaldo_ups || ''} onChange={(e) => setField('respaldo_ups', e.target.value)} placeholder="UPS Rack" />
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_CAMARA.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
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

            {tabla === 'accesorios_movilidad' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Activo (Auto TC-CLL/PRY/TCL/MOU...)</label>
                  <input className="it-input" value={form.id_activo || ''} onChange={(e) => setField('id_activo', e.target.value)} placeholder="Autogenerado según categoría" disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Categoría *</label>
                  <select className="it-select" value={form.categoria} onChange={(e) => setField('categoria', e.target.value)}>
                    {CATEGORIAS_ACCESORIOS_MOVILIDAD.map((c) => (
                      <option key={c.sigla} value={c.sigla}>{c.sigla} — {c.label}</option>
                    ))}
                  </select>
                </div>
                <div className="it-field">
                  <label>Sucursal</label>
                  <select className="it-select" value={form.sucursal} onChange={(e) => setField('sucursal', e.target.value)}>
                    {SUCURSALES_IT.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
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
                <ITAsignacionSelect
                  departamento={form.departamento}
                  responsable={form.responsable}
                  onChangeDepartamento={(v) => setField('departamento', v)}
                  onChangeResponsable={(v) => setField('responsable', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                />
                <div className="it-field">
                  <label>Marca</label>
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                </div>
                <div className="it-field">
                  <label>Serial / IMEI</label>
                  <input className="it-input" value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Estado</label>
                  <select className="it-select" value={form.estado} onChange={(e) => setField('estado', e.target.value)}>
                    {ESTADOS_OPERATIVO.map((e) => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="it-field full">
                  <label>Detalle (Línea / Capacidad / Voltaje)</label>
                  <input className="it-input" value={form.detalle_adicional || ''} onChange={(e) => setField('detalle_adicional', e.target.value)} placeholder="Ej. 0414-0000000 / 64GB / 19.5V 65W" />
                </div>
                <div className="it-field full">
                  <label>Observaciones</label>
                  <textarea rows={2} className="it-textarea" value={form.observaciones || ''} onChange={(e) => setField('observaciones', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'stock_consumibles_it' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>Código de Lote *</label>
                  <input className="it-input" value={form.codigo || ''} onChange={(e) => setField('codigo', e.target.value.toUpperCase())} placeholder="TC-CBL-HDMI" required disabled={esEdicion} />
                </div>
                <div className="it-field">
                  <label>Sigla *</label>
                  <input className="it-input" value={form.sigla || ''} onChange={(e) => setField('sigla', e.target.value.toUpperCase())} placeholder="CBL-HDMI" required />
                </div>
                <div className="it-field full">
                  <label>Nombre del Consumible / Cable *</label>
                  <input className="it-input" value={form.nombre || ''} onChange={(e) => setField('nombre', e.target.value)} required />
                </div>
                <div className="it-field">
                  <label>Stock MCBO</label>
                  <input type="number" min={0} className="it-input" value={form.stock_mcbo ?? 0} onChange={(e) => setField('stock_mcbo', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Stock Campo Boscán</label>
                  <input type="number" min={0} className="it-input" value={form.stock_campo_boscan ?? 0} onChange={(e) => setField('stock_campo_boscan', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Stock Mínimo (Alerta)</label>
                  <input type="number" min={0} className="it-input" value={form.stock_minimo ?? 2} onChange={(e) => setField('stock_minimo', e.target.value)} />
                </div>
                <div className="it-field">
                  <label>Unidad</label>
                  <input className="it-input" value={form.unidad || 'UND'} onChange={(e) => setField('unidad', e.target.value)} />
                </div>
                <div className="it-field full">
                  <label>Descripción</label>
                  <textarea rows={2} className="it-textarea" value={form.descripcion || ''} onChange={(e) => setField('descripcion', e.target.value)} />
                </div>
              </div>
            )}

            {tabla === 'equipos_inactivos' && (
              <div className="it-form-grid">
                <div className="it-field">
                  <label>ID Baja (Auto TC-INA)</label>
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
                <ITAsignacionSelect
                  departamento={form.departamento_origen}
                  responsable={form.ultimo_responsable}
                  onChangeDepartamento={(v) => setField('departamento_origen', v)}
                  onChangeResponsable={(v) => setField('ultimo_responsable', v)}
                  directorio={directorio}
                  responsablesInventario={responsablesInventario}
                  labelDepartamento="Departamento Origen"
                  labelResponsable="Último Responsable"
                />
                <div className="it-field">
                  <label>Tipo</label>
                  <input className="it-input" value={form.tipo || ''} onChange={(e) => setField('tipo', e.target.value)} placeholder="PC, MONITOR..." />
                </div>
                <div className="it-field">
                  <label>Marca</label>
                  <ITMarcaSelect tabla={tabla} value={form.marca} onChange={(v) => setField('marca', v)} marcasExistentes={marcasExistentes} />
                </div>
                <div className="it-field">
                  <label>Modelo</label>
                  <input className="it-input" value={form.modelo || ''} onChange={(e) => setField('modelo', e.target.value)} placeholder="Modelo" />
                </div>
                <div className="it-field">
                  <label>Serial</label>
                  <input className="it-input" value={form.serial || ''} onChange={(e) => setField('serial', e.target.value)} placeholder="Serial" />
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

      <ITSerialScannerModal
        open={serialScannerOpen}
        onClose={() => setSerialScannerOpen(false)}
        onDetected={(serialLimpio) => {
          if (campoSerialTabla) setField(campoSerialTabla, serialLimpio);
        }}
      />
    </div>
  );
}
