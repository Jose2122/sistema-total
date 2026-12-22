import { supabase } from '../supabaseClient';
import * as XLSX from 'xlsx';
import { subirArchivoAVps } from './uploadService';
import { getHoyISO, sumarDiasISO, getFrecuenciaDefault, CLASIFICACIONES_IT_BASE } from '../constants/itConstants';

const TABLAS_IT = [
  'equipos_computo',
  'monitores',
  'impresoras',
  'red_infraestructura',
  'energia_ups',
  'camaras_cctv',
  'accesorios_movilidad',
  'stock_consumibles_it',
  'equipos_inactivos',
  'bitacora_movimientos',
];

function esTablaInexistente(error) {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    (error.message && /relation .* does not exist|could not find the table/i.test(error.message))
  );
}

/**
 * Obtiene todo el inventario IT (10 tablas) en paralelo.
 * Si las 2 tablas nuevas de v3 (accesorios_movilidad / stock_consumibles_it) aún no existen,
 * devuelve needsMigrationV3: true sin bloquear las tablas existentes.
 */
export async function fetchAllITData() {
  const [eqRes, monRes, impRes, redRes, upsRes, camRes, accRes, stockRes, inaRes, bitRes] = await Promise.all([
    supabase.from('equipos_computo').select('*').order('id_activo', { ascending: true }),
    supabase.from('monitores').select('*').order('id_monitor', { ascending: true }),
    supabase.from('impresoras').select('*').order('id_impresora', { ascending: true }),
    supabase.from('red_infraestructura').select('*').order('id_activo', { ascending: true }),
    supabase.from('energia_ups').select('*').order('id_activo', { ascending: true }),
    supabase.from('camaras_cctv').select('*').order('id_camara', { ascending: true }),
    supabase.from('accesorios_movilidad').select('*').order('id_activo', { ascending: true }),
    supabase.from('stock_consumibles_it').select('*').order('codigo', { ascending: true }),
    supabase.from('equipos_inactivos').select('*').order('fecha_baja', { ascending: false }),
    supabase.from('bitacora_movimientos').select('*').order('fecha', { ascending: false }).limit(500),
  ]);

  const coreErrors = [
    eqRes.error,
    monRes.error,
    impRes.error,
    redRes.error,
    upsRes.error,
    camRes.error,
    inaRes.error,
    bitRes.error,
  ].filter(Boolean);

  if (coreErrors.some(esTablaInexistente)) {
    return {
      needsMigration: true,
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
      error: coreErrors[0],
    };
  }

  if (coreErrors.length > 0) {
    throw coreErrors[0];
  }

  const v3Missing = esTablaInexistente(accRes.error) || esTablaInexistente(stockRes.error);

  const codigosConMttoReal = new Set(
    (bitRes.data || [])
      .filter((mv) => String(mv.tipo_movimiento || '').toUpperCase().includes('MANTENIMIENTO'))
      .map((mv) => String(mv.id_activo || '').trim().toUpperCase())
  );

  const equiposNormalizados = (eqRes.data || []).map((e) => {
    const tieneMtto = codigosConMttoReal.has(String(e.id_activo || '').trim().toUpperCase());
    return tieneMtto ? e : { ...e, ultimo_mtto: null, proximo_mtto: null };
  });

  return {
    needsMigration: false,
    needsMigrationV3: v3Missing,
    equipos: equiposNormalizados,
    monitores: monRes.data || [],
    impresoras: impRes.data || [],
    redInfra: redRes.data || [],
    energiaUps: upsRes.data || [],
    camaras: camRes.data || [],
    accesorios: v3Missing ? [] : accRes.data || [],
    stockConsumibles: v3Missing ? [] : stockRes.data || [],
    inactivos: inaRes.data || [],
    bitacora: bitRes.data || [],
  };
}

/**
 * Registra un evento en bitacora_movimientos.
 */
export async function registrarBitacora(payload) {
  const row = {
    fecha: payload.fecha || new Date().toISOString(),
    id_activo: payload.id_activo,
    sucursal: payload.sucursal || 'MCBO',
    tipo_movimiento: payload.tipo_movimiento || 'CENSO INICIAL',
    usuario_anterior: payload.usuario_anterior || 'INVENTARIO BASE',
    usuario_nuevo: payload.usuario_nuevo || 'SIN ASIGNAR',
    departamento: payload.departamento || 'SIN ASIGNAR',
    motivo_detalle: payload.motivo_detalle || '',
    ejecutado_por: payload.ejecutado_por || 'COORDINACIÓN IT',
  };
  const { data, error } = await supabase.from('bitacora_movimientos').insert(row).select().single();
  if (error) throw error;
  return data;
}

/**
 * Crea un activo nuevo y registra automáticamente el evento en bitácora.
 */
export async function createActivo(tabla, payload, ejecutadoPor = 'COORDINACIÓN IT') {
  const cleanPayload = { ...payload };
  ['id_activo', 'id_monitor', 'id_impresora', 'id_camara', 'id_baja'].forEach((k) => {
    if (cleanPayload[k] !== undefined && String(cleanPayload[k]).trim() === '') {
      delete cleanPayload[k];
    }
  });
  if (cleanPayload.equipo_asociado_id === '') {
    cleanPayload.equipo_asociado_id = null;
  }
  if (cleanPayload.fecha_cambio_bateria === '') {
    cleanPayload.fecha_cambio_bateria = null;
  }
  if (cleanPayload.ultimo_mtto === '') {
    cleanPayload.ultimo_mtto = null;
  }
  if (cleanPayload.proximo_mtto === '') {
    cleanPayload.proximo_mtto = null;
  }

  const { data, error } = await supabase.from(tabla).insert(cleanPayload).select().single();
  if (error) throw error;

  const codigo = data.id_activo || data.id_monitor || data.id_impresora || data.id_camara || data.id_baja;
  const responsable =
    data.responsable ||
    data.responsable_usuario ||
    data.responsable_equipo ||
    data.ubicacion_nodo ||
    data.zona_ubicacion ||
    data.ultimo_responsable ||
    'SIN ASIGNAR';
  const departamento =
    data.departamento ||
    data.departamento_origen ||
    (tabla === 'camaras_cctv' ? 'SEGURIDAD / CCTV' : 'SIN ASIGNAR');
  const tipoMov =
    tabla === 'equipos_inactivos'
      ? data.disposicion_final === 'EN TALLER'
        ? 'INGRESO A TALLER'
        : 'BAJA DEFINITIVA'
      : responsable && responsable !== 'SIN ASIGNAR'
        ? 'ENTREGA / ASIGNACIÓN'
        : 'CENSO INICIAL';

  try {
    await registrarBitacora({
      id_activo: codigo,
      sucursal: data.sucursal || 'MCBO',
      tipo_movimiento: tipoMov,
      usuario_anterior: 'INVENTARIO BASE',
      usuario_nuevo: responsable,
      departamento,
      motivo_detalle: `Alta de activo en ${tabla.replace(/_/g, ' ')}`,
      ejecutado_por: ejecutadoPor,
    });
  } catch (errBit) {
    console.warn('[itService] No se pudo registrar en bitácora:', errBit);
  }

  return data;
}

/**
 * Obtiene el directorio de personal y gerencias desde SITC para filtros de asignación.
 */
export async function fetchDirectorioPersonalIT() {
  const [perfRes, gerRes] = await Promise.all([
    supabase.from('perfiles').select('id, nombre, apellido, departamento, gerencia_id, rol, activo').eq('activo', true).order('nombre', { ascending: true }),
    supabase.from('cat_gerencias').select('id, nombre').order('nombre', { ascending: true }),
  ]);

  const gerenciasMap = new Map((gerRes.data || []).map((g) => [String(g.id), g.nombre]));
  const personas = (perfRes.data || []).map((p) => {
    const nombreCompleto = `${p.nombre || ''} ${p.apellido || ''}`.trim().toUpperCase();
    const gerencia = (p.gerencia_id && gerenciasMap.get(String(p.gerencia_id))) || p.departamento || 'SIN ASIGNAR';
    return {
      id: p.id,
      nombre: nombreCompleto,
      rol: p.rol || '',
      departamento: (p.departamento || gerencia || 'SIN ASIGNAR').toUpperCase(),
      gerencia: String(gerencia || 'SIN ASIGNAR').toUpperCase(),
    };
  }).filter((p) => p.nombre);

  const gerencias = Array.from(
    new Set([
      ...(gerRes.data || []).map((g) => String(g.nombre || '').toUpperCase()).filter(Boolean),
      ...personas.map((p) => p.departamento).filter(Boolean),
    ])
  ).sort();

  return { personas, gerencias };
}

