import React, { useState, useEffect, useMemo, useCallback } from 'react';
import toast from 'react-hot-toast';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  ClipboardList,
  Sparkles,
  CheckCircle2,
  MapPin,
  Building2,
  User,
  Laptop,
  Calendar,
  Download,
  Trash2,
  Search,
  Send,
} from 'lucide-react';
import {
  fetchBitacoraDiariaIT,
  createBitacoraDiariaIT,
  deleteBitacoraDiariaIT,
} from '../../services/itService';
import {
  construirDirectorioUnificado,
  corregirYFormatearBitacora,
  detectarPersonaEnTexto,
} from '../../utils/itBitacoraFormatter';

const getHoyISO = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60 * 1000);
  return local.toISOString().split('T')[0];
};

const CATEGORIAS_ACTIVIDAD = [
  'Soporte Técnico',
  'Mantenimiento Preventivo',
  'Configuración / Software',
  'Redes / Conectividad',
  'Impresoras / Periféricos',
  'Entrega / Reasignación',
  'Respaldo / Seguridad',
  'Otro',
];

export default function ITBitacoraDiaria({ data, directorio, ejecutadoPor = 'SOPORTE IT' }) {
  const [registros, setRegistros] = useState([]);
  const [source, setSource] = useState('supabase');
  const [loading, setLoading] = useState(true);
  const [guardando, setGuardando] = useState(false);

  // Filtros del historial
  const [busqueda, setBusqueda] = useState('');
  const [filtroFecha, setFiltroFecha] = useState('');
  const [filtroSede, setFiltroSede] = useState('TODAS');

  // Formulario del analista
  const [form, setForm] = useState({
    fecha: getHoyISO(),
    personaAtendida: '',
    departamento: '',
    sucursal: 'MCBO',
    idActivo: '',
    categoria: 'Soporte Técnico',
    actividadRaw: '',
  });
  const [autoDetectInfo, setAutoDetectInfo] = useState(null);

  const personasUnificadas = useMemo(
    () => construirDirectorioUnificado(directorio, data),
    [directorio, data]
  );

  const cargarBitacora = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchBitacoraDiariaIT();
      setRegistros(res.rows || []);
      setSource(res.source || 'supabase');
    } catch (err) {
      toast.error(`Error cargando bitácora diaria: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarBitacora();
  }, [cargarBitacora]);

  // Detección automática de persona → departamento / sede / equipo
  const aplicarDeteccionPersona = (nombreVal, textoVal) => {
    const detected = detectarPersonaEnTexto(nombreVal, textoVal, personasUnificadas);
    if (detected) {
      setAutoDetectInfo(detected);
      setForm((prev) => ({
        ...prev,
        personaAtendida: nombreVal || detected.nombre,
        departamento: detected.departamento || prev.departamento,
        sucursal: detected.sucursal || prev.sucursal,
        idActivo: detected.equipos?.[0]?.id_activo || prev.idActivo,
      }));
    } else {
      setAutoDetectInfo(null);
    }
  };

  // Corrección ortográfica y formateo en tiempo real
  const previewCorreccion = useMemo(
    () => corregirYFormatearBitacora(form.actividadRaw),
    [form.actividadRaw]
  );

  const handleGuardar = async (e) => {
    e.preventDefault();
    if (!form.actividadRaw.trim()) {
      toast.error('Escribe al menos una actividad realizada.');
      return;
    }

    // Re-evaluar detección por si el analista solo mencionó a la persona en el texto
    const detected = detectarPersonaEnTexto(form.personaAtendida, form.actividadRaw, personasUnificadas);
    const personaFinal = (form.personaAtendida || detected?.nombre || 'GENERAL').trim().toUpperCase();
    const deptoFinal = (form.departamento || detected?.departamento || 'SIN ASIGNAR').trim().toUpperCase();
    const sedeFinal = form.sucursal || detected?.sucursal || 'MCBO';
    const activoFinal = (form.idActivo || detected?.equipos?.[0]?.id_activo || '').trim().toUpperCase();

    const { textoCorregido, correcciones } = corregirYFormatearBitacora(form.actividadRaw);

    setGuardando(true);
    try {
      const res = await createBitacoraDiariaIT({
        fecha: form.fecha || getHoyISO(),
        analista: ejecutadoPor,
        persona_atendida: personaFinal,
        departamento: deptoFinal,
        sucursal: sedeFinal,
        id_activo: activoFinal || null,
        categoria: form.categoria,
        texto_original: form.actividadRaw.trim(),
        actividad_formateada: textoCorregido,
        correcciones_aplicadas: correcciones,
      });

      setRegistros((prev) => [res.row, ...prev]);
      setSource(res.source);
      setForm((prev) => ({
        ...prev,
        personaAtendida: '',
        departamento: '',
        idActivo: '',
        actividadRaw: '',
      }));
      setAutoDetectInfo(null);
      toast.success(
        correcciones > 0
          ? `Bitácora guardada con ${correcciones} corrección(es) ortográfica(s).`
          : 'Bitácora guardada correctamente.'
      );
    } catch (err) {
      toast.error(`Error guardando bitácora: ${err.message}`);
    } finally {
      setGuardando(false);
    }
  };

  const handleEliminar = async (id) => {
    try {
      await deleteBitacoraDiariaIT(id);
      setRegistros((prev) => prev.filter((r) => r.id !== id));
      toast.success('Registro eliminado.');
    } catch (err) {
      toast.error(`No se pudo eliminar: ${err.message}`);
    }
  };

  const registrosFiltrados = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return registros.filter((r) => {
      if (filtroSede !== 'TODAS' && r.sucursal !== filtroSede) return false;
      if (filtroFecha && r.fecha !== filtroFecha) return false;
      if (q) {
        const blob = `${r.persona_atendida} ${r.departamento} ${r.sucursal} ${r.id_activo || ''} ${r.categoria} ${r.actividad_formateada} ${r.analista}`.toLowerCase();
        if (!blob.includes(q)) return false;
      }
      return true;
    });
  }, [registros, busqueda, filtroFecha, filtroSede]);

  const exportarExcelBitacora = async () => {
    if (registrosFiltrados.length === 0) {
      toast.error('No hay registros para exportar.');
      return;
    }
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Bitácora Diaria IT');
    ws.mergeCells('A1:H1');
    ws.getCell('A1').value = 'TOTAL CLEAN, C.A. — BITÁCORA DIARIA DE ACTIVIDADES DE SOPORTE IT';
    ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    ws.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 30;

    ws.addRow(['FECHA', 'ANALISTA', 'PERSONA ATENDIDA', 'DEPARTAMENTO', 'SEDE', 'ID ACTIVO', 'CATEGORÍA', 'ACTIVIDAD REALIZADA (FORMATO LIMPIO)']);
    const hdr = ws.getRow(2);
    hdr.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    hdr.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    hdr.alignment = { horizontal: 'center', vertical: 'middle' };
    hdr.height = 24;

    registrosFiltrados.forEach((r) => {
      const row = ws.addRow([
        r.fecha,
        r.analista,
        r.persona_atendida,
        r.departamento,
        r.sucursal,
        r.id_activo || '—',
        r.categoria,
        r.actividad_formateada,
      ]);
      row.getCell(8).alignment = { wrapText: true, vertical: 'top' };
    });

    ws.columns = [
      { width: 13 },
      { width: 22 },
      { width: 24 },
      { width: 24 },
      { width: 16 },
      { width: 15 },
      { width: 22 },
      { width: 65 },
    ];

    const buffer = await wb.xlsx.writeBuffer();
    saveAs(new Blob([buffer]), `Bitacora_Diaria_IT_${getHoyISO()}.xlsx`);
    toast.success('Excel de Bitácora Diaria exportado.');
  };

  const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 5 };
  const labelStyle = { fontSize: '0.73rem', fontWeight: 700, color: 'var(--it-text-muted)', display: 'block' };
  const fullInputStyle = { width: '100%', boxSizing: 'border-box' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <datalist id="it-bitacora-personas-list">
        {personasUnificadas.map((p) => (
          <option key={p.key} value={p.nombre}>
            {p.departamento} • {p.sucursal}
          </option>
        ))}
      </datalist>

      {/* Formulario de Registro Organizado */}
      <form className="it-card" style={{ padding: 22 }} onSubmit={handleGuardar}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingBottom: 14, marginBottom: 16, borderBottom: '1px solid var(--it-border)' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--it-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardList size={19} color="#2563eb" />
              Bitácora Diaria de Actividades — Soporte IT
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--it-text-muted)' }}>
              Registra tus actividades del día. El sistema <strong>corrige la ortografía automáticamente</strong> y detecta departamento, sede y equipo de la persona atendida.
            </p>
          </div>
          {source === 'local' && (
            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#92400e', background: 'rgba(245,158,11,0.14)', border: '1px solid rgba(217,119,6,0.28)', padding: '5px 11px', borderRadius: 999 }}>
              Modo local (ejecuta el SQL 20261221_it_bitacora_diaria.sql para sincronizar en la nube)
            </span>
          )}
        </div>

        {/* Fila 1: Datos de la atención (3 columnas limpias) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14, marginBottom: 14 }}>
          <div style={fieldStyle}>
            <label style={labelStyle}>Fecha de la Actividad</label>
            <input type="date" className="it-input" style={fullInputStyle} value={form.fecha} onChange={(e) => setForm((p) => ({ ...p, fecha: e.target.value }))} />
          </div>
          <div style={fieldStyle}>
            <label style={labelStyle}>Persona Atendida (autodetecta Dpto. y Sede)</label>
            <input
              className="it-input"
              style={fullInputStyle}
              list="it-bitacora-personas-list"
              value={form.personaAtendida}
              onChange={(e) => {
                const val = e.target.value;
                setForm((p) => ({ ...p, personaAtendida: val }));
                aplicarDeteccionPersona(val, form.actividadRaw);
              }}
              placeholder="Ej. Karola Domínguez..."
            />
          </div>
          <div style={fieldStyle}>
            <label style={labelStyle}>Categoría del Soporte</label>
            <select className="it-select" style={fullInputStyle} value={form.categoria} onChange={(e) => setForm((p) => ({ ...p, categoria: e.target.value }))}>
              {CATEGORIAS_ACTIVIDAD.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>Departamento / Gerencia</label>
            <input
              className="it-input"
              style={fullInputStyle}
              value={form.departamento}
              onChange={(e) => setForm((p) => ({ ...p, departamento: e.target.value }))}
              placeholder="Detectado automáticamente..."
            />
          </div>
          <div style={fieldStyle}>
            <label style={labelStyle}>Sede / Ubicación</label>
            <select className="it-select" style={fullInputStyle} value={form.sucursal} onChange={(e) => setForm((p) => ({ ...p, sucursal: e.target.value }))}>
              <option value="MCBO">MCBO (Maracaibo)</option>
              <option value="CAMPO BOSCAN">CAMPO BOSCÁN</option>
            </select>
          </div>
          <div style={fieldStyle}>
            <label style={labelStyle}>ID Activo Atendido (opcional)</label>
            <input
              className="it-input"
              style={{ ...fullInputStyle, fontFamily: 'monospace', fontWeight: 700 }}
              value={form.idActivo}
              onChange={(e) => setForm((p) => ({ ...p, idActivo: e.target.value.toUpperCase() }))}
              placeholder="Ej. TC-LAP-001"
            />
          </div>
        </div>

        {/* Badge de detección automática */}
        {autoDetectInfo && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
              padding: '9px 13px',
              marginBottom: 14,
              borderRadius: 10,
              background: 'rgba(16,185,129,0.1)',
              border: '1px solid rgba(16,185,129,0.3)',
              fontSize: '0.78rem',
              color: '#065f46',
              fontWeight: 600,
            }}
          >
            <CheckCircle2 size={15} />
            <span>Detectado automáticamente: <strong>{autoDetectInfo.nombre}</strong></span>
            <span>• Dpto.: <strong>{autoDetectInfo.departamento}</strong></span>
            <span>• Sede: <strong>{autoDetectInfo.sucursal}</strong></span>
            {autoDetectInfo.equipos?.[0]?.id_activo && (
              <span>• Equipo: <strong>{autoDetectInfo.equipos[0].id_activo}</strong></span>
            )}
          </div>
        )}

        {/* Área de texto + Vista previa en vivo */}
        <div style={{ ...fieldStyle, marginBottom: 14 }}>
          <label style={labelStyle}>Actividades Realizadas (puedes escribir una por línea; al guardar se ordena y corrige la ortografía)</label>
          <textarea
            className="it-input"
            rows={4}
            style={{ width: '100%', boxSizing: 'border-box', resize: 'vertical', lineHeight: 1.55, padding: '10px 12px' }}
            value={form.actividadRaw}
            onChange={(e) => {
              const val = e.target.value;
              setForm((p) => ({ ...p, actividadRaw: val }));
              if (!form.personaAtendida) {
                aplicarDeteccionPersona('', val);
              }
            }}
            placeholder="Ej. se le hiso mantenimineto a la labtop y se configuro la inpresora en red, quedo funcionando bien"
          />
        </div>

        {/* Vista previa corregida en vivo */}
        {previewCorreccion.textoCorregido && (
          <div
            style={{
              padding: '13px 15px',
              marginBottom: 16,
              borderRadius: 12,
              background: 'rgba(37,99,235,0.06)',
              border: '1.5px solid rgba(37,99,235,0.28)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 800, color: '#1d4ed8', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Sparkles size={14} /> Vista Previa Limpia (así se guardará en la bitácora)
              </span>
              {previewCorreccion.correcciones > 0 && (
                <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#15803d', background: 'rgba(22,163,74,0.12)', padding: '3px 9px', borderRadius: 999 }}>
                  {previewCorreccion.correcciones} corrección(es) ortográfica(s) aplicada(s)
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.87rem', color: 'var(--it-text)', whiteSpace: 'pre-line', lineHeight: 1.6, fontWeight: 500 }}>
              {previewCorreccion.textoCorregido}
            </div>
            {previewCorreccion.cambios.length > 0 && (
              <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {previewCorreccion.cambios.map((c, idx) => (
                  <span key={idx} style={{ fontSize: '0.68rem', color: '#475569', background: 'var(--it-surface)', border: '1px solid var(--it-border)', padding: '2px 7px', borderRadius: 6 }}>
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="it-btn it-btn-primary" disabled={guardando}>
            <Send size={15} /> {guardando ? 'Guardando...' : 'Guardar en Bitácora Diaria'}
          </button>
        </div>
      </form>

      {/* Historial ordenado y limpio */}
      <div className="it-card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingBottom: 14, marginBottom: 14, borderBottom: '1px solid var(--it-border)' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: 'var(--it-text)' }}>
              Historial de Bitácora Diaria ({registrosFiltrados.length})
            </h4>
            <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--it-text-muted)' }}>
              Actividades registradas con ortografía corregida y clasificación por sede/departamento.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                className="it-input"
                style={{ paddingLeft: 30, width: 220 }}
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar persona, dpto., detalle..."
              />
            </div>
            <input type="date" className="it-input" style={{ width: 155 }} value={filtroFecha} onChange={(e) => setFiltroFecha(e.target.value)} />
            <select className="it-select" style={{ width: 150 }} value={filtroSede} onChange={(e) => setFiltroSede(e.target.value)}>
              <option value="TODAS">Todas las Sedes</option>
              <option value="MCBO">MCBO</option>
              <option value="CAMPO BOSCAN">Campo Boscán</option>
            </select>
            <button type="button" className="it-btn it-btn-ghost" onClick={exportarExcelBitacora}>
              <Download size={14} /> Exportar Excel
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: 28, textAlign: 'center', color: 'var(--it-text-muted)', fontSize: '0.85rem' }}>Cargando bitácora...</div>
        ) : registrosFiltrados.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: 'var(--it-text-muted)', fontSize: '0.85rem', border: '1px dashed var(--it-border)', borderRadius: 12 }}>
            No hay actividades registradas con los filtros actuales.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {registrosFiltrados.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: '14px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--it-border)',
                  borderLeft: '4px solid #2563eb',
                  background: 'var(--it-surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 800, color: '#1d4ed8', background: 'rgba(37,99,235,0.1)', padding: '3px 9px', borderRadius: 999 }}>
                      <Calendar size={12} /> {r.fecha}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.84rem', fontWeight: 800, color: 'var(--it-text)' }}>
                      <User size={13} color="#0ea5e9" /> {r.persona_atendida}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 700, color: '#475569', background: 'rgba(148,163,184,0.14)', padding: '2px 9px', borderRadius: 999 }}>
                      <Building2 size={12} /> {r.departamento}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.74rem', fontWeight: 700, color: '#0f766e', background: 'rgba(15,118,110,0.1)', padding: '2px 9px', borderRadius: 999 }}>
                      <MapPin size={12} /> {r.sucursal}
                    </span>
                    {r.id_activo && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', fontWeight: 800, color: '#2563eb', fontFamily: 'monospace' }}>
                        <Laptop size={12} /> {r.id_activo}
                      </span>
                    )}
                    <span style={{ fontSize: '0.71rem', fontWeight: 700, color: '#7c3aed', background: 'rgba(124,58,237,0.1)', padding: '2px 9px', borderRadius: 999 }}>
                      {r.categoria}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--it-text-muted)' }}>Analista: <strong>{r.analista}</strong></span>
                    <button
                      type="button"
                      onClick={() => handleEliminar(r.id)}
                      title="Eliminar registro"
                      style={{ border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: '0.87rem', color: 'var(--it-text)', whiteSpace: 'pre-line', lineHeight: 1.6 }}>
                  {r.actividad_formateada}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
