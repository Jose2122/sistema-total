import React, { useState, useMemo } from 'react';
import { Printer, Search, QrCode, CheckSquare, Square } from 'lucide-react';

export default function ITEtiquetasPrint({ equipos, monitores, impresoras, redInfra, energiaUps, camaras }) {
  const [filtroCat, setFiltroCat] = useState('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [incluirQR, setIncluirQR] = useState(true);
  const [seleccionados, setSeleccionados] = useState(new Set());

  const todasEtiquetas = useMemo(() => {
    const list = [];
    (equipos || []).forEach((e) =>
      list.push({
        key: `eq-${e.id}`,
        categoria: 'COMPUTO',
        codigo: e.id_activo,
        sucursal: e.sucursal,
        equipoTexto: `${e.tipo} ${e.marca} ${e.modelo} | S/N: ${e.serial_equipo}`,
        custodio: e.responsable || 'SIN ASIGNAR',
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
      })
    );
    return list;
  }, [equipos, monitores, impresoras, redInfra, energiaUps, camaras]);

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
          <option value="UPS">Energía / UPS</option>
          <option value="CCTV">Cámaras / CCTV</option>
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
            const qrData = encodeURIComponent(`${et.codigo} | TOTAL CLEAN, C.A. | ${et.sucursal} | ${et.custodio}`);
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
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #cbd5e1', paddingBottom: 4 }}>
                  <span style={{ fontSize: '0.68rem', fontWeight: 900, letterSpacing: '0.03em' }}>TOTAL CLEAN, C.A.</span>
                  <span style={{ fontSize: '0.62rem', fontWeight: 800, background: '#0f172a', color: '#fff', padding: '1px 6px', borderRadius: 4 }}>
                    {et.sucursal}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontFamily: 'monospace', fontSize: '1.08rem', fontWeight: 900, color: '#1d4ed8', letterSpacing: '0.02em' }}>
                      {et.codigo}
                    </div>
                    <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#0f172a', marginTop: 2, lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {et.equipoTexto}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: '#334155', marginTop: 3 }}>
                      <strong>Custodio:</strong> {et.custodio}
                    </div>
                  </div>

                  {incluirQR && (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=64x64&margin=1&data=${qrData}`}
                      alt={`QR ${et.codigo}`}
                      width={52}
                      height={52}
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