/**
 * Actualiza un activo existente. Si cambió responsable, departamento o sucursal,
 * registra automáticamente el movimiento en bitacora_movimientos.
 */
export async function updateActivo(tabla, id, payload, registroPrevio = null, ejecutadoPor = 'COORDINACIÓN IT') {
  const cleanPayload = { ...payload };
  delete cleanPayload.id;
  delete cleanPayload.created_at;
  delete cleanPayload.updated_at;
  if (cleanPayload.equipo_asociado_id === '') {
    cleanPayload.equipo_asociado_id = null;
  }
  if (cleanPayload.fecha_cambio_bateria === '') {
    cleanPayload.fecha_cambio_bateria = null;
  }
  if (cleanPayload.ultimo_mtto === '') {
    cleanPayload.ultimo_mtto = null;
  }
  if (cleanPayload.proximo_mtto === '') {
    cleanPayload.proximo_mtto = null;
  }

  const { data, error } = await supabase.from(tabla).update(cleanPayload).eq('id', id).select().single();
  if (error) throw error;

  if (registroPrevio && tabla !== 'stock_consumibles_it') {
    const prevResp =
      registroPrevio.responsable ||
      registroPrevio.responsable_usuario ||
      registroPrevio.responsable_equipo ||
      registroPrevio.ubicacion_nodo ||
      registroPrevio.zona_ubicacion ||
      '';
    const newResp =
      data.responsable ||
      data.responsable_usuario ||
      data.responsable_equipo ||
      data.ubicacion_nodo ||
      data.zona_ubicacion ||
      '';
    const prevDpto = registroPrevio.departamento || '';
    const newDpto = data.departamento || '';
    const prevSuc = registroPrevio.sucursal || '';
    const newSuc = data.sucursal || '';

    if (prevResp !== newResp || prevDpto !== newDpto || prevSuc !== newSuc) {
      const codigo = data.id_activo || data.id_monitor || data.id_impresora || data.id_camara || data.id_baja;
      const tipoMov =
        prevSuc && newSuc && prevSuc !== newSuc
          ? 'TRASLADO DE SEDE'
          : !newResp || newResp === 'SIN ASIGNAR'
            ? 'DEVOLUCIÓN / EGRESO'
            : 'ENTREGA / ASIGNACIÓN';
      try {
        await registrarBitacora({
          id_activo: codigo,
          sucursal: newSuc || 'MCBO',
          tipo_movimiento: tipoMov,
          usuario_anterior: prevResp || 'SIN ASIGNAR',
          usuario_nuevo: newResp || 'SIN ASIGNAR',
          departamento: newDpto || 'SIN ASIGNAR',
          motivo_detalle: `Actualización de asignación / especificaciones en ${tabla.replace(/_/g, ' ')}`,
          ejecutado_por: ejecutadoPor,
        });
      } catch (errBit) {
        console.warn('[itService] No se pudo registrar cambio en bitácora:', errBit);
      }
    }
  }

  return data;
}

/**
 * Elimina un activo.
 */
export async function deleteActivo(tabla, id) {
  const { error } = await supabase.from(tabla).delete().eq('id', id);
  if (error) throw error;
  return true;
}

/**
 * Acción en 1 clic: Registrar Mantenimiento Preventivo.
 */
export async function registrarMantenimiento(tabla, activo, notas = '', ejecutadoPor = 'COORDINACIÓN IT') {
  const hoy = getHoyISO();
  const frecuencia = Number(activo.frecuencia_dias) || getFrecuenciaDefault(tabla, activo.sucursal);
  const proximo = sumarDiasISO(hoy, frecuencia);

  const { data, error } = await supabase
    .from(tabla)
    .update({ ultimo_mtto: hoy, frecuencia_dias: frecuencia, proximo_mtto: proximo })
    .eq('id', activo.id)
    .select()
    .single();
  if (error) throw error;

  const codigo =
    activo.id_activo || activo.id_monitor || activo.id_impresora || activo.id_camara || activo.codigo_activo;
  const responsable =
    activo.responsable ||
    activo.responsable_usuario ||
    activo.responsable_equipo ||
    activo.ubicacion_nodo ||
    activo.zona_ubicacion ||
    'SIN ASIGNAR';

  await registrarBitacora({
    id_activo: codigo,
    sucursal: activo.sucursal || 'MCBO',
    tipo_movimiento: 'MANTENIMIENTO PREVENTIVO',
    usuario_anterior: responsable,
    usuario_nuevo: responsable,
    departamento: activo.departamento || (tabla === 'camaras_cctv' ? 'SEGURIDAD / CCTV' : 'SIN ASIGNAR'),
    motivo_detalle: notas?.trim()
      ? `Mantenimiento preventivo ejecutado (próximo: ${proximo}). ${notas.trim()}`
      : `Mantenimiento preventivo ejecutado. Próximo programado: ${proximo} (${frecuencia} días).`,
    ejecutado_por: ejecutadoPor,
  });

  return data;
}

/**
 * Acción en 1 clic: Reasignar / Devolver Equipo de Cómputo.
 */
export async function reasignarEquipo(equipo, cambio, ejecutadoPor = 'COORDINACIÓN IT') {
  const nuevaSucursal = cambio.sucursal || equipo.sucursal;
  const nuevaFrecuencia =
    nuevaSucursal !== equipo.sucursal
      ? getFrecuenciaDefault('equipos_computo', nuevaSucursal)
      : equipo.frecuencia_dias;

  const updateData = {
    responsable: cambio.responsable,
    departamento: cambio.departamento,
    sucursal: nuevaSucursal,
    estatus: cambio.estatus,
    acta_entrega: cambio.acta_entrega,
    nro_acta: cambio.nro_acta || equipo.nro_acta || 'SIN ACTA',
    frecuencia_dias: nuevaFrecuencia,
    observaciones: cambio.observaciones !== undefined ? cambio.observaciones : equipo.observaciones,
  };

  const { data, error } = await supabase
    .from('equipos_computo')
    .update(updateData)
    .eq('id', equipo.id)
    .select()
    .single();
  if (error) throw error;

  if (cambio.sincronizarPerifericos) {
    await Promise.all([
      supabase
        .from('monitores')
        .update({
          responsable: cambio.responsable,
          departamento: cambio.departamento,
          sucursal: nuevaSucursal,
        })
        .eq('equipo_asociado_id', equipo.id),
      supabase
        .from('impresoras')
        .update({
          responsable_usuario: cambio.responsable,
          departamento: cambio.departamento,
          sucursal: nuevaSucursal,
        })
        .eq('equipo_asociado_id', equipo.id),
      supabase
        .from('energia_ups')
        .update({
          responsable_equipo: cambio.responsable,
          departamento: cambio.departamento,
          sucursal: nuevaSucursal,
        })
        .eq('equipo_asociado_id', equipo.id),
    ]);
  }

  await registrarBitacora({
    id_activo: equipo.id_activo,
    sucursal: nuevaSucursal,
    tipo_movimiento: cambio.tipo_movimiento || 'ENTREGA / ASIGNACIÓN',
    usuario_anterior: equipo.responsable || 'SIN ASIGNAR',
    usuario_nuevo: cambio.responsable || 'SIN ASIGNAR',
    departamento: cambio.departamento || equipo.departamento || 'SIN ASIGNAR',
    motivo_detalle: cambio.motivo_detalle || 'Reasignación / cambio de custodia',
    ejecutado_por: ejecutadoPor,
  });

  return data;
}

/**
 * Flujo atómico: Dar de Baja o Enviar a Taller un activo.
 */
