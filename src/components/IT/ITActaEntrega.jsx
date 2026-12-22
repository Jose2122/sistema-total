import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Printer, FileDown, Upload, ExternalLink, CheckCircle2 } from 'lucide-react';
import { CLAUSULA_ACTA_ENTREGA, getHoyISO, formatearFecha } from '../../constants/itConstants';
import { adjuntarActaFirmada } from '../../services/itService';

async function cargarImagenConDimensiones(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const dims = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
      img.onerror = () => resolve({ width: 2.2, height: 1 });
      img.src = dataUrl;
    });
    return { dataUrl, ...dims };
  } catch {
    return null;
  }
}

export default function ITActaEntrega({
  equipos,
  monitores,
  impresoras,
  energiaUps,
  equipoInicialCodigo,
  onReload,
}) {
  const [selectedCodigo, setSelectedCodigo] = useState(
    equipoInicialCodigo || equipos?.[0]?.id_activo || ''
  );
  const [cedula, setCedula] = useState('V-');
  const [cargo, setCargo] = useState('');
  const [fechaEmision, setFechaEmision] = useState(getHoyISO());
  const [subiendo, setSubiendo] = useState(false);

  useEffect(() => {
    if (equipoInicialCodigo) setSelectedCodigo(equipoInicialCodigo);
    else if (!selectedCodigo && equipos?.length) setSelectedCodigo(equipos[0].id_activo);
  }, [equipoInicialCodigo, equipos, selectedCodigo]);

  const equipo = useMemo(
    () => (equipos || []).find((e) => e.id_activo === selectedCodigo) || null,
    [equipos, selectedCodigo]
  );

  const perifericos = useMemo(() => {
    if (!equipo) return { monitores: [], impresoras: [], ups: [] };
    return {
      monitores: (monitores || []).filter((m) => m.equipo_asociado_id === equipo.id),
      impresoras: (impresoras || []).filter((i) => i.equipo_asociado_id === equipo.id),
      ups: (energiaUps || []).filter((r) => r.equipo_asociado_id === equipo.id),
    };
  }, [equipo, monitores, impresoras, energiaUps]);

  const handleDescargarPDF = async () => {
    if (!equipo) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
    const logoInfo = await cargarImagenConDimensiones('/logo-tc-azul.png');

    // Encabezado limpio fondo blanco (ahorro de tinta en impresión B/N)
    const headerTop = 10;
    const headerHeight = 20;
    let titleX = 14;

    if (logoInfo?.dataUrl) {
      const targetH = 15;
      const ratio = logoInfo.width / logoInfo.height;
      const targetW = Math.min(42, targetH * ratio);
      const finalH = targetW / ratio;
      const logoY = headerTop + (headerHeight - finalH) / 2;
      doc.addImage(logoInfo.dataUrl, 'PNG', 14, logoY, targetW, finalH);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.3);
      doc.line(14 + targetW + 4, headerTop + 2, 14 + targetW + 4, headerTop + headerHeight - 2);
      titleX = 14 + targetW + 8;
    }

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'bold');
    doc.text('ACTA DE ENTREGA Y RESPONSABILIDAD', titleX, headerTop + 8);
    doc.setFontSize(8.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text('DE ACTIVOS IT  •  TOTAL CLEAN, C.A.', titleX, headerTop + 13.5);

    // Bloque metadatos derecha (borde fino, fondo blanco)
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.roundedRect(154, headerTop + 1.5, 48, 16, 1.5, 1.5, 'S');
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.2);
    doc.setFont('helvetica', 'bold');
    doc.text(`ID Activo: ${equipo.id_activo}`, 157.5, headerTop + 7.8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`Fecha Emisión: ${formatearFecha(fechaEmision)}`, 157.5, headerTop + 13.8);

    // Línea separadora fina bajo encabezado
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.65);
    doc.line(14, headerTop + headerHeight + 2, 202, headerTop + headerHeight + 2);

    const commonTable = {
      theme: 'grid',
      styles: { fontSize: 8.3, cellPadding: 2.6, lineColor: [203, 213, 225], lineWidth: 0.25, textColor: [15, 23, 42] },
      headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.4 },
    };

    autoTable(doc, {
      ...commonTable,
      startY: headerTop + headerHeight + 7,
      head: [[{ content: '1. DATOS DEL COLABORADOR Y UBICACIÓN', colSpan: 4 }]],
      body: [
        ['Responsable', equipo.responsable || 'SIN ASIGNAR', 'Sucursal / Sede', equipo.sucursal],
        ['Departamento', equipo.departamento || 'SIN ASIGNAR', 'Cédula', cedula || 'V-________________'],
        ['Cargo', cargo || '_______________________', 'Condición de Entrega', equipo.estatus],
      ],
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
        2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      },
    });

    autoTable(doc, {
      ...commonTable,
      startY: doc.lastAutoTable.finalY + 5,
      head: [[{ content: '2. ESPECIFICACIONES DEL EQUIPO PRINCIPAL', colSpan: 4 }]],
      body: [
        ['Tipo', equipo.tipo, 'Hostname', equipo.hostname],
        ['Marca / Modelo', `${equipo.marca} ${equipo.modelo}`, 'Serial', equipo.serial_equipo],
        ['Procesador', equipo.procesador, 'Memoria RAM', `${equipo.ram_gb} GB ${equipo.tipo_ram}`],
        ['Almacenamiento', `${equipo.disco_gb} GB ${equipo.tipo_disco}`, 'Sistema Operativo', equipo.sistema_operativo],
        ['MAC Ethernet', equipo.mac_ethernet, 'MAC Wi-Fi', equipo.mac_wifi],
      ],
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 34 },
        2: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 36 },
      },
    });

    const monTexto =
      perifericos.monitores.length > 0
        ? perifericos.monitores.map((m) => `${m.id_monitor}: ${m.marca} ${m.tamano_pulgadas} (S/N: ${m.serial_monitor})`).join(' | ')
        : 'Ninguno';
    const impTexto =
      perifericos.impresoras.length > 0
        ? perifericos.impresoras.map((i) => `${i.id_impresora}: ${i.marca} ${i.modelo} (S/N: ${i.serial_impresora})`).join(' | ')
        : 'Ninguna';
    const upsTexto =
      perifericos.ups.length > 0
        ? perifericos.ups.map((u) => `${u.id_activo}: ${u.marca} ${u.modelo} (${u.capacidad_va})`).join(' | ')
        : 'Ninguno';

    autoTable(doc, {
      ...commonTable,
      startY: doc.lastAutoTable.finalY + 5,
      head: [[{ content: '3. PERIFÉRICOS Y ACCESORIOS ASOCIADOS AL PUESTO', colSpan: 2 }]],
      body: [
        ['Teclado', equipo.teclado || 'N/A'],
        ['Mouse', equipo.mouse || 'N/A'],
        ['Monitor(es) Externo(s)', monTexto],
        ['UPS / Respaldo Eléctrico', upsTexto],
        ['Impresora(s) Asociada(s)', impTexto],
        ['Estado Batería', equipo.estado_bateria || 'N/A'],
      ],
      columnStyles: {
        0: { fontStyle: 'bold', fillColor: [248, 250, 252], cellWidth: 46 },
      },
    });

    const yClausula = doc.lastAutoTable.finalY + 7;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, yClausula, 188, 26, 'FD');
    doc.setFillColor(15, 23, 42);
    doc.rect(14, yClausula, 1.5, 26, 'F');

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(8.4);
    doc.setFont('helvetica', 'bold');
    doc.text('4. CLÁUSULA DE CUSTODIA Y FIRMAS DE CONFORMIDAD', 19, yClausula + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    const lines = doc.splitTextToSize(CLAUSULA_ACTA_ENTREGA, 179);
    doc.text(lines, 19, yClausula + 11.5);

    const yFirmas = yClausula + 46;
    doc.setDrawColor(15, 23, 42);
    doc.setLineWidth(0.4);
    doc.line(22, yFirmas, 94, yFirmas);
    doc.line(122, yFirmas, 194, yFirmas);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('RECIBIDO CONFORME (FIRMA Y CÉDULA)', 58, yFirmas + 5, { align: 'center' });
    doc.text('ENTREGADO POR (SOPORTE IT / TOTAL CLEAN)', 158, yFirmas + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(equipo.responsable || '', 58, yFirmas + 9.5, { align: 'center' });
    doc.text('Coordinación de Optimización de Procesos / IT', 158, yFirmas + 9.5, { align: 'center' });

    doc.save(`Acta_Entrega_${equipo.id_activo}.pdf`);
    toast.success(`PDF generado: Acta_Entrega_${equipo.id_activo}.pdf`);
  };

  const handleSubirFirmada = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !equipo) return;
    setSubiendo(true);
    try {
      await adjuntarActaFirmada(equipo.id, file, equipo.id_activo, `ACTA-${equipo.id_activo}`);
      toast.success(`Acta firmada adjuntada para ${equipo.id_activo}`);
      onReload();
    } catch (err) {
      toast.error(`Error al subir acta: ${err.message}`);
    } finally {
      setSubiendo(false);
      e.target.value = '';
    }
  };

  const thStyle = {
    background: '#f8fafc',
    color: '#334155',
    fontWeight: 700,
    padding: '7px 10px',
    border: '1px solid #cbd5e1',
    textAlign: 'left',
    fontSize: '0.76rem',
    width: '19%',
  };

  const tdStyle = {
    background: '#ffffff',
    color: '#0f172a',
    padding: '7px 10px',
    border: '1px solid #cbd5e1',
    fontSize: '0.78rem',
    width: '31%',
  };

  const sectionBar = {
    background: '#f1f5f9',
    color: '#0f172a',
    borderLeft: '3px solid #0f172a',
    borderTop: '1px solid #cbd5e1',
    borderRight: '1px solid #cbd5e1',
    padding: '6px 12px',
    fontSize: '0.73rem',
    fontWeight: 800,
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
  };

  return (
    <div>
      {/* Controles */}
      <div className="it-toolbar it-no-print">
        <div style={{ minWidth: 260, flex: 1 }}>
          <select
            className="it-select"
            style={{ width: '100%' }}
            value={selectedCodigo}
            onChange={(e) => setSelectedCodigo(e.target.value)}
          >
            {(equipos || []).map((eq) => (
              <option key={eq.id} value={eq.id_activo}>
                {eq.id_activo} — {eq.responsable || 'SIN ASIGNAR'} ({eq.sucursal}) [{eq.acta_entrega}]
              </option>
            ))}
          </select>
        </div>

        <input
          className="it-input"
          style={{ width: 135 }}
          value={cedula}
          onChange={(e) => setCedula(e.target.value)}
          placeholder="Cédula V-..."
        />
        <input
          className="it-input"
          style={{ width: 170 }}
          value={cargo}
          onChange={(e) => setCargo(e.target.value)}
          placeholder="Cargo del colaborador"
        />
        <input
          type="date"
          className="it-input"
          value={fechaEmision}
          onChange={(e) => setFechaEmision(e.target.value)}
        />

        <button type="button" className="it-btn" onClick={() => window.print()} disabled={!equipo}>
          <Printer size={14} /> Imprimir
        </button>
        <button type="button" className="it-btn it-btn-primary" onClick={handleDescargarPDF} disabled={!equipo}>
          <FileDown size={14} /> PDF
        </button>

        {equipo && (
          <label className="it-btn it-btn-teal" style={{ cursor: 'pointer' }}>
            <Upload size={14} />
            <span>{subiendo ? 'Subiendo...' : 'Subir Firmada'}</span>
            <input type="file" accept=".pdf,image/*" hidden onChange={handleSubirFirmada} disabled={subiendo} />
          </label>
        )}
      </div>

      {/* Estado de acta adjunta */}
      {equipo?.acta_url && (
        <div
          className="it-panel it-no-print"
          style={{
            marginBottom: 14,
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderColor: 'var(--it-success)',
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', fontWeight: 700, color: 'var(--it-success)' }}>
            <CheckCircle2 size={16} /> Este equipo ya cuenta con un acta firmada digitalizada.
          </span>
          <a href={equipo.acta_url} target="_blank" rel="noreferrer" className="it-btn it-btn-sm">
            <ExternalLink size={13} /> Abrir documento
          </a>
        </div>
      )}

      {/* Vista Previa Imprimible del Acta (Fondo Blanco — Ahorro de Tinta) */}
      {!equipo ? (
        <div className="it-panel" style={{ textAlign: 'center', padding: 40, color: 'var(--it-text-subtle)' }}>
          Selecciona un equipo de cómputo para generar su Acta de Entrega.
        </div>
      ) : (
        <div
          className="it-acta-sheet it-print-area"
          style={{ padding: '24px 28px 30px', border: '1px solid #cbd5e1', borderRadius: 10, background: '#ffffff' }}
        >
          {/* Encabezado Corporativo Limpio (Ahorro de Tinta B/N) */}
          <div
            style={{
              background: '#ffffff',
              color: '#0f172a',
              paddingBottom: 14,
              marginBottom: 18,
              borderBottom: '2px solid #0f172a',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <img
                src="/logo-tc-azul.png"
                alt="Total Clean, C.A."
                style={{ height: 48, width: 'auto', objectFit: 'contain', display: 'block' }}
              />
              <div style={{ width: 1, height: 38, background: '#cbd5e1' }} />
              <div>
                <div style={{ fontSize: '0.96rem', fontWeight: 800, letterSpacing: '0.02em', color: '#0f172a' }}>
                  ACTA DE ENTREGA Y RESPONSABILIDAD DE ACTIVOS IT
                </div>
                <div style={{ fontSize: '0.74rem', color: '#475569', marginTop: 2, fontWeight: 600 }}>
                  TOTAL CLEAN, C.A.
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                padding: '7px 13px',
                fontSize: '0.76rem',
                lineHeight: 1.6,
                minWidth: 178,
              }}
            >
              <div>
                <span style={{ color: '#475569' }}>ID Activo: </span>
                <strong style={{ fontFamily: 'monospace', color: '#0f172a', fontSize: '0.84rem' }}>{equipo.id_activo}</strong>
              </div>
              <div>
                <span style={{ color: '#475569' }}>Fecha Emisión: </span>
                <strong style={{ color: '#0f172a' }}>{formatearFecha(fechaEmision)}</strong>
              </div>
            </div>
          </div>

          {/* Sección 1 */}
          <div style={{ marginBottom: 16 }}>
            <div style={sectionBar}>1. Datos del Colaborador y Ubicación</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <tr>
                  <th style={thStyle}>Responsable</th>
                  <td style={{ ...tdStyle, fontWeight: 700 }}>{equipo.responsable || 'SIN ASIGNAR'}</td>
                  <th style={thStyle}>Sucursal / Sede</th>
                  <td style={tdStyle}>{equipo.sucursal}</td>
                </tr>
                <tr>
                  <th style={thStyle}>Departamento</th>
                  <td style={tdStyle}>{equipo.departamento || 'SIN ASIGNAR'}</td>
                  <th style={thStyle}>Cédula</th>
                  <td style={tdStyle}>{cedula || 'V-____________________'}</td>
                </tr>
                <tr>
                  <th style={thStyle}>Cargo</th>
                  <td style={tdStyle}>{cargo || '______________________________'}</td>
                  <th style={thStyle}>Condición Entrega</th>
                  <td style={tdStyle}>{equipo.estatus}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sección 2 */}
          <div style={{ marginBottom: 16 }}>
            <div style={sectionBar}>2. Especificaciones del Equipo Principal</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <tr>
                  <th style={thStyle}>Tipo</th>
                  <td style={tdStyle}>{equipo.tipo}</td>
                  <th style={thStyle}>Hostname</th>
                  <td style={{ ...tdStyle, fontFamily: 'monospace' }}>{equipo.hostname}</td>
                </tr>
                <tr>
                  <th style={thStyle}>Marca / Modelo</th>
                  <td style={{ ...tdStyle, fontWeight: 700 }}>{equipo.marca} {equipo.modelo}</td>
                  <th style={thStyle}>Serial</th>
                  <td style={{ ...tdStyle, fontFamily: 'monospace' }}>{equipo.serial_equipo}</td>
                </tr>
                <tr>
                  <th style={thStyle}>Procesador</th>
                  <td style={tdStyle}>{equipo.procesador}</td>
                  <th style={thStyle}>Memoria RAM</th>
                  <td style={tdStyle}>{equipo.ram_gb} GB {equipo.tipo_ram}</td>
                </tr>
                <tr>
                  <th style={thStyle}>Almacenamiento</th>
                  <td style={tdStyle}>{equipo.disco_gb} GB {equipo.tipo_disco}</td>
                  <th style={thStyle}>Sistema Operativo</th>
                  <td style={tdStyle}>{equipo.sistema_operativo}</td>
                </tr>
                <tr>
                  <th style={thStyle}>MAC Ethernet</th>
                  <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: '0.73rem' }}>{equipo.mac_ethernet}</td>
                  <th style={thStyle}>MAC Wi-Fi</th>
                  <td style={{ ...tdStyle, fontFamily: 'monospace', fontSize: '0.73rem' }}>{equipo.mac_wifi}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sección 3 */}
          <div style={{ marginBottom: 18 }}>
            <div style={sectionBar}>3. Periféricos y Accesorios Asociados al Puesto</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <tbody>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>Teclado</th>
                  <td style={{ ...tdStyle, width: '76%' }}>{equipo.teclado || 'N/A'}</td>
                </tr>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>Mouse</th>
                  <td style={{ ...tdStyle, width: '76%' }}>{equipo.mouse || 'N/A'}</td>
                </tr>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>Monitor(es) Externo(s)</th>
                  <td style={{ ...tdStyle, width: '76%' }}>
                    {perifericos.monitores.length
                      ? perifericos.monitores.map((m) => `${m.id_monitor} (${m.marca} ${m.tamano_pulgadas} • S/N: ${m.serial_monitor})`).join(' | ')
                      : 'Ninguno'}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>UPS / Respaldo Eléctrico</th>
                  <td style={{ ...tdStyle, width: '76%' }}>
                    {perifericos.ups.length
                      ? perifericos.ups.map((u) => `${u.id_activo} (${u.marca} ${u.modelo} • ${u.capacidad_va})`).join(' | ')
                      : 'Ninguno'}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>Impresora(s) Asociada(s)</th>
                  <td style={{ ...tdStyle, width: '76%' }}>
                    {perifericos.impresoras.length
                      ? perifericos.impresoras.map((i) => `${i.id_impresora} (${i.marca} ${i.modelo} • S/N: ${i.serial_impresora})`).join(' | ')
                      : 'Ninguna'}
                  </td>
                </tr>
                <tr>
                  <th style={{ ...thStyle, width: '24%' }}>Estado Batería</th>
                  <td style={{ ...tdStyle, width: '76%' }}>{equipo.estado_bateria || 'N/A'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Sección 4: Cláusula y Firmas */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderLeft: '3px solid #0f172a',
              padding: '12px 16px',
              borderRadius: '0 6px 6px 0',
              fontSize: '0.76rem',
              lineHeight: 1.6,
              textAlign: 'justify',
              marginBottom: 52,
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: 4, letterSpacing: '0.03em', color: '#0f172a' }}>
              4. CLÁUSULA DE CUSTODIA Y FIRMAS DE CONFORMIDAD
            </div>
            <div style={{ color: '#334155' }}>{CLAUSULA_ACTA_ENTREGA}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 48, textAlign: 'center', fontSize: '0.75rem', padding: '0 12px' }}>
            <div>
              <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 7, fontWeight: 800, color: '#0f172a' }}>
                RECIBIDO CONFORME (FIRMA Y CÉDULA)
              </div>
              <div style={{ color: '#475569', marginTop: 3, fontWeight: 600 }}>{equipo.responsable || ''}</div>
            </div>
            <div>
              <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 7, fontWeight: 800, color: '#0f172a' }}>
                ENTREGADO POR (SOPORTE IT / TOTAL CLEAN)
              </div>
              <div style={{ color: '#475569', marginTop: 3, fontWeight: 600 }}>
                Coordinación de Optimización de Procesos / IT
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
