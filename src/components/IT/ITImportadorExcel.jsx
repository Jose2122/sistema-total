import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { FileSpreadsheet, UploadCloud, CheckCircle2, AlertCircle } from 'lucide-react';
import { parseExcelInventarioIT, importarLoteIT } from '../../services/itService';

export default function ITImportadorExcel({ onImported }) {
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState(null);
  const [importing, setImporting] = useState(false);
  const [resultado, setResultado] = useState(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResultado(null);
    try {
      const data = await parseExcelInventarioIT(file);
      setParsed(data);
      const total =
        data.equipos.length +
        data.monitores.length +
        data.impresoras.length +
        data.redInfra.length +
        data.energiaUps.length +
        data.camaras.length +
        data.inactivos.length +
        data.bitacora.length;
      if (total === 0) {
        toast.error('No se detectaron hojas normalizadas con registros en el archivo.');
      } else {
        toast.success(`Archivo analizado: ${total} registros detectados`);
      }
    } catch (err) {
      toast.error(`Error leyendo Excel: ${err.message}`);
    } finally {
      e.target.value = '';
    }
  };

  const handleImport = async () => {
    if (!parsed) return;
    setImporting(true);
    try {
      const res = await importarLoteIT(parsed);
      setResultado(res);
      toast.success('Importación masiva completada sin duplicados');
      onImported();
    } catch (err) {
      toast.error(`Error en importación: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  const hojas = [
    { key: 'equipos', label: 'Equipos_Computo' },
    { key: 'monitores', label: 'Monitores' },
    { key: 'impresoras', label: 'Impresoras' },
    { key: 'redInfra', label: 'Red_Infraestructura' },
    { key: 'energiaUps', label: 'Energia_UPS' },
    { key: 'camaras', label: 'Camaras_CCTV' },
    { key: 'inactivos', label: 'Equipos_Inactivos' },
    { key: 'bitacora', label: 'Bitacora_Movimientos' },
  ];

  return (
    <div className="it-panel" style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="it-panel-header">
        <div>
          <h3 className="it-panel-title">
            <FileSpreadsheet size={18} style={{ color: 'var(--it-teal)' }} />
            Importador Masivo de Inventario IT (.xlsx)
          </h3>
          <p className="it-panel-sub">
            Lee automáticamente las 6 hojas normalizadas del maestro 2026, enlaza periféricos por ID de equipo y omite códigos duplicados.
          </p>
        </div>
      </div>

      <label
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          padding: '34px 20px',
          borderRadius: 14,
          border: '2px dashed var(--it-border-strong)',
          background: 'var(--it-surface-2)',
          cursor: 'pointer',
          textAlign: 'center',
          marginBottom: 18,
        }}
      >
        <UploadCloud size={34} style={{ color: 'var(--it-primary)' }} />
        <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
          {fileName ? `Archivo seleccionado: ${fileName}` : 'Haz clic para seleccionar el archivo Excel (.xlsx)'}
        </div>
        <div style={{ fontSize: '0.73rem', color: 'var(--it-text-subtle)' }}>
          Hojas soportadas: Equipos_Computo, Monitores, Impresoras, Red_Infraestructura, Energia_UPS (o Red_y_Energia), Camaras_CCTV, Equipos_Inactivos, Bitacora_Movimientos
        </div>
        <input type="file" accept=".xlsx,.xls" hidden onChange={handleFile} />
      </label>

      {parsed && (
        <div>
          <div className="it-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginBottom: 16 }}>
            {hojas.map((h) => (
              <div key={h.key} className="it-kpi-card" style={{ padding: 12 }}>
                <div className="it-kpi-label">{h.label}</div>
                <div className="it-kpi-value" style={{ fontSize: '1.35rem' }}>{parsed[h.key]?.length || 0}</div>
                <div className="it-kpi-sub">filas detectadas</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--it-text-subtle)' }}>
              <AlertCircle size={14} /> Los códigos ya existentes en Supabase se conservarán intactos (sin duplicar).
            </div>
            <button type="button" className="it-btn it-btn-primary" onClick={handleImport} disabled={importing}>
              {importing ? 'Importando a Supabase...' : 'Confirmar Importación Masiva'}
            </button>
          </div>
        </div>
      )}

      {resultado && (
        <div
          style={{
            marginTop: 16,
            padding: 14,
            borderRadius: 12,
            background: 'var(--it-success-soft)',
            color: 'var(--it-success)',
            fontSize: '0.8rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <CheckCircle2 size={18} />
          <span>
            Registros nuevos insertados — Equipos: {resultado.equipos}, Monitores: {resultado.monitores}, Impresoras: {resultado.impresoras}, Red: {resultado.redInfra}, UPS: {resultado.energiaUps}, Cámaras: {resultado.camaras}, Inactivos: {resultado.inactivos}, Bitácora: {resultado.bitacora}.
          </span>
        </div>
      )}
    </div>
  );
}