export async function darDeBajaActivo(tabla, activo, datosBaja, ejecutadoPor = 'COORDINACIÓN IT') {
  const codigo = activo.id_activo || activo.id_monitor || activo.id_impresora || activo.id_camara;
  const responsable =
    activo.responsable ||
    activo.responsable_usuario ||
    activo.responsable_equipo ||
    activo.ubicacion_nodo ||
    activo.zona_ubicacion ||
    'SIN ASIGNAR';
  const tipo =
    tabla === 'equipos_computo'
      ? activo.tipo || 'PC'
      : tabla === 'monitores'
        ? 'MONITOR'
        : tabla === 'impresoras'
          ? 'IMPRESORA'
          : tabla === 'camaras_cctv'
            ? activo.tipo || 'CAMARA IP'
            : activo.categoria || 'RED / UPS';

  const specsDefault =
    tabla === 'equipos_computo'
      ? `${activo.procesador || ''} | ${activo.ram_gb || 0}GB ${activo.tipo_ram || ''} | ${activo.disco_gb || 0}GB ${activo.tipo_disco || ''}`
      : activo.descripcion_completa || activo.capacidad_puertos || activo.capacidad_va || activo.resolucion || 'N/A';

  const { data: bajaRow, error: errBaja } = await supabase
    .from('equipos_inactivos')
    .insert({
      fecha_baja: getHoyISO(),
      sucursal: activo.sucursal || 'MCBO',
      departamento_origen: activo.departamento || (tabla === 'camaras_cctv' ? 'SEGURIDAD / CCTV' : 'SIN ASIGNAR'),
      ultimo_responsable: responsable,
      tipo,
      marca: activo.marca || 'N/A',
      modelo: activo.modelo || activo.tamano_pulgadas || 'N/A',
      serial: activo.serial_equipo || activo.serial_monitor || activo.serial_impresora || activo.serial || 'SIN SERIAL',
      especificaciones_rescatables: datosBaja.especificaciones_rescatables || specsDefault,
      motivo_falla: datosBaja.motivo_falla || 'Falla técnica reportada',
      disposicion_final: datosBaja.disposicion_final || 'EN TALLER',
    })
    .select()
    .single();
  if (errBaja) throw errBaja;

  if (tabla === 'equipos_computo') {
    if (datosBaja.desvincularPerifericos !== false) {
      await Promise.all([
        supabase.from('monitores').update({ equipo_asociado_id: null }).eq('equipo_asociado_id', activo.id),
        supabase.from('impresoras').update({ equipo_asociado_id: null }).eq('equipo_asociado_id', activo.id),
        supabase.from('energia_ups').update({ equipo_asociado_id: null }).eq('equipo_asociado_id', activo.id),
      ]);
    }
    if (datosBaja.retirarDeActivos) {
      await supabase.from('equipos_computo').delete().eq('id', activo.id);
    } else {
      await supabase
        .from('equipos_computo')
        .update({
          estatus: 'EN REVISION',
          observaciones: `[${bajaRow.id_baja}] ${datosBaja.motivo_falla || ''}`.trim(),
        })
        .eq('id', activo.id);
    }
  } else if (datosBaja.retirarDeActivos) {
    await supabase.from(tabla).delete().eq('id', activo.id);
  } else {
    const estadoDanado = tabla === 'impresoras' || tabla === 'camaras_cctv' ? 'DAÑADA' : 'DAÑADO';
    await supabase.from(tabla).update({ estado: estadoDanado }).eq('id', activo.id);
  }

  await registrarBitacora({
    id_activo: codigo,
    sucursal: activo.sucursal || 'MCBO',
    tipo_movimiento: datosBaja.disposicion_final === 'EN TALLER' ? 'INGRESO A TALLER' : 'BAJA DEFINITIVA',
    usuario_anterior: responsable,
    usuario_nuevo: datosBaja.disposicion_final || 'EN TALLER',
    departamento: activo.departamento || (tabla === 'camaras_cctv' ? 'SEGURIDAD / CCTV' : 'SIN ASIGNAR'),
    motivo_detalle: `${datosBaja.motivo_falla || ''} (Ref: ${bajaRow.id_baja})`.trim(),
    ejecutado_por: ejecutadoPor,
  });

  return bajaRow;
}

/**
 * Ajusta el stock de un consumible/cable por sede (+ Entrada o - Salida) y deja traza en bitácora.
 */
export async function ajustarStockConsumible(
  item,
  { sucursal = 'MCBO', tipo = 'ENTRADA', cantidad = 1, motivo = '', destinatario = 'ALMACÉN IT' },
  ejecutadoPor = 'COORDINACIÓN IT'
) {
  const cant = Math.max(1, parseInt(cantidad, 10) || 1);
  const delta = tipo === 'SALIDA' ? -cant : cant;
  const col = sucursal === 'CAMPO BOSCAN' ? 'stock_campo_boscan' : 'stock_mcbo';
  const actual = Number(item[col] || 0);
  const nuevo = Math.max(0, actual + delta);

  const { data, error } = await supabase
    .from('stock_consumibles_it')
    .update({ [col]: nuevo, updated_at: new Date().toISOString() })
    .eq('id', item.id)
    .select()
    .single();
  if (error) throw error;

  try {
    await registrarBitacora({
      id_activo: item.codigo,
      sucursal,
      tipo_movimiento: tipo === 'SALIDA' ? 'ENTREGA / ASIGNACIÓN' : 'CENSO INICIAL',
      usuario_anterior: tipo === 'SALIDA' ? 'STOCK IT' : 'PROVEEDOR / INGRESO',
      usuario_nuevo: destinatario || 'STOCK IT',
      departamento: 'CONSUMIBLES / CABLES',
      motivo_detalle: `${tipo === 'SALIDA' ? 'Salida' : 'Entrada'} de ${cant} ${item.unidad || 'UND'} de ${item.nombre} (${actual} → ${nuevo}). ${motivo || ''}`.trim(),
      ejecutado_por: ejecutadoPor,
    });
  } catch (errBit) {
    console.warn('[itService] No se pudo registrar ajuste de stock en bitácora:', errBit);
  }

  return data;
}

/**
 * Sube el PDF/foto escaneada del acta firmada a la VPS y marca el acta como FIRMADA.
 */
