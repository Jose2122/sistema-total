import React, { useState, useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Printer, FileDown, Upload, ExternalLink, CheckCircle2 } from 'lucide-react';
import { CLAUSULA_ACTA_ENTREGA, getHoyISO, formatearFecha } from '../../constants/itConstants';
import { adjuntarActaFirmada } from '../../services/itService';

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
  const [nroActaManual, setNroActaManual] = useState('');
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

  const nroActaMostrar = nroActaManual.trim() || equipo?.nro_acta || `ACTA-${equipo?.id_activo || ''}`;

  const handleDescargarPDF = () => {
    if (!equipo) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });

    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, 216, 24, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL CLEAN, C.A.', 14, 10);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('ACTA DE ENTREGA Y RESPONSABILIDAD DE ACTIVOS IT', 14, 16);
    doc.setFontSize(9);
    doc.text(`ID Activo: ${equipo.id_activo}  |  Fecha: ${formatearFecha(fechaEmision)}`, 14, 21);

    doc.setTextColor(15, 23, 42);
    autoTable(doc, {
      startY: 30,
      head: [['1. DATOS DEL COLABORADOR Y UBICACIÓN', '', '', '']],
      body: [
        ['Responsable Asignado', equipo.responsable || 'SIN ASIGNAR', 'Sucursal / Sede', equipo.sucursal],
        ['Departamento', equipo.departamento || 'SIN ASIGNAR', 'Nro. de Acta', nroActaMostrar],
        ['Cédula de Identidad', cedula || 'V-________________', 'Cargo', cargo || '_______________________'],
      ],
      theme: 'grid',
      headStyles: { fillColor: [29, 78, 216], textColor: 255, fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 }, 2: { fontStyle: 'bold', cellWidth: 35 } },
    });

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 5,
      head: [['2. ESPECIFICACIONES DEL EQUIPO PRINCIPAL', '', '', '']],
      body: [
        ['Tipo de Equipo', equipo.tipo, 'Hostname en Red', equipo.hostname],
        ['Marca / Fabricante', equipo.marca, 'Modelo', equipo.modelo],
        ['Serial del Equipo', equipo.serial_equipo, 'Condición Entrega', equipo.estatus],
        ['Procesador', equipo.procesador, 'Memoria RAM', `${equipo.ram_gb} GB ${equipo.tipo_ram}`],
        ['Almacenamiento', `${equipo.disco_gb} GB ${equipo.tipo_disco}`, 'Sistema Operativo', equipo.sistema_operativo],
        ['MAC Ethernet', equipo.mac_ethernet, 'MAC Wi-Fi', equipo.mac_wifi],
      ],
      theme: 'grid',
      headStyles: { fillColor: [15, 118, 110], textColor: 255, fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40 }, 2: { fontStyle: 'bold', cellWidth: 35 } },
    });

    const monTexto =
      perifericos.monitores.length > 0
        ? perifericos.monitores.map((m) => `${m.id_monitor}: ${m.marca} ${m.tamano_pulgadas} (S/N: ${m.serial_monitor})`).join(' | ')
        : 'N/A';
    const impTexto =
      perifericos.impresoras.length > 0
        ? perifericos.impresoras.map((i) => `${i.id_impresora}: ${i.marca} ${i.modelo} (S/N: ${i.serial_impresora})`).join(' | ')
        : 'N/A';
    const upsTexto =
      perifericos.ups.length > 0
        ? perifericos.ups.map((u) => `${u.id_activo}: ${u.marca} ${u.modelo} (${u.capacidad_va})`).join(' | ')
        : 'N/A';

    autoTable(doc, {
      startY: doc.lastAutoTable.finalY + 5,
      head: [['3. PERIFÉRICOS Y ACCESORIOS ASOCIADOS AL PUESTO', '']],
      body: [
        ['Teclado', equipo.teclado || 'N/A'],
        ['Mouse', equipo.mouse || 'N/A'],
        ['Monitor(es) Externo(s)', monTexto],
        ['UPS / Respaldo Eléctrico', upsTexto],
        ['Impresora(s) Asociada(s)', impTexto],
        ['Estado Batería', equipo.estado_bateria || 'N/A'],
      ],
      theme: 'grid',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9 },
      styles: { fontSize: 8.5, cellPadding: 2.5 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 48 } },
    });

    const yClausula = doc.lastAutoTable.finalY + 8;
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('4. CLÁUSULA DE CUSTODIA Y CONFORMIDAD', 14, yClausula);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const lines = doc.splitTextToSize(CLAUSULA_ACTA_ENTREGA, 188);
    doc.text(lines, 14, yClausula + 5);

    const yFirmas = yClausula + 34;
    doc.line(20, yFirmas, 95, yFirmas);
    doc.line(120, yFirmas, 195, yFirmas);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('RECIBIDO CONFORME (FIRMA Y CÉDULA)', 57.5, yFirmas + 5, { align: 'center' });
    doc.text('ENTREGADO POR (SOPORTE IT / TOTAL CLEAN)', 157.5, yFirmas + 5, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.text(equipo.responsable || '', 57.5, yFirmas + 10, { align: 'center' });

    doc.save(`Acta_Entrega_${equipo.id_activo}.pdf`);
    toast.success(`PDF generado: Acta_Entrega_${equipo.id_activo}.pdf`);
  };

  const handleSubirFirmada = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !equipo) return;
    setSubiendo(true);
    try {
      await adjuntarActaFirmada(equipo.id, file, equipo.id_activo, nroActaMostrar);
      toast.success(`Acta firmada adjuntada para ${equipo.id_activo}`);
      onReload();
    } catch (err) {
      toast.error(`Error al subir acta: ${err.message}`);
    } finally {
      setSubiendo(false);
      e.target.value = '';
    }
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
          className="it-input"
          style={{ width: 130 }}
          value={nroActaManual}
          onChange={(e) => setNroActaManual(e.target.value)}
          placeholder="Nro. Acta"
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

      {/* Vista Previa Imprimible del Acta */}
      {!equipo ? (
        <div className="it-panel" style={{ textAlign: 'center', padding: 40, color: 'var(--it-text-subtle)' }}>
          Selecciona un equipo de cómputo para generar su Acta de Entrega.
        </div>
      ) : (
        <div className="it-acta-sheet it-print-area">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0f172a', paddingBottom: 12, marginBottom: 16 }}>
            <div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.02em', color: '#0f172a' }}>
                TOTAL CLEAN, C.A.
              </div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1d4ed8', marginTop: 2 }}>
                ACTA DE ENTREGA Y RESPONSABILIDAD DE ACTIVOS IT
              </div>
            </div>
            <div style={{ textAlign: 'right', fontSize: '0.78rem' }}>
              <div><strong>ID Activo:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 800 }}>{equipo.id_activo}</span></div>
              <div><strong>Fecha Emisión:</strong> {formatearFecha(fechaEmision)}</div>
              <div><strong>Nro. Acta:</strong> {nroActaMostrar}</div>
            </div>
          </div>

          {/* Sección 1 */}
          <div style={{ background: '#1d4ed8', color: '#fff', padding: '5px 10px', fontSize: '0.76rem', fontWeight: 800, borderRadius: 4, marginBottom: 8 }}>
            1. DATOS DEL COLABORADOR Y UBICACIÓN
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 18px', fontSize: '0.8rem', marginBottom: 16 }}>
            <div><strong>Responsable:</strong> {equipo.responsable || 'SIN ASIGNAR'}</div>
            <div><strong>Sucursal / Sede:</strong> {equipo.sucursal}</div>
            <div><strong>Departamento:</strong> {equipo.departamento || 'SIN ASIGNAR'}</div>
            <div><strong>Cédula:</strong> {cedula || 'V-____________________'}</div>
            <div><strong>Cargo:</strong> {cargo || '______________________________'}</div>
            <div><strong>Condición de Entrega:</strong> {equipo.estatus}</div>
          </div>

          {/* Sección 2 */}
          <div style={{ background: '#0f766e', color: '#fff', padding: '5px 10px', fontSize: '0.76rem', fontWeight: 800, borderRadius: 4, marginBottom: 8 }}>
            2. ESPECIFICACIONES DEL EQUIPO PRINCIPAL
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 18px', fontSize: '0.8rem', marginBottom: 16 }}>
            <div><strong>Tipo:</strong> {equipo.tipo}</div>
            <div><strong>Hostname:</strong> {equipo.hostname}</div>
            <div><strong>Marca / Modelo:</strong> {equipo.marca} {equipo.modelo}</div>
            <div><strong>Serial:</strong> <span style={{ fontFamily: 'monospace' }}>{equipo.serial_equipo}</span></div>
            <div><strong>Procesador:</strong> {equipo.procesador}</div>
            <div><strong>Memoria RAM:</strong> {equipo.ram_gb} GB {equipo.tipo_ram}</div>
            <div><strong>Almacenamiento:</strong> {equipo.disco_gb} GB {equipo.tipo_disco}</div>
            <div><strong>Sistema Operativo:</strong> {equipo.sistema_operativo}</div>
            <div><strong>MAC Ethernet:</strong> <span style={{ fontFamily: 'monospace' }}>{equipo.mac_ethernet}</span></div>
            <div><strong>MAC Wi-Fi:</strong> <span style={{ fontFamily: 'monospace' }}>{equipo.mac_wifi}</span></div>
          </div>

          {/* Sección 3 */}
          <div style={{ background: '#0f172a', color: '#fff', padding: '5px 10px', fontSize: '0.76rem', fontWeight: 800, borderRadius: 4, marginBottom: 8 }}>
            3. PERIFÉRICOS Y ACCESORIOS ASOCIADOS AL PUESTO
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.79rem', marginBottom: 18 }}>
            <div><strong>Teclado:</strong> {equipo.teclado || 'N/A'}</div>
            <div><strong>Mouse:</strong> {equipo.mouse || 'N/A'}</div>
            <div>
              <strong>Monitor(es) Externo(s):</strong>{' '}
              {perifericos.monitores.length
                ? perifericos.monitores.map((m) => `${m.id_monitor} (${m.marca} ${m.tamano_pulgadas} • S/N: ${m.serial_monitor})`).join(' | ')
                : 'Ninguno'}
            </div>
            <div>
              <strong>UPS / Respaldo Eléctrico:</strong>{' '}
              {perifericos.ups.length
                ? perifericos.ups.map((u) => `${u.id_activo} (${u.marca} ${u.modelo} • ${u.capacidad_va})`).join(' | ')
                : 'Ninguno'}
            </div>
            <div>
              <strong>Impresora(s) Asociada(s):</strong>{' '}
              {perifericos.impresoras.length
                ? perifericos.impresoras.map((i) => `${i.id_impresora} (${i.marca} ${i.modelo} • S/N: ${i.serial_impresora})`).join(' | ')
                : 'Ninguna'}
            </div>
            <div><strong>Estado Batería:</strong> {equipo.estado_bateria || 'N/A'}</div>
          </div>

          {/* Sección 4 */}
          <div style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', padding: '10px 14px', borderRadius: 6, fontSize: '0.76rem', lineHeight: 1.55, marginBottom: 42 }}>
            <div style={{ fontWeight: 800, marginBottom: 4 }}>4. CLÁUSULA DE CUSTODIA Y FIRMAS DE CONFORMIDAD</div>
            {CLAUSULA_ACTA_ENTREGA}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 36, textAlign: 'center', fontSize: '0.76rem' }}>
            <div>
              <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 6, fontWeight: 800 }}>
                RECIBIDO CONFORME (FIRMA Y CÉDULA)
              </div>
              <div style={{ color: '#475569', marginTop: 2 }}>{equipo.responsable || ''}</div>
            </div>
            <div>
              <div style={{ borderTop: '1.5px solid #0f172a', paddingTop: 6, fontWeight: 800 }}>
                ENTREGADO POR (SOPORTE IT / TOTAL CLEAN)
              </div>
              <div style={{ color: '#475569', marginTop: 2 }}>Coordinación de Optimización de Procesos / IT</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
