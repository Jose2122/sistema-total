import React, { useState, useMemo } from 'react';
import { Printer, Search, QrCode, CheckSquare, Square } from 'lucide-react';
import { formatearFecha } from '../../constants/itConstants';

export default function ITEtiquetasPrint({ equipos, monitores, impresoras, redInfra, energiaUps, camaras, accesorios, bitacora = [] }) {
  const [filtroCat, setFiltroCat] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [incluirQR, setIncluirQR] = useState(true);
  const [seleccionados, setSeleccionados] = useState(new Set());

  const ultimaFechaPorCodigo = useMemo(() => {
    const map = {};
    // bitacora viene ordenada por fecha DESC; guardamos la fecha más reciente de asignación/custodia por activo
    (bitacora || []).forEach((m) => {
      const cod = String(m.id_activo || '').trim();
      if (!cod) return;
      const tipo = String(m.tipo_movimiento || '').toUpperCase();
      const esAsignacion =
        tipo.includes('ENTREGA') ||
        tipo.includes('ASIGNAC') ||
        tipo.includes('CENSO') ||
        tipo.includes('TRASLADO');
      if (!map[cod] && esAsignacion) {
        map[cod] = m.fecha;
      }
    });
    // Fallback: cualquier movimiento si no hubo uno específico de asignación
    (bitacora || []).forEach((m) => {
      const cod = String(m.id_activo || '').trim();
      if (cod && !map[cod]) map[cod] = m.fecha;
    });
    return map;
  }, [bitacora]);

  const todasEtiquetas = useMemo(() => {
    const list = [];
    const getFecha = (codigo, fallback1, fallback2) =>
      ultimaFechaPorCodigo[codigo] || fallback1 || fallback2 || null;

    (equipos || []).forEach((e) =>
      list.push({
        key: `eq-${e.id}`,
        categoria: 'COMPUTO',
        codigo: e.id_activo,
        sucursal: e.sucursal,
        equipoTexto: `${e.tipo} ${e.marca} ${e.modelo} | S/N: ${e.serial_equipo}`,
        custodio: e.responsable || 'SIN ASIGNAR',
        fechaAsignacion: getFecha(e.id_activo, e.fecha_registro, e.created_at),
      })
    );
    (monitores || []).forEach((m) =>
      list.push({
        key: `mon-${m.id}`,
        categoria: 'MONITOR',
        codigo: m.id_monitor,
        sucursal: m.sucursal,
        equipoTexto: `MONITOR ${m.marca} ${m.tamano_pulgadas} | S/N: ${m.serial_monitor}`,
        custodio: m.responsable || 'SIN ASIGNAR',
        fechaAsignacion: getFecha(m.id_monitor, m.ultimo_mtto, m.created_at),
      })
    );
    (impresoras || []).forEach((i) =>
      list.push({
        key: `imp-${i.id}`,
        categoria: 'IMPRESORA',
        codigo: i.id_impresora,
        sucursal: i.sucursal,
        equipoTexto: `IMPRESORA ${i.marca} ${i.modelo} | S/N: ${i.serial_impresora}`,
        custodio: i.responsable_usuario || 'SIN ASIGNAR',
        fechaAsignacion: getFecha(i.id_impresora, i.ultimo_mtto, i.created_at),
      })
    );
    (redInfra || []).forEach((r) =>
      list.push({
        key: `red-${r.id}`,
        categoria: 'RED',
        codigo: r.id_activo,
        sucursal: r.sucursal,
        equipoTexto: `${r.categoria} ${r.marca} ${r.modelo} | S/N: ${r.serial}`,
        custodio: r.ubicacion_nodo || 'NODO PRINCIPAL',
        fechaAsignacion: getFecha(r.id_activo, r.fecha_registro, r.created_at),
      })
    );
    (energiaUps || []).forEach((u) =>
      list.push({
        key: `ups-${u.id}`,
        categoria: 'UPS',
        codigo: u.id_activo,
        sucursal: u.sucursal,
        equipoTexto: `${u.categoria} ${u.marca} ${u.capacidad_va} | S/N: ${u.serial}`,
        custodio: u.responsable_equipo || 'SIN ASIGNAR',
        fechaAsignacion: getFecha(u.id_activo, u.fecha_registro, u.created_at),
      })
    );
    (camaras || []).forEach((c) =>
      list.push({
        key: `cam-${c.id}`,
        categoria: 'CCTV',
        codigo: c.id_camara,
        sucursal: c.sucursal,
        equipoTexto: `${c.tipo} ${c.marca} ${c.resolucion} | ${c.ip_o_canal}`,
        custodio: c.zona_ubicacion || 'CCTV',
        fechaAsignacion: getFecha(c.id_camara, c.fecha_registro, c.created_at),
      })
    );
    (accesorios || []).forEach((a) =>
      list.push({
        key: `acc-${a.id}`,
        categoria: 'ACCESORIO',
        codigo: a.id_activo,
        sucursal: a.sucursal,
        equipoTexto: `${a.categoria} ${a.marca} ${a.modelo} | S/N: ${a.serial}`,
        custodio: a.responsable || 'SIN ASIGNAR',
        fechaAsignacion: getFecha(a.id_activo, a.fecha_registro, a.created_at),
      })
    );
    return list;
  }, [equipos, monitores, impresoras, redInfra, energiaUps, camaras, accesorios, ultimaFechaPorCodigo]);

  const filtradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return todasEtiquetas.filter((t) => {
      if (filtroCat !== 'TODOS' && t.categoria !== filtroCat) return false;
      if (q) {
        const blob = `${t.codigo} ${t.sucursal} ${t.equipoTexto} ${t.custodio}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [todasEtiquetas, filtroCat, busqueda]);

  const paraImprimir = useMemo(() => {
    if (seleccionados.size === 0) return filtradas;
    return filtradas.filter((f) => seleccionados.has(f.key));
  }, [filtradas, seleccionados]);

  const toggleSelect = (key) => {
    setSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <div>
      <div className="it-toolbar it-no-print">
        <div className="it-search-box">
          <Search size={15} />
          <input
            className="it-input"
            placeholder="Filtrar etiquetas por código, custodio o serial..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <select className="it-select" value={filtroCat} onChange={(e) => setFiltroCat(e.target.value)}>
          <option value="TODOS">Todas las categorías ({todasEtiquetas.length})</option>
          <option value="COMPUTO">Cómputo</option>
          <option value="MONITOR">Monitores</option>
          <option value="IMPRESORA">Impresoras</option>
          <option value="RED">Infraestructura Red</option>
          <option value="UPS">Energía / UPS / Protectores</option>
          <option value="CCTV">Seguridad / Cámaras / Biométricos</option>
          <option value="ACCESORIO">Movilidad y Accesorios</option>
        </select>

        <button
          type="button"
          className={`it-btn it-btn-sm ${incluirQR ? 'it-btn-teal' : ''}`}
          onClick={() => setIncluirQR((v) => !v)}
        >
          <QrCode size={14} /> {incluirQR ? 'QR Activo' : 'Sin QR'}
        </button>

        {seleccionados.size > 0 && (
          <button type="button" className="it-btn it-btn-sm" onClick={() => setSeleccionados(new Set())}>
            Limpiar selección ({seleccionados.size})
          </button>
        )}

        <button type="button" className="it-btn it-btn-primary" onClick={() => window.print()}>
          <Printer size={14} /> Imprimir ({paraImprimir.length})
        </button>
      </div>

      <div className="it-no-print" style={{ fontSize: '0.74rem', color: 'var(--it-text-subtle)', marginBottom: 10 }}>
        Haz clic sobre cualquier etiqueta si deseas imprimir solo un lote específico (si no seleccionas ninguna, se imprimen las {filtradas.length} visibles en cuadrícula de 3 columnas).
      </div>

      <div className="it-print-area">
        <div className="it-labels-grid">
          {paraImprimir.map((et) => {
            const isSel = seleccionados.has(et.key);
            const origin =
              typeof window !== 'undefined' && window.location?.origin
                ? window.location.origin
                : 'https://sitc.totalclean.com.ve';
            const deepLinkUrl = `${origin}/dashboard?tab=it_inventario&activo=${encodeURIComponent(et.codigo)}`;
            const qrData = encodeURIComponent(deepLinkUrl);
            return (
              <div
                key={et.key}
                className="it-label-card"
                onClick={() => toggleSelect(et.key)}
                style={{
                  cursor: 'pointer',
                  outline: isSel ? '2.5px solid #1d4ed8' : 'none',
                  outlineOffset: 2,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4, borderBottom: '1px solid #cbd5e1', paddingBottom: 3 }}>
                  <span style={{ fontSize: '0.62rem', fontWeight: 900, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>TOTAL CLEAN, C.A.</span>
                  <span style={{ fontSize: '0.56rem', fontWeight: 800, background: '#0f172a', color: '#fff', padding: '1px 5px', borderRadius: 4, whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {et.sucursal}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, minWidth: 0 }}>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontFamily: 'monospace', fontSize: '0.96rem', fontWeight: 900, color: '#1d4ed8', letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>
                      {et.codigo}
                    </div>
                    <div style={{ fontSize: '0.6rem', fontWeight: 700, color: '#0f172a', marginTop: 2, lineHeight: 1.25, wordBreak: 'break-word' }}>
                      {et.equipoTexto}
                    </div>
                    <div style={{ fontSize: '0.59rem', color: '#334155', marginTop: 3, lineHeight: 1.2, wordBreak: 'break-word' }}>
                      <strong>Custodio:</strong> {et.custodio}
                    </div>
                    <div style={{ fontSize: '0.57rem', color: '#475569', marginTop: 1, whiteSpace: 'nowrap' }}>
                      <strong>Asignado:</strong> {formatearFecha(et.fechaAsignacion)}
                    </div>
                  </div>

                  {incluirQR && (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=1&data=${qrData}`}
                      alt={`QR ${et.codigo}`}
                      width={48}
                      height={48}
                      style={{ borderRadius: 4, border: '1px solid #e2e8f0', flexShrink: 0 }}
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                    />
                  )}
                </div>

                <div className="it-no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 2, color: isSel ? '#1d4ed8' : '#94a3b8' }}>
                  {isSel ? <CheckSquare size={13} /> : <Square size={13} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