export async function adjuntarActaFirmada(equipoId, file, idActivo, nroActa) {
  const uploaded = await subirArchivoAVps(file, {
    requisicionId: idActivo || 'ACTA-IT',
    nroFactura: nroActa || 'ACTA',
    nombreArticulo: 'Acta_Entrega_IT',
  });

  const { data, error } = await supabase
    .from('equipos_computo')
    .update({
      acta_url: uploaded.url,
      acta_entrega: 'FIRMADA',
      nro_acta: nroActa && nroActa !== 'SIN ACTA' ? nroActa : `ACTA-${idActivo}`,
    })
    .eq('id', equipoId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export function normalizarFechaExcel(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function normStr(val, fallback = 'N/A') {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim();
  return s === '' ? fallback : s;
}

function normSucursal(val) {
  const s = String(val || '').toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (s.includes('BOSCAN') || s === 'CB') return 'CAMPO BOSCAN';
  return 'MCBO';
}

function getCol(row, aliases) {
  const keys = Object.keys(row || {});
  for (const alias of aliases) {
    const target = alias.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const found = keys.find(
      (k) => k.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() === target
    );
    if (found !== undefined && row[found] !== '' && row[found] !== null && row[found] !== undefined) {
      return row[found];
    }
  }
  return undefined;
}

/**
 * Parsea un archivo .xlsx (soporta tanto hojas separadas Red_Infraestructura/Energia_UPS/Camaras_CCTV
 * como la hoja combinada legacy Red_y_Energia, dividiéndola automáticamente).
 */
export async function parseExcelInventarioIT(file) {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  const findSheet = (patterns) => {
    const name = wb.SheetNames.find((sn) => {
      const clean = sn.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return patterns.some((p) => clean.includes(p));
    });
    if (!name) return [];
    const ws = wb.Sheets[name];
    const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    const headerIdx = rawRows.findIndex((r) =>
      r.some((cell) => {
        const c = String(cell || '').toLowerCase();
        return (
          c === 'id activo' ||
          c === 'id monitor' ||
          c === 'id impresora' ||
          c === 'id camara' ||
          c === 'id cámara' ||
          c === 'id baja' ||
          c === 'id movimiento'
        );
      })
    );
    if (headerIdx === -1) return XLSX.utils.sheet_to_json(ws, { defval: '' });
    const headers = rawRows[headerIdx].map((h) => String(h || '').trim());
    return rawRows
      .slice(headerIdx + 1)
      .filter((r) => r.some((cell) => String(cell || '').trim() !== ''))
      .map((r) => {
        const obj = {};
        headers.forEach((h, i) => {
          if (h) obj[h] = r[i] ?? '';
        });
        return obj;
      });
  };

  const equipos = findSheet(['equipos_computo', 'equipos computo', 'computo'])
    .filter((r) => getCol(r, ['ID Activo', 'id_activo']))
    .map((r) => {
      const sucursal = normSucursal(getCol(r, ['Sucursal', 'sucursal']));
      const tipoRaw = String(getCol(r, ['Tipo', 'tipo']) || 'PC').toUpperCase();
      const tipo = tipoRaw.includes('LAP') || tipoRaw.includes('LAB') ? 'LAPTOP' : tipoRaw.includes('PEND') ? 'PENDIENTE' : 'PC';
      const estatusRaw = String(getCol(r, ['Estatus', 'estatus']) || 'USADO').toUpperCase();
      const estatus = ['NUEVO', 'USADO', 'DISPONIBLE', 'PENDIENTE', 'EN REVISION'].includes(estatusRaw)
        ? estatusRaw
        : estatusRaw.includes('NUEV')
          ? 'NUEVO'
          : 'USADO';
      const actaRaw = String(getCol(r, ['Acta Entrega', 'acta_entrega']) || 'PENDIENTE').toUpperCase();
      const acta_entrega = ['FIRMADA', 'PENDIENTE', 'DEVUELTA', 'N/A'].includes(actaRaw) ? actaRaw : 'PENDIENTE';
      const ramTipoRaw = String(getCol(r, ['Tipo RAM', 'tipo_ram']) || 'N/A').toUpperCase();
      const tipo_ram = ['DDR3', 'DDR4', 'DDR5', 'N/A'].includes(ramTipoRaw) ? ramTipoRaw : 'N/A';
      const discoTipoRaw = String(getCol(r, ['Tipo Disco', 'tipo_disco']) || 'N/A').toUpperCase();
      const tipo_disco = discoTipoRaw.includes('NVME') ? 'NVMe' : ['SSD', 'HDD', 'N/A'].includes(discoTipoRaw) ? discoTipoRaw : 'N/A';
      const batRaw = String(getCol(r, ['Estado Batería', 'Estado Bateria', 'estado_bateria']) || 'N/A (ESCRITORIO)').toUpperCase();
      const estado_bateria = ['OPERATIVA', 'REGULAR', 'DAÑADA', 'PENDIENTE', 'N/A (ESCRITORIO)'].includes(batRaw)
        ? batRaw
        : batRaw.includes('BUEN')
          ? 'OPERATIVA'
          : 'N/A (ESCRITORIO)';

      return {
        id_activo: normStr(getCol(r, ['ID Activo', 'id_activo'])),
        fecha_registro: normalizarFechaExcel(getCol(r, ['Fecha Registro', 'fecha_registro'])) || getHoyISO(),
        sucursal,
        departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'SIN ASIGNAR'),
        responsable: normStr(getCol(r, ['Responsable', 'responsable']), 'SIN ASIGNAR'),
        hostname: normStr(getCol(r, ['Hostname', 'hostname']), 'SIN HOSTNAME'),
        tipo,
        marca: normStr(getCol(r, ['Marca', 'marca'])),
        modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
        serial_equipo: normStr(getCol(r, ['Serial Equipo', 'serial_equipo']), 'SIN SERIAL / OEM'),
        estatus,
        acta_entrega,
        nro_acta: normStr(getCol(r, ['Nro. Acta', 'nro_acta']), 'SIN ACTA'),
        tarjeta_madre: normStr(getCol(r, ['Tarjeta Madre', 'tarjeta_madre'])),
        procesador: normStr(getCol(r, ['Procesador', 'procesador'])),
        ram_gb: parseInt(getCol(r, ['RAM (GB)', 'ram_gb']) || 0, 10) || 0,
        tipo_ram,
        detalle_ram_seriales: normStr(getCol(r, ['Detalle RAM / Seriales', 'detalle_ram_seriales'])),
        disco_gb: parseInt(getCol(r, ['Disco (GB)', 'disco_gb']) || 0, 10) || 0,
        tipo_disco,
        detalle_disco_serial: normStr(getCol(r, ['Detalle Disco / Serial', 'detalle_disco_serial'])),
        sistema_operativo: normStr(getCol(r, ['Sistema Operativo', 'sistema_operativo'])),
        mac_ethernet: normStr(getCol(r, ['MAC Ethernet', 'mac_ethernet'])),
        mac_wifi: normStr(getCol(r, ['MAC Wi-Fi', 'mac_wifi'])),
        estado_bateria,
        teclado: normStr(getCol(r, ['Teclado', 'teclado'])),
        mouse: normStr(getCol(r, ['Mouse', 'mouse'])),
        ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
        frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || (sucursal === 'CAMPO BOSCAN' ? 120 : 180),
        observaciones: normStr(getCol(r, ['Observaciones', 'observaciones']), ''),
      };
    });

  const monitores = findSheet(['monitores'])
    .filter((r) => getCol(r, ['ID Monitor', 'id_monitor']))
    .map((r) => ({
      id_monitor: normStr(getCol(r, ['ID Monitor', 'id_monitor'])),
      sucursal: normSucursal(getCol(r, ['Sucursal', 'sucursal'])),
      departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'SIN ASIGNAR'),
      responsable: normStr(getCol(r, ['Responsable', 'responsable']), 'SIN ASIGNAR'),
      _id_equipo_codigo: normStr(getCol(r, ['ID Equipo Asociado', 'id_equipo_asociado']), ''),
      marca: normStr(getCol(r, ['Marca', 'marca'])),
      tamano_pulgadas: normStr(getCol(r, ['Tamaño', 'Tamano', 'tamano_pulgadas'])),
      serial_monitor: normStr(getCol(r, ['Serial Monitor', 'serial_monitor']), 'SIN SERIAL'),
      descripcion_completa: normStr(getCol(r, ['Descripción Completa', 'Descripcion Completa', 'descripcion_completa']), ''),
      ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
      frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || 365,
      estado: ['OPERATIVO', 'CON DETALLE', 'DAÑADO'].includes(String(getCol(r, ['Estado', 'estado']) || '').toUpperCase())
        ? String(getCol(r, ['Estado', 'estado'])).toUpperCase()
        : 'OPERATIVO',
    }));

  const impresoras = findSheet(['impresoras'])
    .filter((r) => getCol(r, ['ID Impresora', 'id_impresora']))
    .map((r) => {
      const conRaw = String(getCol(r, ['Conexión', 'Conexion', 'conexion']) || 'USB').toUpperCase();
      const validCon = ['USB', 'WI-FI', 'ETHERNET', 'USB / WI-FI', 'USB / WI-FI / ETHERNET', 'N/A'];
      const estRaw = String(getCol(r, ['Estado', 'estado']) || 'OPERATIVA').toUpperCase();
      return {
        id_impresora: normStr(getCol(r, ['ID Impresora', 'id_impresora'])),
        sucursal: normSucursal(getCol(r, ['Sucursal', 'sucursal'])),
        departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'SIN ASIGNAR'),
        responsable_usuario: normStr(getCol(r, ['Responsable / Usuario', 'responsable_usuario']), 'SIN ASIGNAR'),
        _id_equipo_codigo: normStr(getCol(r, ['ID Equipo Asociado', 'id_equipo_asociado']), ''),
        marca: normStr(getCol(r, ['Marca', 'marca'])),
        modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
        serial_impresora: normStr(getCol(r, ['Serial Impresora', 'serial_impresora']), 'SIN SERIAL'),
        conexion: validCon.includes(conRaw) ? conRaw : 'USB',
        descripcion_completa: normStr(getCol(r, ['Descripción Completa', 'Descripcion Completa', 'descripcion_completa']), ''),
        ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
        frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || 90,
        estado: ['OPERATIVA', 'EN REVISION', 'DAÑADA'].includes(estRaw) ? estRaw : 'OPERATIVA',
      };
    });

  // Red Infraestructura y Energía UPS (soporta hojas separadas o la combinada legacy Red_y_Energia)
  const redRowsRaw = findSheet(['red_infraestructura', 'red infraestructura']);
  const upsRowsRaw = findSheet(['energia_ups', 'energia ups', 'ups']);
  const legacyRedUps = redRowsRaw.length === 0 && upsRowsRaw.length === 0 ? findSheet(['red_y_energia', 'red y energia']) : [];

  const validRedCat = ['ROUTER', 'SWITCH', 'STARLINK', 'ACCESS POINT', 'ANTENA / ENLACE', 'FIREWALL'];
  const validUpsCat = ['UPS / RESPALDO', 'MINI UPS', 'REGULADOR', 'INVERSOR / BATERIA'];

  const mapRed = (r) => {
    const catRaw = String(getCol(r, ['Categoría', 'Categoria', 'categoria']) || 'ROUTER').toUpperCase();
    return {
      id_activo: normStr(getCol(r, ['ID Activo', 'id_activo'])),
      fecha_registro: normalizarFechaExcel(getCol(r, ['Fecha Registro', 'fecha_registro'])) || getHoyISO(),
      sucursal: normSucursal(getCol(r, ['Sucursal', 'sucursal'])),
      categoria: validRedCat.includes(catRaw) ? catRaw : 'ROUTER',
      departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'INFRAESTRUCTURA / RED'),
      ubicacion_nodo: normStr(getCol(r, ['Ubicación / Nodo', 'Responsable / Equipo', 'ubicacion_nodo']), 'NODO PRINCIPAL'),
      marca: normStr(getCol(r, ['Marca', 'marca'])),
      modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
      ip_gestion: normStr(getCol(r, ['IP Gestión', 'ip_gestion'])),
      capacidad_puertos: normStr(getCol(r, ['Capacidad / Puertos', 'capacidad_puertos'])),
      serial: normStr(getCol(r, ['Serial', 'serial']), 'SIN SERIAL'),
      ssid_red: normStr(getCol(r, ['SSID / Red', 'ssid_red'])),
      respaldo_mini_ups: normStr(getCol(r, ['Respaldo / Mini UPS', 'respaldo_mini_ups'])),
      credenciales_acceso: normStr(getCol(r, ['Credenciales', 'Contraseña / Notas', 'credenciales_acceso']), ''),
      ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
      frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || 180,
      notas_tecnicas: normStr(getCol(r, ['Notas Técnicas', 'notas_tecnicas']), ''),
      estado: ['OPERATIVO', 'CON DETALLE', 'DAÑADO'].includes(String(getCol(r, ['Estado', 'estado']) || '').toUpperCase())
        ? String(getCol(r, ['Estado', 'estado'])).toUpperCase()
        : 'OPERATIVO',
    };
  };

  const mapUps = (r) => {
    const catRaw = String(getCol(r, ['Categoría', 'Categoria', 'categoria']) || 'UPS / RESPALDO').toUpperCase();
    return {
      id_activo: normStr(getCol(r, ['ID Activo', 'id_activo'])),
      fecha_registro: normalizarFechaExcel(getCol(r, ['Fecha Registro', 'fecha_registro'])) || getHoyISO(),
      sucursal: normSucursal(getCol(r, ['Sucursal', 'sucursal'])),
      categoria: validUpsCat.includes(catRaw) ? catRaw : 'UPS / RESPALDO',
      departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'SIN ASIGNAR'),
      responsable_equipo: normStr(getCol(r, ['Responsable / Equipo', 'responsable_equipo']), 'SIN ASIGNAR'),
      _id_equipo_codigo: normStr(getCol(r, ['ID Equipo Asociado', 'id_equipo_asociado']), ''),
      marca: normStr(getCol(r, ['Marca', 'marca'])),
      modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
      capacidad_va: normStr(getCol(r, ['Capacidad VA / Watts', 'Capacidad / Puertos', 'capacidad_va'])),
      nro_tomas: normStr(getCol(r, ['Nro. Tomas', 'nro_tomas'])),
      serial: normStr(getCol(r, ['Serial', 'serial']), 'SIN SERIAL'),
      fecha_cambio_bateria: normalizarFechaExcel(getCol(r, ['Fecha Cambio Batería', 'fecha_cambio_bateria'])) || null,
      ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
      frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || 180,
      notas_tecnicas: normStr(getCol(r, ['Notas Técnicas', 'Contraseña / Notas', 'notas_tecnicas']), ''),
      estado: ['OPERATIVO', 'CON DETALLE', 'DAÑADO'].includes(String(getCol(r, ['Estado', 'estado']) || '').toUpperCase())
        ? String(getCol(r, ['Estado', 'estado'])).toUpperCase()
        : 'OPERATIVO',
    };
  };

  const redInfra = [
    ...redRowsRaw.filter((r) => getCol(r, ['ID Activo', 'id_activo'])).map(mapRed),
    ...legacyRedUps
      .filter((r) => {
        const id = String(getCol(r, ['ID Activo', 'id_activo']) || '').toUpperCase();
        const cat = String(getCol(r, ['Categoría', 'Categoria', 'categoria']) || '').toUpperCase();
        return id && !id.startsWith('TC-UPS') && !cat.includes('UPS');
      })
      .map(mapRed),
  ];

  const energiaUps = [
    ...upsRowsRaw.filter((r) => getCol(r, ['ID Activo', 'id_activo'])).map(mapUps),
    ...legacyRedUps
      .filter((r) => {
        const id = String(getCol(r, ['ID Activo', 'id_activo']) || '').toUpperCase();
        const cat = String(getCol(r, ['Categoría', 'Categoria', 'categoria']) || '').toUpperCase();
        return id && (id.startsWith('TC-UPS') || cat.includes('UPS'));
      })
      .map(mapUps),
  ];

  const camaras = findSheet(['camaras_cctv', 'camaras', 'cctv'])
    .filter((r) => getCol(r, ['ID Cámara', 'ID Camara', 'id_camara']))
    .map((r) => {
      const sucursal = normSucursal(getCol(r, ['Sucursal', 'sucursal']));
      const tipoRaw = String(getCol(r, ['Tipo', 'tipo']) || 'CAMARA IP').toUpperCase();
      const validTipos = ['CAMARA IP', 'CAMARA ANALOGICA', 'PTZ', 'DOMO', 'BULLET', 'DVR / NVR', 'DISCO CCTV'];
      const estRaw = String(getCol(r, ['Estado', 'estado']) || 'OPERATIVA').toUpperCase();
      return {
        id_camara: normStr(getCol(r, ['ID Cámara', 'ID Camara', 'id_camara'])),
        fecha_registro: normalizarFechaExcel(getCol(r, ['Fecha Registro', 'fecha_registro'])) || getHoyISO(),
        sucursal,
        zona_ubicacion: normStr(getCol(r, ['Zona / Ubicación', 'Zona', 'zona_ubicacion']), 'AREA GENERAL'),
        tipo: validTipos.includes(tipoRaw) ? tipoRaw : 'CAMARA IP',
        marca: normStr(getCol(r, ['Marca', 'marca'])),
        modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
        serial: normStr(getCol(r, ['Serial', 'serial']), 'SIN SERIAL'),
        ip_o_canal: normStr(getCol(r, ['IP / Canal', 'ip_o_canal'])),
        dvr_nvr_asociado: normStr(getCol(r, ['DVR / NVR Asociado', 'dvr_nvr_asociado'])),
        resolucion: normStr(getCol(r, ['Resolución', 'Resolucion', 'resolucion']), '2MP'),
        vision_nocturna: String(getCol(r, ['Visión Nocturna', 'vision_nocturna']) ?? 'SI').toUpperCase() !== 'NO',
        respaldo_ups: normStr(getCol(r, ['Respaldo UPS', 'respaldo_ups'])),
        credenciales_acceso: normStr(getCol(r, ['Credenciales', 'credenciales_acceso']), ''),
        ultimo_mtto: normalizarFechaExcel(getCol(r, ['Último Mtto.', 'Ultimo Mtto.', 'ultimo_mtto'])) || getHoyISO(),
        frecuencia_dias: parseInt(getCol(r, ['Frecuencia (Días)', 'frecuencia_dias']), 10) || (sucursal === 'CAMPO BOSCAN' ? 120 : 180),
        observaciones: normStr(getCol(r, ['Observaciones', 'observaciones']), ''),
        estado: ['OPERATIVA', 'SIN SEÑAL', 'EN REVISION', 'DAÑADA'].includes(estRaw) ? estRaw : 'OPERATIVA',
      };
    });

  const inactivos = findSheet(['equipos_inactivos', 'inactivos'])
    .filter((r) => getCol(r, ['ID Baja', 'id_baja']))
    .map((r) => ({
      id_baja: normStr(getCol(r, ['ID Baja', 'id_baja'])),
      fecha_baja: normalizarFechaExcel(getCol(r, ['Fecha', 'Fecha Baja', 'fecha_baja'])) || getHoyISO(),
      sucursal: normSucursal(getCol(r, ['Sucursal', 'sucursal'])),
      departamento_origen: normStr(getCol(r, ['Dpto.', 'Departamento Origen', 'departamento_origen']), 'SIN ASIGNAR'),
      ultimo_responsable: normStr(getCol(r, ['Persona', 'Último Responsable', 'ultimo_responsable']), 'SIN ASIGNAR'),
      tipo: normStr(getCol(r, ['Tipo', 'tipo']), 'PC'),
      marca: normStr(getCol(r, ['Marca', 'marca'])),
      modelo: normStr(getCol(r, ['Modelo', 'modelo'])),
      serial: normStr(getCol(r, ['Serial', 'serial']), 'SIN SERIAL'),
      especificaciones_rescatables: normStr(
        getCol(r, ['Especificaciones Rescatables', 'especificaciones_rescatables']) ||
          [getCol(r, ['Procesador']), getCol(r, ['RAM']), getCol(r, ['Disco Duro'])].filter(Boolean).join(' | '),
        'N/A'
      ),
      motivo_falla: normStr(getCol(r, ['Motivo', 'Motivo Falla', 'motivo_falla']), ''),
      disposicion_final: ['EN TALLER', 'DESINCORPORADO', 'REPUESTOS'].includes(
        String(getCol(r, ['Disposición Final', 'disposicion_final']) || '').toUpperCase()
      )
        ? String(getCol(r, ['Disposición Final', 'disposicion_final'])).toUpperCase()
        : 'EN TALLER',
    }));

  const bitacora = findSheet(['bitacora_movimientos', 'bitacora'])
    .filter((r) => getCol(r, ['ID Movimiento', 'id_movimiento']))
    .map((r) => ({
      id_movimiento: normStr(getCol(r, ['ID Movimiento', 'id_movimiento'])),
      fecha: normalizarFechaExcel(getCol(r, ['Fecha', 'fecha'])) || new Date().toISOString(),
      id_activo: normStr(getCol(r, ['ID Activo', 'id_activo'])),
      sucursal: normStr(getCol(r, ['Sucursal', 'sucursal']), 'MCBO'),
      tipo_movimiento: normStr(getCol(r, ['Tipo Movimiento', 'tipo_movimiento']), 'CENSO INICIAL'),
      usuario_anterior: normStr(getCol(r, ['Usuario Anterior', 'usuario_anterior']), 'INVENTARIO BASE'),
      usuario_nuevo: normStr(getCol(r, ['Usuario Nuevo', 'usuario_nuevo']), 'SIN ASIGNAR'),
      departamento: normStr(getCol(r, ['Departamento', 'departamento']), 'SIN ASIGNAR'),
      motivo_detalle: normStr(getCol(r, ['Motivo / Detalle', 'motivo_detalle']), ''),
      ejecutado_por: normStr(getCol(r, ['Ejecutado Por', 'ejecutado_por']), 'COORDINACIÓN IT'),
    }));

  return { equipos, monitores, impresoras, redInfra, energiaUps, camaras, inactivos, bitacora };
}

/**
 * Importa lotes parseados a Supabase sin duplicar códigos existentes.
 */
export async function importarLoteIT(parsed) {
  const resumen = {
    equipos: 0,
    monitores: 0,
    impresoras: 0,
    redInfra: 0,
    energiaUps: 0,
    camaras: 0,
    inactivos: 0,
    bitacora: 0,
  };

  if (parsed.equipos?.length) {
    const { data, error } = await supabase
      .from('equipos_computo')
      .upsert(parsed.equipos, { onConflict: 'id_activo', ignoreDuplicates: true })
      .select('id, id_activo');
    if (error) throw error;
    resumen.equipos = data?.length || 0;
  }

  const { data: todosEq } = await supabase.from('equipos_computo').select('id, id_activo');
  const eqMap = new Map((todosEq || []).map((e) => [e.id_activo, e.id]));

  if (parsed.monitores?.length) {
    const rows = parsed.monitores.map(({ _id_equipo_codigo, ...rest }) => ({
      ...rest,
      equipo_asociado_id: _id_equipo_codigo && eqMap.has(_id_equipo_codigo) ? eqMap.get(_id_equipo_codigo) : null,
    }));
    const { data, error } = await supabase
      .from('monitores')
      .upsert(rows, { onConflict: 'id_monitor', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.monitores = data?.length || 0;
  }

  if (parsed.impresoras?.length) {
    const rows = parsed.impresoras.map(({ _id_equipo_codigo, ...rest }) => ({
      ...rest,
      equipo_asociado_id: _id_equipo_codigo && eqMap.has(_id_equipo_codigo) ? eqMap.get(_id_equipo_codigo) : null,
    }));
    const { data, error } = await supabase
      .from('impresoras')
      .upsert(rows, { onConflict: 'id_impresora', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.impresoras = data?.length || 0;
  }

  if (parsed.redInfra?.length) {
    const { data, error } = await supabase
      .from('red_infraestructura')
      .upsert(parsed.redInfra, { onConflict: 'id_activo', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.redInfra = data?.length || 0;
  }

  if (parsed.energiaUps?.length) {
    const rows = parsed.energiaUps.map(({ _id_equipo_codigo, ...rest }) => ({
      ...rest,
      equipo_asociado_id: _id_equipo_codigo && eqMap.has(_id_equipo_codigo) ? eqMap.get(_id_equipo_codigo) : null,
    }));
    const { data, error } = await supabase
      .from('energia_ups')
      .upsert(rows, { onConflict: 'id_activo', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.energiaUps = data?.length || 0;
  }

  if (parsed.camaras?.length) {
    const { data, error } = await supabase
      .from('camaras_cctv')
      .upsert(parsed.camaras, { onConflict: 'id_camara', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.camaras = data?.length || 0;
  }

  if (parsed.inactivos?.length) {
    const { data, error } = await supabase
      .from('equipos_inactivos')
      .upsert(parsed.inactivos, { onConflict: 'id_baja', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.inactivos = data?.length || 0;
  }

  if (parsed.bitacora?.length) {
    const { data, error } = await supabase
      .from('bitacora_movimientos')
      .upsert(parsed.bitacora, { onConflict: 'id_movimiento', ignoreDuplicates: true })
      .select('id');
    if (error) throw error;
    resumen.bitacora = data?.length || 0;
  }

  return resumen;
}

/**
 * Exporta el inventario completo (8 hojas) a un archivo Excel .xlsx.
 */
export function exportarInventarioITExcel({
  equipos,
  monitores,
  impresoras,
  redInfra,
  energiaUps,
  camaras,
  accesorios,
  stockConsumibles,
  inactivos,
  bitacora,
}) {
  const eqById = new Map((equipos || []).map((e) => [e.id, e.id_activo]));
  const wb = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (equipos || []).map((e) => ({
        'ID Activo': e.id_activo,
        'Fecha Registro': e.fecha_registro,
        Sucursal: e.sucursal,
        Departamento: e.departamento,
        Responsable: e.responsable,
        Hostname: e.hostname,
        Tipo: e.tipo,
        Marca: e.marca,
        Modelo: e.modelo,
        'Serial Equipo': e.serial_equipo,
        Estatus: e.estatus,
        'Acta Entrega': e.acta_entrega,
        'Nro. Acta': e.nro_acta,
        Procesador: e.procesador,
        'RAM (GB)': e.ram_gb,
        'Tipo RAM': e.tipo_ram,
        'Disco (GB)': e.disco_gb,
        'Tipo Disco': e.tipo_disco,
        'Sistema Operativo': e.sistema_operativo,
        'MAC Ethernet': e.mac_ethernet,
        'MAC Wi-Fi': e.mac_wifi,
        'Estado Batería': e.estado_bateria,
        'Último Mtto.': e.ultimo_mtto,
        'Frecuencia (Días)': e.frecuencia_dias,
        'Próximo Mtto.': e.proximo_mtto,
        Observaciones: e.observaciones || '',
      }))
    ),
    'Equipos_Computo'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (monitores || []).map((m) => ({
        'ID Monitor': m.id_monitor,
        Sucursal: m.sucursal,
        Departamento: m.departamento,
        Responsable: m.responsable,
        'ID Equipo Asociado': eqById.get(m.equipo_asociado_id) || 'N/A',
        Marca: m.marca,
        Tamaño: m.tamano_pulgadas,
        'Serial Monitor': m.serial_monitor,
        'Último Mtto.': m.ultimo_mtto,
        'Próximo Mtto.': m.proximo_mtto,
        Estado: m.estado,
      }))
    ),
    'Monitores'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (impresoras || []).map((i) => ({
        'ID Impresora': i.id_impresora,
        Sucursal: i.sucursal,
        Departamento: i.departamento,
        'Responsable / Usuario': i.responsable_usuario,
        'ID Equipo Asociado': eqById.get(i.equipo_asociado_id) || 'N/A',
        Marca: i.marca,
        Modelo: i.modelo,
        'Serial Impresora': i.serial_impresora,
        Conexión: i.conexion,
        'Último Mtto.': i.ultimo_mtto,
        'Próximo Mtto.': i.proximo_mtto,
        Estado: i.estado,
      }))
    ),
    'Impresoras'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (redInfra || []).map((r) => ({
        'ID Activo': r.id_activo,
        Sucursal: r.sucursal,
        Categoría: r.categoria,
        Departamento: r.departamento,
        'Ubicación / Nodo': r.ubicacion_nodo,
        Marca: r.marca,
        Modelo: r.modelo,
        'IP Gestión': r.ip_gestion,
        'Capacidad / Puertos': r.capacidad_puertos,
        Serial: r.serial,
        'SSID / Red': r.ssid_red,
        'Respaldo / Mini UPS': r.respaldo_mini_ups,
        'Último Mtto.': r.ultimo_mtto,
        'Próximo Mtto.': r.proximo_mtto,
        Estado: r.estado,
      }))
    ),
    'Red_Infraestructura'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (energiaUps || []).map((u) => ({
        'ID Activo': u.id_activo,
        Sucursal: u.sucursal,
        Categoría: u.categoria,
        Departamento: u.departamento,
        'Responsable / Equipo': u.responsable_equipo,
        'ID Equipo Asociado': eqById.get(u.equipo_asociado_id) || 'N/A',
        Marca: u.marca,
        Modelo: u.modelo,
        'Capacidad VA / Watts': u.capacidad_va,
        'Nro. Tomas': u.nro_tomas,
        Serial: u.serial,
        'Fecha Cambio Batería': u.fecha_cambio_bateria || '',
        'Último Mtto.': u.ultimo_mtto,
        'Próximo Mtto.': u.proximo_mtto,
        Estado: u.estado,
      }))
    ),
    'Energia_UPS'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (camaras || []).map((c) => ({
        'ID Cámara': c.id_camara,
        Sucursal: c.sucursal,
        'Zona / Ubicación': c.zona_ubicacion,
        Tipo: c.tipo,
        Marca: c.marca,
        Modelo: c.modelo,
        Serial: c.serial,
        'IP / Canal': c.ip_o_canal,
        'DVR / NVR Asociado': c.dvr_nvr_asociado,
        Resolución: c.resolucion,
        'Visión Nocturna': c.vision_nocturna ? 'SI' : 'NO',
        'Respaldo UPS': c.respaldo_ups,
        'Último Mtto.': c.ultimo_mtto,
        'Próximo Mtto.': c.proximo_mtto,
        Estado: c.estado,
      }))
    ),
    'Camaras_CCTV'
  );

  if (accesorios?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        accesorios.map((a) => ({
          'ID Activo': a.id_activo,
          'Fecha Registro': a.fecha_registro,
          Sucursal: a.sucursal,
          Categoría: a.categoria,
          Departamento: a.departamento,
          Responsable: a.responsable,
          'ID Equipo Asociado': eqById.get(a.equipo_asociado_id) || 'N/A',
          Marca: a.marca,
          Modelo: a.modelo,
          Serial: a.serial,
          'Detalle Adicional': a.detalle_adicional || '',
          Estado: a.estado,
        }))
      ),
      'Movilidad_y_Accesorios'
    );
  }

  if (stockConsumibles?.length) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        stockConsumibles.map((s) => ({
          Código: s.codigo,
          Sigla: s.sigla,
          Descripción: s.nombre,
          'Stock MCBO': s.stock_mcbo,
          'Stock Campo Boscán': s.stock_campo_boscan,
          'Stock Total': (s.stock_mcbo || 0) + (s.stock_campo_boscan || 0),
          'Stock Mínimo': s.stock_minimo,
          Unidad: s.unidad,
        }))
      ),
      'Stock_Consumibles'
    );
  }

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (inactivos || []).map((b) => ({
        'ID Baja': b.id_baja,
        'Fecha Baja': b.fecha_baja,
        Sucursal: b.sucursal,
        'Departamento Origen': b.departamento_origen,
        'Último Responsable': b.ultimo_responsable,
        Tipo: b.tipo,
        Marca: b.marca,
        Modelo: b.modelo,
        Serial: b.serial,
        'Motivo Falla': b.motivo_falla || '',
        'Disposición Final': b.disposicion_final,
      }))
    ),
    'Equipos_Inactivos'
  );

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      (bitacora || []).map((mv) => ({
        'ID Movimiento': mv.id_movimiento,
        Fecha: String(mv.fecha || '').slice(0, 10),
        'ID Activo': mv.id_activo,
        Sucursal: mv.sucursal,
        'Tipo Movimiento': mv.tipo_movimiento,
        'Usuario Anterior': mv.usuario_anterior,
        'Usuario Nuevo': mv.usuario_nuevo,
        Departamento: mv.departamento,
        'Motivo / Detalle': mv.motivo_detalle || '',
        'Ejecutado Por': mv.ejecutado_por,
      }))
    ),
    'Bitacora_Movimientos'
  );

  XLSX.writeFile(wb, `Inventario_IT_TotalClean_${getHoyISO()}.xlsx`);
}

const CLASIF_LOCAL_KEY = 'sitc_it_clasificaciones_custom';

function leerClasifLocal() {
  try {
    const raw = localStorage.getItem(CLASIF_LOCAL_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

/**
 * Obtiene las clasificaciones vigentes (desde Supabase clasificaciones_it, o fallback base + localStorage).
 */
export async function fetchClasificacionesIT() {
  const { data, error } = await supabase
    .from('clasificaciones_it')
    .select('*')
    .eq('activa', true)
    .order('es_base', { ascending: false })
    .order('created_at', { ascending: true });

  if (error && esTablaInexistente(error)) {
    const custom = leerClasifLocal();
    return {
      source: 'local',
      items: [
        ...CLASIFICACIONES_IT_BASE.map((c, idx) => ({ ...c, id: `base-${idx}` })),
        ...custom,
      ],
    };
  }
  if (error) throw error;
  return { source: 'supabase', items: data || [] };
}

/**
 * Crea una nueva clasificación vigente en Supabase (o localStorage si la tabla aún no existe).
 * Si tipo_control === 'STOCK', también la crea en stock_consumibles_it si la tabla existe.
 */
export async function createClasificacionIT(payload) {
  const sigla = String(payload.sigla || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').trim();
  const tipoControl = payload.tipo_control === 'STOCK' ? 'STOCK' : 'INDIVIDUAL';
  const formato =
    payload.formato_codigo?.trim() ||
    (tipoControl === 'STOCK' ? `TC-${sigla}` : `TC-${sigla}-###`);
  const ejemplo =
    payload.ejemplo_o_control?.trim() ||
    (tipoControl === 'STOCK' ? 'Control por Lote / Stock' : `TC-${sigla}-001`);
  const tablaDestino =
    payload.tabla_destino ||
    (tipoControl === 'STOCK' ? 'stock_consumibles_it' : 'accesorios_movilidad');

  const row = {
    grupo: payload.grupo || 'Movilidad y Periféricos',
    nombre: String(payload.nombre || '').trim(),
    sigla,
    formato_codigo: formato,
    ejemplo_o_control: ejemplo,
    tipo_control: tipoControl,
    tabla_destino: tablaDestino,
    glosario: String(payload.glosario || '').trim(),
    es_base: false,
    activa: true,
  };

  const { data, error } = await supabase.from('clasificaciones_it').insert(row).select().single();

  let savedRow = data;
  if (error && esTablaInexistente(error)) {
    const custom = leerClasifLocal();
    if (custom.some((c) => c.sigla === sigla) || CLASIFICACIONES_IT_BASE.some((c) => c.sigla === sigla)) {
      throw new Error(`Ya existe una clasificación con la sigla "${sigla}".`);
    }
    savedRow = { ...row, id: `local-${Date.now()}` };
    localStorage.setItem(CLASIF_LOCAL_KEY, JSON.stringify([...custom, savedRow]));
  } else if (error) {
    throw error;
  }

  // Si es Control por Lote / Stock, darlo de alta automáticamente en stock_consumibles_it
  if (tipoControl === 'STOCK') {
    try {
      await supabase
        .from('stock_consumibles_it')
        .upsert(
          {
            codigo: formato,
            sigla,
            nombre: row.nombre,
            descripcion: row.glosario,
            stock_mcbo: 0,
            stock_campo_boscan: 0,
            stock_minimo: 2,
            unidad: 'UND',
          },
          { onConflict: 'codigo', ignoreDuplicates: true }
        );
    } catch {
      // ignorar si stock_consumibles_it aún no fue migrada
    }
  }

  return savedRow;
}

/**
 * Elimina una clasificación personalizada (no permite borrar las base).
 */
export async function deleteClasificacionIT(item) {
  if (item.es_base) throw new Error('Las clasificaciones base del sistema no se pueden eliminar.');
  if (String(item.id || '').startsWith('local-')) {
    const next = leerClasifLocal().filter((c) => c.id !== item.id);
    localStorage.setItem(CLASIF_LOCAL_KEY, JSON.stringify(next));
    return true;
  }
  const { error } = await supabase.from('clasificaciones_it').delete().eq('id', item.id);
  if (error) throw error;
  return true;
}

export function exportarClasificacionesITExcel(clasificaciones = [], conteoPorSigla = {}) {
  const wb = XLSX.utils.book_new();
  const rows = (clasificaciones || []).map((c) => ({
    Grupo: c.grupo || '',
    Clasificación: c.nombre || '',
    Sigla: c.sigla || '',
    'Formato / Código': c.formato_codigo || '',
    'Ejemplo / Control': c.ejemplo_o_control || '',
    'Tipo Control': c.tipo_control === 'STOCK' ? 'Control por Lote / Stock' : 'Activo Individual',
    'Glosario (Qué contempla)': c.glosario || '',
    'Cantidad Actual': conteoPorSigla[String(c.sigla || '').toUpperCase()] ?? 0,
    Origen: c.es_base ? 'Estándar Corporativo' : 'Personalizada',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 28 },
    { wch: 34 },
    { wch: 12 },
    { wch: 18 },
    { wch: 24 },
    { wch: 22 },
    { wch: 56 },
    { wch: 16 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Clasificaciones_Glosario');
  XLSX.writeFile(wb, `Clasificaciones_Glosario_IT_TotalClean_${getHoyISO()}.xlsx`);
}

const IT_SUBMODULOS_ESTADO_LOCAL_KEY = 'sitc_it_submodulos_estado';

function leerEstadosSubmodulosLocal() {
  try {
    const raw = localStorage.getItem(IT_SUBMODULOS_ESTADO_LOCAL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Obtiene el estado global (activo | beta | no_disponible) de cada submódulo de Gestión IT.
 * Usa Supabase (it_submodulos_estado) con fallback automático a localStorage si la tabla no existe aún.
 */
export async function fetchITSubmodulosEstado() {
  const local = leerEstadosSubmodulosLocal();
  try {
    const { data, error } = await supabase.from('it_submodulos_estado').select('id, estado');
    if (error && esTablaInexistente(error)) {
      return { source: 'local', estados: local };
    }
    if (error) throw error;
    const map = { ...local };
    (data || []).forEach((row) => {
      if (row?.id && row?.estado) map[row.id] = row.estado;
    });
    try {
      localStorage.setItem(IT_SUBMODULOS_ESTADO_LOCAL_KEY, JSON.stringify(map));
    } catch {
      // ignore storage errors
    }
    return { source: 'supabase', estados: map };
  } catch {
    return { source: 'local', estados: local };
  }
}

/**
 * Actualiza el estado (activo | beta | no_disponible) de un submódulo de Gestión IT.
 */
export async function setITSubmoduloEstado(submoduloId, estado, updatedBy = 'ADMIN') {
  const valid = ['activo', 'beta', 'no_disponible'].includes(estado) ? estado : 'activo';
  const nextLocal = { ...leerEstadosSubmodulosLocal(), [submoduloId]: valid };
  try {
    localStorage.setItem(IT_SUBMODULOS_ESTADO_LOCAL_KEY, JSON.stringify(nextLocal));
  } catch {
    // ignore storage errors
  }

  let source = 'local';
  try {
    const { error } = await supabase
      .from('it_submodulos_estado')
      .upsert(
        { id: submoduloId, estado: valid, updated_by: updatedBy, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      );
    if (!error) source = 'supabase';
    else if (!esTablaInexistente(error)) throw error;
  } catch (err) {
    if (!esTablaInexistente(err)) throw err;
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('sitc-it-submodulos-updated', { detail: nextLocal }));
  }
  return { source, estados: nextLocal };
}

const IT_BITACORA_DIARIA_LOCAL_KEY = 'sitc_it_bitacora_diaria_v1';

function leerBitacoraDiariaLocal() {
  try {
    const raw = localStorage.getItem(IT_BITACORA_DIARIA_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarBitacoraDiariaLocal(lista) {
  try {
    localStorage.setItem(IT_BITACORA_DIARIA_LOCAL_KEY, JSON.stringify(lista));
  } catch {
    // ignore storage errors
  }
}

export async function fetchBitacoraDiariaIT() {
  try {
    const { data, error } = await supabase
      .from('it_bitacora_diaria')
      .select('*')
      .order('fecha', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(300);
    if (error) {
      if (esTablaInexistente(error)) {
        return { source: 'local', rows: leerBitacoraDiariaLocal() };
      }
      throw error;
    }
    return { source: 'supabase', rows: data || [] };
  } catch {
    return { source: 'local', rows: leerBitacoraDiariaLocal() };
  }
}

export async function createBitacoraDiariaIT(entry) {
  const payload = {
    fecha: entry.fecha || getHoyISO(),
    analista: entry.analista || 'SOPORTE IT',
    persona_atendida: entry.persona_atendida || 'GENERAL',
    departamento: entry.departamento || 'SIN ASIGNAR',
    sucursal: entry.sucursal || 'MCBO',
    id_activo: entry.id_activo || null,
    categoria: entry.categoria || 'Soporte Técnico',
    texto_original: entry.texto_original || '',
    actividad_formateada: entry.actividad_formateada || '',
    correcciones_aplicadas: Number(entry.correcciones_aplicadas) || 0,
  };

  try {
    const { data, error } = await supabase
      .from('it_bitacora_diaria')
      .insert([payload])
      .select('*')
      .single();
    if (error) {
      if (esTablaInexistente(error)) {
        const localRow = {
          ...payload,
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          created_at: new Date().toISOString(),
        };
        const updated = [localRow, ...leerBitacoraDiariaLocal()];
        guardarBitacoraDiariaLocal(updated);
        return { source: 'local', row: localRow };
      }
      throw error;
    }
    return { source: 'supabase', row: data };
  } catch (err) {
    if (esTablaInexistente(err)) {
      const localRow = {
        ...payload,
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        created_at: new Date().toISOString(),
      };
      const updated = [localRow, ...leerBitacoraDiariaLocal()];
      guardarBitacoraDiariaLocal(updated);
      return { source: 'local', row: localRow };
    }
    throw err;
  }
}

export async function deleteBitacoraDiariaIT(id) {
  if (String(id || '').startsWith('local-')) {
    const updated = leerBitacoraDiariaLocal().filter((r) => r.id !== id);
    guardarBitacoraDiariaLocal(updated);
    return { source: 'local' };
  }
  const { error } = await supabase.from('it_bitacora_diaria').delete().eq('id', id);
  if (error) throw error;
  return { source: 'supabase' };
}

export { TABLAS_IT };
