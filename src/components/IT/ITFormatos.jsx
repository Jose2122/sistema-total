import React, { useState, useMemo } from 'react';
import jsPDF from 'jspdf';
import toast from 'react-hot-toast';
import {
  FileText,
  Download,
  Printer,
  UserCheck,
  Laptop,
  LogOut,
  CheckSquare,
  Sparkles,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { construirDirectorioUnificado } from '../../utils/itBitacoraFormatter';

const getHoyISO = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  const local = new Date(now.getTime() - offset * 60 * 1000);
  return local.toISOString().split('T')[0];
};

const formatFechaDMY = (iso) => {
  if (!iso) return '___ / ___ / 2026';
  const parts = String(iso).split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]} / ${parts[1]} / ${parts[0]}`;
};

const sumarDiasISO = (iso, dias) => {
  if (!iso) return '';
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + dias);
  return d.toISOString().split('T')[0];
};

async function cargarLogoBase64() {
  try {
    const resp = await fetch('/logo-tc-azul.png');
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (!dataUrl) return null;
    const dims = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth || 300, h: img.naturalHeight || 100 });
      img.onerror = () => resolve({ w: 300, h: 100 });
      img.src = dataUrl;
    });
    return { dataUrl, ...dims };
  } catch {
    return null;
  }
}

function dibujarEncabezadoOficialPDF(doc, logoInfo, tituloL1, tituloL2, codigo, version = '1.6', vigencia = 'Diciembre 2026') {
  const pageW = doc.internal.pageSize.getWidth();
  const m = 12;
  const boxW = pageW - m * 2;
  const headerH = 26;
  const col1W = 48;
  const col3W = 46;
  const col2W = boxW - col1W - col3W;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.setFillColor(255, 255, 255);
  doc.rect(m, m, boxW, headerH, 'FD');
  doc.line(m + col1W, m, m + col1W, m + headerH);
  doc.line(m + col1W + col2W, m, m + col1W + col2W, m + headerH);

  // Columna 1: Empresa + Logo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('TOTAL CLEAN, C.A.', m + col1W / 2, m + 4.8, { align: 'center' });

  if (logoInfo?.dataUrl) {
    const maxW = 34;
    const maxH = 12.5;
    const ratio = logoInfo.w / logoInfo.h;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    doc.addImage(logoInfo.dataUrl, 'PNG', m + (col1W - drawW) / 2, m + 6.5 + (maxH - drawH) / 2, drawW, drawH);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Coord. Optimización / Soporte IT', m + col1W / 2, m + headerH - 2, { align: 'center' });

  // Columna 2: Título
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 35, 66);
  doc.text(tituloL1, m + col1W + col2W / 2, m + 11.5, { align: 'center' });
  if (tituloL2) {
    doc.text(tituloL2, m + col1W + col2W / 2, m + 17.2, { align: 'center' });
  }

  // Columna 3: Código / Versión / Vigencia
  const c3X = m + col1W + col2W;
  doc.line(c3X, m + 8.5, m + boxW, m + 8.5);
  doc.line(c3X, m + 17, m + boxW, m + 17);

  doc.setFontSize(7.5);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.text('Código:', c3X + 2.5, m + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text(codigo, c3X + 14.5, m + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Versión:', c3X + 2.5, m + 14);
  doc.setFont('helvetica', 'normal');
  doc.text(version, c3X + 15.5, m + 14);

  doc.setFont('helvetica', 'bold');
  doc.text('Vigencia:', c3X + 2.5, m + 22.5);
  doc.setFont('helvetica', 'normal');
  doc.text(vigencia, c3X + 16.5, m + 22.5);

  return m + headerH + 4;
}

const PLAZO_DIAS_MAP = {
  '24h': 1,
  '72h': 3,
  '7 Días': 7,
  '15 Días': 15,
  '30 Días': 30,
};

export default function ITFormatos({ data, directorio }) {
  const [formatoActivo, setFormatoActivo] = useState('FOR-TI-001'); // 'FOR-TI-001' | 'FOR-TI-003'
  const [exportando, setExportando] = useState(false);

  const personasUnificadas = useMemo(
    () => construirDirectorioUnificado(directorio, data),
    [directorio, data]
  );

  // ============================================================================
  // ESTADO FOR-TI-001 — SOLICITUD DE EQUIPO TECNOLÓGICO
  // ============================================================================
  const [solForm, setSolForm] = useState({
    numero: '001',
    fecha: getHoyISO(),
    jefeSolicitante: '',
    gerenciaDpto: '',
    usuarioCargo: '',
    sede: 'MCBO',
    tipoIngreso: 'Nuevo', // 'Nuevo' | 'Reemplazo'
    idActivoRef: '',
    modeloRef: '',
    // Checklist Sección 2
    ofimatica: true,
    sistemasCorp: true,
    excelAvanzado: false,
    disenoMultimedia: false,
    ingenieriaCad: false,
    sistemasTi: false,
    movilidadLaptop: false,
    redTipo: 'Punto Cableado', // 'Punto Cableado' | 'Sin cable (Requiere Wi-Fi)'
    // Dictamen Sección 3
    perfilAsignado: 'Perfil A', // 'Perfil A' | 'Perfil B' | 'Perfil C'
    modalidad: 'PC', // 'PC' | 'Laptop'
    atencion: 'Compra', // 'Stock IT' | 'Compra'
    kitPcCpu: true,
    kitPcMonitor: true,
    kitPcTecladoMouse: true,
    kitPcUps: true,
    kitPcWifi: 'NO',
    kitLapCargador: false,
    kitLapBolso: false,
    kitLapMouse: false,
    especificacionesMinimas: '',
  });

  const handleSeleccionarJefeSol = (nombre) => {
    const match = personasUnificadas.find((p) => p.nombre === nombre.toUpperCase());
    setSolForm((prev) => ({
      ...prev,
      jefeSolicitante: nombre,
      gerenciaDpto: match?.gerencia || match?.departamento || prev.gerenciaDpto,
      sede: match?.sucursal || prev.sede,
    }));
  };

  const handleSeleccionarUsuarioSol = (nombre) => {
    const match = personasUnificadas.find((p) => p.nombre === nombre.toUpperCase());
    const eqPrincipal = match?.equipos?.[0] || null;
    setSolForm((prev) => ({
      ...prev,
      usuarioCargo: match ? `${match.nombre}${match.rol ? ` — ${match.rol}` : ''}` : nombre,
      gerenciaDpto: prev.gerenciaDpto || match?.gerencia || match?.departamento || '',
      sede: match?.sucursal || prev.sede,
      idActivoRef: eqPrincipal?.id_activo || prev.idActivoRef,
      modeloRef: eqPrincipal ? `${eqPrincipal.marca} ${eqPrincipal.modelo}`.trim() : prev.modeloRef,
    }));
  };

  const toggleActividadSol = (campo) => {
    setSolForm((prev) => {
      const next = { ...prev, [campo]: !prev[campo] };
      // Sugerencia automática de Perfil y Modalidad según actividades
      if (next.ingenieriaCad || next.disenoMultimedia || next.sistemasTi) {
        next.perfilAsignado = 'Perfil C';
      } else if (next.excelAvanzado) {
        next.perfilAsignado = 'Perfil B';
      } else {
        next.perfilAsignado = 'Perfil A';
      }
      if (next.movilidadLaptop) {
        next.modalidad = 'Laptop';
        next.kitLapCargador = true;
        next.kitLapBolso = true;
        next.kitLapMouse = true;
      }
      return next;
    });
  };

  // ============================================================================
  // ESTADO FOR-TI-003 — ORDEN DE SALIDA EXTERNA DE EQUIPOS TECNOLÓGICOS
  // ============================================================================
  const [osForm, setOsForm] = useState({
    numero: '001',
    fechaEmision: getHoyISO(),
    nombreCustodio: '',
    cedulaCustodio: '',
    cargoDpto: '',
    sedeOrigen: 'MCBO',
    tipoEquipo: 'LAP', // 'LAP' | 'PRY' | 'Otro'
    idActivo: '',
    marcaModelo: '',
    serial: '',
    accCargador: true,
    accBolso: true,
    accMouse: false,
    accOtro: '',
    destinoMotivo: '',
    plazo: '7 Días',
    fechaSalida: getHoyISO(),
    horaSalida: '08:00',
    fechaVence: sumarDiasISO(getHoyISO(), 7),
    horaVence: '17:00',
    jefeDirecto: '',
    cedulaJefe: '',
  });

  const equiposCustodio = useMemo(() => {
    const match = personasUnificadas.find(
      (p) => p.nombre === String(osForm.nombreCustodio || '').trim().toUpperCase()
    );
    return match?.equipos || [];
  }, [osForm.nombreCustodio, personasUnificadas]);

  const handleSeleccionarCustodioOS = (nombre) => {
    const match = personasUnificadas.find((p) => p.nombre === nombre.toUpperCase());
    if (!match) {
      setOsForm((prev) => ({ ...prev, nombreCustodio: nombre }));
      return;
    }
    // Priorizar laptop si tiene una asignada
    const eqPortatil =
      match.equipos.find((e) => String(e.tipo || '').toUpperCase().includes('LAP')) ||
      match.equipos[0] ||
      null;

    const tipoDetectado = eqPortatil
      ? String(eqPortatil.tipo || '').toUpperCase().includes('LAP')
        ? 'LAP'
        : String(eqPortatil.tipo || '').toUpperCase().includes('PROY')
          ? 'PRY'
          : 'Otro'
      : 'LAP';

    setOsForm((prev) => ({
      ...prev,
      nombreCustodio: match.nombre,
      cargoDpto: match.rol ? `${match.rol} / ${match.departamento}` : match.departamento,
      sedeOrigen: match.sucursal || prev.sedeOrigen,
      tipoEquipo: tipoDetectado,
      idActivo: eqPortatil?.id_activo || '',
      marcaModelo: eqPortatil ? `${eqPortatil.marca || ''} ${eqPortatil.modelo || ''}`.trim() : '',
      serial: eqPortatil?.serial || '',
    }));
  };

  const handleCambiarEquipoOS = (idActivoSel) => {
    const eq = equiposCustodio.find((e) => e.id_activo === idActivoSel);
    if (!eq) return;
    setOsForm((prev) => ({
      ...prev,
      idActivo: eq.id_activo,
      marcaModelo: `${eq.marca || ''} ${eq.modelo || ''}`.trim(),
      serial: eq.serial || '',
      tipoEquipo: String(eq.tipo || '').toUpperCase().includes('LAP') ? 'LAP' : 'Otro',
    }));
  };

  const handleCambiarPlazoOS = (nuevoPlazo) => {
    const dias = PLAZO_DIAS_MAP[nuevoPlazo] || 7;
    setOsForm((prev) => ({
      ...prev,
      plazo: nuevoPlazo,
      fechaVence: sumarDiasISO(prev.fechaSalida || getHoyISO(), dias),
    }));
  };

  // ============================================================================
  // GENERADOR PDF FOR-TI-001 (SOLICITUD DE EQUIPO TECNOLÓGICO)
  // ============================================================================
  const exportarPDFSolicitud = async () => {
    setExportando(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      const pageW = doc.internal.pageSize.getWidth();
      const m = 12;
      const boxW = pageW - m * 2;
      const halfW = boxW / 2;
      const logoInfo = await cargarLogoBase64();

      let y = dibujarEncabezadoOficialPDF(
        doc,
        logoInfo,
        'SOLICITUD DE EQUIPO TECNOLÓGICO Y',
        'CHECKLIST DE PERFIL OPERATIVO',
        'FOR-TI-001',
        '1.6',
        'Diciembre 2026'
      );

      // Línea de correlativo y fecha
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 35, 66);
      const nroTexto = `N° SOLICITUD: SOL-TI-2026-${solForm.numero || '_____'}   |   FECHA: ${formatFechaDMY(solForm.fecha)}`;
      doc.text(nroTexto, pageW - m, y + 2, { align: 'right' });
      y += 6;

      // Helper para barras de sección
      const drawSectionBar = (titulo, fillRgb = [226, 232, 240]) => {
        doc.setFillColor(...fillRgb);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.3);
        doc.rect(m, y, boxW, 6.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 35, 66);
        doc.text(titulo, m + 2.5, y + 4.5);
        y += 6.5;
      };

      const chk = (val) => (val ? '[X]' : '[  ]');

      // SECCIÓN 1
      drawSectionBar('1. DATOS DEL ÁREA SOLICITANTE Y PUESTO', [226, 236, 248]);
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, halfW, 9.5, 'FD');
      doc.rect(m + halfW, y, halfW, 9.5, 'FD');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text('Gerencia / Dpto.:', m + 2.5, y + 6);
      doc.setFont('helvetica', 'normal');
      doc.text(solForm.gerenciaDpto || '______________________________', m + 29, y + 6);

      doc.setFont('helvetica', 'bold');
      doc.text('Jefe Solicitante:', m + halfW + 2.5, y + 6);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 35, 66);
      doc.text(solForm.jefeSolicitante || '______________________________', m + halfW + 27, y + 6);
      y += 9.5;

      // Fila 2 Sección 1 — Resaltando NOMBRE DE LA PERSONA
      doc.setFillColor(248, 250, 252);
      doc.rect(m, y, halfW, 10.5, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(m + halfW, y, halfW, 10.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('USUARIO / CARGO:', m + 2.5, y + 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 35, 66);
      doc.text(solForm.usuarioCargo || '______________________________', m + 2.5, y + 8.6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      const sedeLine = `Sede: ${chk(solForm.sede === 'MCBO')} Mcbo  ${chk(solForm.sede === 'CAMPO BOSCAN')} Boscán   |   ${chk(solForm.tipoIngreso === 'Nuevo')} Nuevo  ${chk(solForm.tipoIngreso === 'Reemplazo')} Reemplazo`;
      doc.text(sedeLine, m + halfW + 2.5, y + 6.5);
      y += 10.5;

      // Si hay equipo de referencia (reemplazo o actual), destacarlo en banda limpia
      if (solForm.idActivoRef || solForm.modeloRef) {
        doc.setFillColor(239, 246, 255);
        doc.rect(m, y, boxW, 8.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 35, 66);
        doc.text(`ID ACTIVO REF.: ${solForm.idActivoRef || 'N/A'}`, m + 3, y + 5.7);
        doc.text(`MODELO REF.: ${solForm.modeloRef || 'N/A'}`, m + halfW + 3, y + 5.7);
        y += 8.5;
      }

      y += 3.5;

      // SECCIÓN 2 — CHECKLIST DE ACTIVIDADES
      drawSectionBar('2. CHECKLIST DE ACTIVIDADES DEL PUESTO (MARQUE LO QUE USARÁ EL USUARIO)', [226, 243, 238]);
      const filasChecklist = [
        [
          `${chk(solForm.ofimatica)} Ofimática Básica: Word, Excel estándar, Correo y PDF.`,
          `${chk(solForm.sistemasCorp)} Sistemas Corporativos: SITC, Saint y Sistema PCP.`,
        ],
        [
          `${chk(solForm.excelAvanzado)} Excel Avanzado / Datos: Macros, Power BI o bases de datos.`,
          `${chk(solForm.disenoMultimedia)} Diseño / Multimedia: Edición de imagen/video, Canva, Adobe.`,
        ],
        [
          `${chk(solForm.ingenieriaCad)} Ingeniería / Planos (CAD): AutoCAD, Civil 3D, MS Project.`,
          `${chk(solForm.sistemasTi)} Sistemas / TI: Desarrollo, redes, servidores o máquinas virtuales.`,
        ],
        [
          `${chk(solForm.movilidadLaptop)} Movilidad (Laptop): Visitas a clientes / traslados frecuentes.`,
          `Red en Puesto: ${chk(solForm.redTipo === 'Punto Cableado')} Punto Cableado  ${chk(solForm.redTipo !== 'Punto Cableado')} Sin cable (Wi-Fi)`,
        ],
      ];

      doc.setFontSize(7.8);
      filasChecklist.forEach(([izq, der]) => {
        doc.setFillColor(255, 255, 255);
        doc.rect(m, y, halfW, 9, 'FD');
        doc.rect(m + halfW, y, halfW, 9, 'FD');
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(15, 23, 42);
        doc.text(doc.splitTextToSize(izq, halfW - 5), m + 2.5, y + 4.2);
        doc.text(doc.splitTextToSize(der, halfW - 5), m + halfW + 2.5, y + 4.2);
        y += 9;
      });

      y += 3.5;

      // SECCIÓN 3 — DICTAMEN TÉCNICO
      drawSectionBar('3. DICTAMEN TÉCNICO SEGÚN ESTÁNDAR POL-TI-005 (EXCLUSIVO IT)', [226, 236, 248]);
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, boxW, 8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Perfil Asignado:  ${chk(solForm.perfilAsignado === 'Perfil A')} Perfil A (Ofimática/SITC/Saint/PCP)    ${chk(solForm.perfilAsignado === 'Perfil B')} Perfil B (Datos)    ${chk(solForm.perfilAsignado === 'Perfil C')} Perfil C (AutoCAD/Diseño/TI)`,
        m + 2.5,
        y + 5.2
      );
      y += 8;

      doc.rect(m, y, halfW, 8, 'FD');
      doc.rect(m + halfW, y, halfW, 8, 'FD');
      doc.text(`Modalidad:  ${chk(solForm.modalidad === 'PC')} PC (TC-PC)    ${chk(solForm.modalidad === 'Laptop')} Laptop (TC-LAP)`, m + 2.5, y + 5.2);
      doc.text(`Atención:  ${chk(solForm.atencion === 'Stock IT')} Stock IT    ${chk(solForm.atencion === 'Compra')} Compra (Dell/HP/Lenovo)`, m + halfW + 2.5, y + 5.2);
      y += 8;

      doc.rect(m, y, halfW, 14, 'FD');
      doc.rect(m + halfW, y, halfW, 14, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('Kit Obligatorio PC:', m + 2.5, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${chk(solForm.kitPcCpu)} CPU   ${chk(solForm.kitPcMonitor)} Monitor   ${chk(solForm.kitPcTecladoMouse)} Teclado y Mouse`, m + 2.5, y + 8.8);
      doc.text(`${chk(solForm.kitPcUps)} UPS   Adaptador Wi-Fi: ${solForm.kitPcWifi}`, m + 2.5, y + 12.6);

      doc.setFont('helvetica', 'bold');
      doc.text('Kit Obligatorio Laptop (Solo excepción):', m + halfW + 2.5, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.text(`${chk(solForm.kitLapCargador)} Laptop + Cargador`, m + halfW + 2.5, y + 8.8);
      doc.text(`${chk(solForm.kitLapBolso)} Estuche / Bolso   ${chk(solForm.kitLapMouse)} Mouse Externo`, m + halfW + 2.5, y + 12.6);
      y += 14;

      doc.rect(m, y, boxW, 14, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('Especificaciones Mínimas Recomendadas para Compra (CPU / RAM / Disco / GPU / UPS):', m + 2.5, y + 4.8);
      doc.setFont('helvetica', 'normal');
      const specLines = doc.splitTextToSize(
        solForm.especificacionesMinimas || '____________________________________________________________________________________________________',
        boxW - 5
      );
      doc.text(specLines, m + 2.5, y + 9.8);
      y += 14 + 3.5;

      // SECCIÓN 4 — APROBACIONES
      drawSectionBar('4. APROBACIONES DE SOLICITUD', [226, 236, 248]);
      const col3 = boxW / 3;
      const titulares = [
        ['1. Gerente / Jefe Solicitante', '(Valida necesidad del puesto)', solForm.jefeSolicitante || '______________________'],
        ['2. Coordinador de Optimización', '(Visto Bueno Técnico y Perfil)', 'José Contreras'],
        ['3. Gerencia General', '(Autoriza Compra / Laptop)', 'Carlos Vega'],
      ];

      titulares.forEach(([t1, t2, nombre], idx) => {
        const cx = m + idx * col3;
        doc.setFillColor(248, 250, 252);
        doc.rect(cx, y, col3, 10, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 35, 66);
        doc.text(t1, cx + col3 / 2, y + 4.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text(t2, cx + col3 / 2, y + 8.5, { align: 'center' });

        doc.setFillColor(255, 255, 255);
        doc.rect(cx, y + 10, col3, 24, 'FD');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text('Firma: ________________________', cx + 3, y + 20);
        doc.setFont('helvetica', 'bold');
        doc.text(`Nombre: ${nombre}`, cx + 3, y + 26);
        doc.setFont('helvetica', 'normal');
        doc.text('Fecha: _____ / _____ / 2026', cx + 3, y + 31.5);
      });
      y += 38;

      // NOTA DE TIEMPO DE COMPRA (10 DÍAS HÁBILES)
      doc.setFillColor(254, 249, 195);
      doc.setDrawColor(217, 119, 6);
      doc.setLineWidth(0.35);
      doc.rect(m, y, boxW, 11, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(146, 64, 14);
      doc.text(
        'NOTA IMPORTANTE: El tiempo estimado de compra y entrega del equipo tecnológico puede demorar hasta diez (10) días hábiles',
        m + 3,
        y + 4.8
      );
      doc.setFont('helvetica', 'normal');
      doc.text(
        'contados a partir de la aprobación final de la Gerencia General y disponibilidad presupuestaria.',
        m + 3,
        y + 9.2
      );

      doc.save(`FOR-TI-001_SOL-TI-2026-${solForm.numero || '001'}.pdf`);
      toast.success('PDF FOR-TI-001 (Solicitud de Equipo) generado.');
    } catch (err) {
      toast.error(`Error generando PDF: ${err.message}`);
    } finally {
      setExportando(false);
    }
  };

  // ============================================================================
  // GENERADOR PDF FOR-TI-003 (ORDEN DE SALIDA EXTERNA)
  // ============================================================================
  const exportarPDFOrdenSalida = async () => {
    setExportando(true);
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' });
      const pageW = doc.internal.pageSize.getWidth();
      const m = 12;
      const boxW = pageW - m * 2;
      const halfW = boxW / 2;
      const logoInfo = await cargarLogoBase64();

      let y = dibujarEncabezadoOficialPDF(
        doc,
        logoInfo,
        'ORDEN DE SALIDA EXTERNA DE',
        'EQUIPOS TECNOLÓGICOS',
        'FOR-TI-003',
        '1.6',
        'Diciembre 2026'
      );

      // Correlativo y fecha
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(15, 35, 66);
      doc.text(
        `N° CONTROL: OS-2026-${osForm.numero || '_____'}   |   FECHA EMISIÓN: ${formatFechaDMY(osForm.fechaEmision)}`,
        pageW - m,
        y + 2,
        { align: 'right' }
      );
      y += 6;

      const drawSectionBar = (titulo, fillRgb = [226, 236, 248]) => {
        doc.setFillColor(...fillRgb);
        doc.setDrawColor(148, 163, 184);
        doc.setLineWidth(0.3);
        doc.rect(m, y, boxW, 6.5, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(15, 35, 66);
        doc.text(titulo, m + 2.5, y + 4.5);
        y += 6.5;
      };

      const chk = (val) => (val ? '[X]' : '[  ]');

      // SECCIÓN 1 — DATOS DEL CUSTODIO (NOMBRE RESALTADO)
      drawSectionBar('1. DATOS DEL TRABAJADOR AUTORIZADO (CUSTODIO)', [226, 236, 248]);
      doc.setFillColor(239, 246, 255);
      doc.rect(m, y, halfW, 11.5, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(m + halfW, y, halfW, 11.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text('NOMBRE Y APELLIDO DEL CUSTODIO:', m + 2.5, y + 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 35, 66);
      doc.text(osForm.nombreCustodio || '______________________________', m + 2.5, y + 9.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('Cédula de Identidad:', m + halfW + 2.5, y + 7);
      doc.setFont('helvetica', 'normal');
      doc.text(`V- ${osForm.cedulaCustodio || '_______________________'}`, m + halfW + 33, y + 7);
      y += 11.5;

      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, halfW, 9, 'FD');
      doc.rect(m + halfW, y, halfW, 9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('Cargo / Dpto.:', m + 2.5, y + 5.8);
      doc.setFont('helvetica', 'normal');
      doc.text(doc.splitTextToSize(osForm.cargoDpto || '_______________________', halfW - 28), m + 24, y + 5.8);

      doc.setFont('helvetica', 'bold');
      doc.text(
        `Sede Origen:  ${chk(osForm.sedeOrigen === 'MCBO')} Mcbo    ${chk(osForm.sedeOrigen === 'CAMPO BOSCAN')} Boscán`,
        m + halfW + 2.5,
        y + 5.8
      );
      y += 9 + 3.5;

      // SECCIÓN 2 — EQUIPO PORTÁTIL AUTORIZADO (ID ACTIVO Y MARCA/MODELO RESALTADOS)
      drawSectionBar('2. EQUIPO PORTÁTIL AUTORIZADO', [226, 243, 238]);

      // Fila 1: Tipo + ID ACTIVO DESTACADO
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, halfW, 12, 'FD');
      doc.setFillColor(239, 246, 255);
      doc.rect(m + halfW, y, halfW, 12, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Tipo:  ${chk(osForm.tipoEquipo === 'LAP')} LAP (Laptop)   ${chk(osForm.tipoEquipo === 'PRY')} PRY (Proyector)   ${chk(osForm.tipoEquipo === 'Otro')} Otro`,
        m + 2.5,
        y + 7.2
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text('ID DEL ACTIVO (CÓDIGO INVENTARIO):', m + halfW + 2.5, y + 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(29, 78, 216);
      doc.text(osForm.idActivo || 'TC-LAP-___', m + halfW + 2.5, y + 9.8);
      y += 12;

      // Fila 2: MARCA / MODELO DESTACADO + Serial
      doc.setFillColor(248, 250, 252);
      doc.rect(m, y, halfW, 11.5, 'FD');
      doc.setFillColor(255, 255, 255);
      doc.rect(m + halfW, y, halfW, 11.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text('MARCA / MODELO:', m + 2.5, y + 4);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 35, 66);
      doc.text(osForm.marcaModelo || '______________________________', m + 2.5, y + 9.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(15, 23, 42);
      doc.text('Serial (S/N):', m + halfW + 2.5, y + 7);
      doc.setFont('helvetica', 'bold');
      doc.text(osForm.serial || '_______________________', m + halfW + 23, y + 7);
      y += 11.5;

      // Fila 3: Accesorios
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, halfW, 9, 'FD');
      doc.rect(m + halfW, y, halfW, 9, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        `Accesorios: ${chk(osForm.accCargador)} Cargador (CRG)  ${chk(osForm.accBolso)} Bolso  ${chk(osForm.accMouse)} Mouse (MOU)`,
        m + 2.5,
        y + 5.8
      );
      doc.setFont('helvetica', 'bold');
      doc.text('Otro:', m + halfW + 2.5, y + 5.8);
      doc.setFont('helvetica', 'normal');
      doc.text(osForm.accOtro || '______________________________', m + halfW + 12.5, y + 5.8);
      y += 9 + 3.5;

      // SECCIÓN 3 — DESTINO, PLAZO Y RENOVACIÓN
      drawSectionBar('3. DESTINO, ALCANCE DEL PLAZO Y RENOVACIÓN', [226, 236, 248]);
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, boxW, 9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('Destino / Motivo Operativo:', m + 2.5, y + 5.8);
      doc.setFont('helvetica', 'normal');
      doc.text(osForm.destinoMotivo || '_____________________________________________________________________', m + 44, y + 5.8);
      y += 9;

      doc.rect(m, y, boxW, 9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text(
        `Alcance del Plazo:  ${chk(osForm.plazo === '24h')} 24h (Mismo día)   ${chk(osForm.plazo === '72h')} 72h (Comisión)   ${chk(osForm.plazo === '7 Días')} 7 Días   ${chk(osForm.plazo === '15 Días')} 15 Días   ${chk(osForm.plazo === '30 Días')} 30 Días`,
        m + 2.5,
        y + 5.8
      );
      y += 9;

      doc.rect(m, y, halfW, 9, 'FD');
      doc.rect(m + halfW, y, halfW, 9, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text(`Salida: ${formatFechaDMY(osForm.fechaSalida)}   Hora: ${osForm.horaSalida || '___:___'}`, m + 2.5, y + 5.8);
      doc.text(`VENCE (RETORNO/RENOV.): ${formatFechaDMY(osForm.fechaVence)}   Hora: ${osForm.horaVence || '___:___'}`, m + halfW + 2.5, y + 5.8);
      y += 9;

      doc.rect(m, y, boxW, 11, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('Renovación:', m + 2.5, y + 4.5);
      doc.setFont('helvetica', 'normal');
      doc.text(
        'Plazos de 24h a 7 días requieren retorno físico al vencer. Plazos de 15 o 30 días pueden renovarse 48h antes de vencer,',
        m + 21,
        y + 4.5
      );
      doc.text('previa revisión física del equipo por Soporte IT.', m + 2.5, y + 8.8);
      y += 11 + 3.5;

      // SECCIÓN 4 — FIRMAS DE AUTORIZACIÓN
      drawSectionBar('4. FIRMAS DE AUTORIZACIÓN', [226, 236, 248]);
      const col3 = boxW / 3;
      const firmasOS = [
        ['1. Trabajador Custodio', '(Acepto custodia y condiciones)', osForm.nombreCustodio || '______________________', `C.I.: V- ${osForm.cedulaCustodio || '________________'}`],
        ['2. Jefe Directo / Gerencia', '(Valida necesidad operativa)', osForm.jefeDirecto || '______________________', `C.I.: V- ${osForm.cedulaJefe || '________________'}`],
        ['3. Coordinador de Optimización', '(Valida registro en Sistema IT)', 'José Contreras', 'Cargo: Coord. de Optimización'],
      ];

      firmasOS.forEach(([t1, t2, nombre, extra], idx) => {
        const cx = m + idx * col3;
        doc.setFillColor(248, 250, 252);
        doc.rect(cx, y, col3, 10, 'FD');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 35, 66);
        doc.text(t1, cx + col3 / 2, y + 4.5, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.text(t2, cx + col3 / 2, y + 8.5, { align: 'center' });

        doc.setFillColor(255, 255, 255);
        doc.rect(cx, y + 10, col3, 24, 'FD');
        doc.setFontSize(7.8);
        doc.setTextColor(15, 23, 42);
        doc.text('Firma: ________________________', cx + 3, y + 19.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Nombre: ${nombre}`, cx + 3, y + 25.5);
        doc.setFont('helvetica', 'normal');
        doc.text(extra, cx + 3, y + 31);
      });
      y += 37.5;

      // SECCIÓN 5 — CONTROL DE VIGILANCIA
      drawSectionBar('5. CONTROL DE VIGILANCIA EN PORTERÍA', [226, 236, 248]);
      doc.setFillColor(255, 255, 255);
      doc.rect(m, y, 42, 8.5, 'FD');
      doc.rect(m + 42, y, boxW - 42, 8.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('SALIDA (EGRESO)', m + 2.5, y + 5.6);
      doc.setFont('helvetica', 'normal');
      doc.text('ID y Serial ok: [  ] SÍ  |  Fecha: ___/___/2026  Hora: ___:___   Vigilante: ______________________', m + 44.5, y + 5.6);
      y += 8.5;

      doc.rect(m, y, 42, 8.5, 'FD');
      doc.rect(m + 42, y, boxW - 42, 8.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.text('RETORNO (INGRESO)', m + 2.5, y + 5.6);
      doc.setFont('helvetica', 'normal');
      doc.text('Equipo ok: [  ] SÍ       |  Fecha: ___/___/2026  Hora: ___:___   Vigilante: ______________________', m + 44.5, y + 5.6);
      y += 11;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(71, 85, 105);
      doc.text(
        'NOTA: Orden personal e intransferible. Si está vencida o sin las 3 firmas, Vigilancia retendrá el equipo en portería. Prohibido dejar equipos dentro de vehículos estacionados.',
        m,
        y,
        { maxWidth: boxW }
      );

      doc.save(`FOR-TI-003_OS-2026-${osForm.numero || '001'}_${(osForm.idActivo || 'EQUIPO').replace(/\s+/g, '_')}.pdf`);
      toast.success('PDF FOR-TI-003 (Orden de Salida) generado.');
    } catch (err) {
      toast.error(`Error generando PDF: ${err.message}`);
    } finally {
      setExportando(false);
    }
  };

  const fieldStyle = { display: 'flex', flexDirection: 'column', gap: 5 };
  const labelStyle = { fontSize: '0.73rem', fontWeight: 700, color: 'var(--it-text-muted)', display: 'block' };
  const fullInputStyle = { width: '100%', boxSizing: 'border-box' };

  const sheetSectionBarStyle = {
    background: '#f1f5f9',
    border: '1px solid #cbd5e1',
    borderLeft: '4px solid #0f172a',
    padding: '6px 10px',
    fontSize: '0.78rem',
    fontWeight: 800,
    color: '#0f172a',
    letterSpacing: '0.02em',
    textTransform: 'uppercase',
    marginTop: 14,
  };

  const sheetTableStyle = {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: '0.8rem',
    color: '#0f172a',
  };

  const tdLabelStyle = {
    border: '1px solid #cbd5e1',
    padding: '7px 10px',
    background: '#f8fafc',
    fontWeight: 700,
    color: '#334155',
    width: '20%',
  };

  const tdValStyle = {
    border: '1px solid #cbd5e1',
    padding: '7px 10px',
    background: '#ffffff',
    color: '#0f172a',
    width: '30%',
  };

  const markBox = (checked) => (
    <span
      style={{
        display: 'inline-block',
        width: 14,
        height: 14,
        lineHeight: '13px',
        textAlign: 'center',
        border: '1.5px solid #0f172a',
        borderRadius: 2,
        marginRight: 5,
        fontSize: '0.7rem',
        fontWeight: 900,
        background: checked ? '#0f172a' : '#ffffff',
        color: checked ? '#ffffff' : '#0f172a',
        verticalAlign: 'middle',
      }}
    >
      {checked ? '✓' : ''}
    </span>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Selector de Formato */}
      <div className="it-card it-no-print" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--it-text)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={19} color="#2563eb" />
              Formatos Oficiales de Soporte IT
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: 'var(--it-text-muted)' }}>
              Autocompletado inteligente desde el directorio de personal e inventario de activos.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`it-btn ${formatoActivo === 'FOR-TI-001' ? 'it-btn-primary' : 'it-btn-ghost'}`}
              onClick={() => setFormatoActivo('FOR-TI-001')}
            >
              <CheckSquare size={15} /> FOR-TI-001 • Solicitud de Equipo
            </button>
            <button
              type="button"
              className={`it-btn ${formatoActivo === 'FOR-TI-003' ? 'it-btn-primary' : 'it-btn-ghost'}`}
              onClick={() => setFormatoActivo('FOR-TI-003')}
            >
              <LogOut size={15} /> FOR-TI-003 • Orden de Salida
            </button>
          </div>
        </div>
      </div>

      {/* Datalist global de personas */}
      <datalist id="it-formatos-personas-list">
        {personasUnificadas.map((p) => (
          <option key={p.key} value={p.nombre}>
            {p.departamento} ({p.sucursal})
          </option>
        ))}
      </datalist>

      {/* ===================================================================== */}
      {/* FOR-TI-001 — SOLICITUD DE EQUIPO TECNOLÓGICO */}
      {/* ===================================================================== */}
      {formatoActivo === 'FOR-TI-001' && (
        <div className="it-formatos-split">
          <div className="it-card it-no-print it-formatos-form-col" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid var(--it-border)' }}>
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#2563eb', background: 'rgba(37,99,235,0.1)', padding: '2px 8px', borderRadius: 999 }}>
                  FOR-TI-001 • v1.6
                </span>
                <h4 style={{ margin: '5px 0 0', fontSize: '0.96rem', fontWeight: 800, color: 'var(--it-text)' }}>
                  Datos de Solicitud
                </h4>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="it-btn it-btn-ghost" onClick={() => window.print()} style={{ padding: '6px 10px', fontSize: '0.76rem' }}>
                  <Printer size={14} /> Imprimir
                </button>
                <button type="button" className="it-btn it-btn-primary" disabled={exportando} onClick={exportarPDFSolicitud} style={{ padding: '6px 11px', fontSize: '0.76rem' }}>
                  <Download size={14} /> {exportando ? 'PDF...' : 'PDF'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div style={fieldStyle}>
                <label style={labelStyle}>N° Solicitud</label>
                <input className="it-input" style={fullInputStyle} value={solForm.numero} onChange={(e) => setSolForm((p) => ({ ...p, numero: e.target.value }))} placeholder="001" />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Fecha</label>
                <input type="date" className="it-input" style={fullInputStyle} value={solForm.fecha} onChange={(e) => setSolForm((p) => ({ ...p, fecha: e.target.value }))} />
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Jefe Solicitante (autocompleta Gerencia y Sede)</label>
                <input
                  className="it-input"
                  style={fullInputStyle}
                  list="it-formatos-personas-list"
                  value={solForm.jefeSolicitante}
                  onChange={(e) => handleSeleccionarJefeSol(e.target.value)}
                  placeholder="Buscar jefe / gerente..."
                />
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Gerencia / Departamento</label>
                <input className="it-input" style={fullInputStyle} value={solForm.gerenciaDpto} onChange={(e) => setSolForm((p) => ({ ...p, gerenciaDpto: e.target.value }))} placeholder="Autocompletado..." />
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Usuario / Cargo (Persona beneficiaria)</label>
                <input
                  className="it-input"
                  style={fullInputStyle}
                  list="it-formatos-personas-list"
                  value={solForm.usuarioCargo}
                  onChange={(e) => handleSeleccionarUsuarioSol(e.target.value)}
                  placeholder="Nombre y cargo..."
                />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Sede</label>
                <select className="it-select" style={fullInputStyle} value={solForm.sede} onChange={(e) => setSolForm((p) => ({ ...p, sede: e.target.value }))}>
                  <option value="MCBO">Mcbo</option>
                  <option value="CAMPO BOSCAN">Campo Boscán</option>
                </select>
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Tipo</label>
                <select className="it-select" style={fullInputStyle} value={solForm.tipoIngreso} onChange={(e) => setSolForm((p) => ({ ...p, tipoIngreso: e.target.value }))}>
                  <option value="Nuevo">Nuevo</option>
                  <option value="Reemplazo">Reemplazo</option>
                </select>
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Perfil Asignado (POL-TI-005)</label>
                <select className="it-select" style={fullInputStyle} value={solForm.perfilAsignado} onChange={(e) => setSolForm((p) => ({ ...p, perfilAsignado: e.target.value }))}>
                  <option value="Perfil A">Perfil A (Ofimática/SITC/Saint/PCP)</option>
                  <option value="Perfil B">Perfil B (Datos / Excel Avanzado)</option>
                  <option value="Perfil C">Perfil C (AutoCAD / Diseño / TI)</option>
                </select>
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Modalidad</label>
                <select className="it-select" style={fullInputStyle} value={solForm.modalidad} onChange={(e) => setSolForm((p) => ({ ...p, modalidad: e.target.value }))}>
                  <option value="PC">PC (TC-PC)</option>
                  <option value="Laptop">Laptop (TC-LAP)</option>
                </select>
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Atención</label>
                <select className="it-select" style={fullInputStyle} value={solForm.atencion} onChange={(e) => setSolForm((p) => ({ ...p, atencion: e.target.value }))}>
                  <option value="Stock IT">Stock IT</option>
                  <option value="Compra">Compra</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
              <label style={labelStyle}>Checklist de Actividades</label>
              {[
                ['ofimatica', 'Ofimática Básica (Word, Excel, Correo, PDF)'],
                ['sistemasCorp', 'Sistemas Corporativos (SITC, Saint, PCP)'],
                ['excelAvanzado', 'Excel Avanzado / Datos (Macros, Power BI)'],
                ['disenoMultimedia', 'Diseño / Multimedia (Canva, Adobe)'],
                ['ingenieriaCad', 'Ingeniería / Planos (AutoCAD, Civil 3D)'],
                ['sistemasTi', 'Sistemas / TI (Redes, Servidores, VM)'],
                ['movilidadLaptop', 'Movilidad (Laptop / Traslados frecuentes)'],
              ].map(([key, label]) => (
                <label
                  key={key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 9px',
                    borderRadius: 8,
                    border: `1px solid ${solForm[key] ? '#2563eb' : 'var(--it-border)'}`,
                    background: solForm[key] ? 'rgba(37,99,235,0.06)' : 'var(--it-surface)',
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    color: 'var(--it-text)',
                  }}
                >
                  <input type="checkbox" checked={solForm[key]} onChange={() => toggleActividadSol(key)} />
                  <span>{label}</span>
                </label>
              ))}
              <div style={fieldStyle}>
                <label style={labelStyle}>Red en Puesto</label>
                <select className="it-select" style={fullInputStyle} value={solForm.redTipo} onChange={(e) => setSolForm((p) => ({ ...p, redTipo: e.target.value }))}>
                  <option value="Punto Cableado">Punto Cableado</option>
                  <option value="Sin cable (Requiere Wi-Fi)">Sin cable (Wi-Fi)</option>
                </select>
              </div>
            </div>

            <div style={fieldStyle}>
              <label style={labelStyle}>Especificaciones Mínimas Recomendadas</label>
              <input
                className="it-input"
                style={fullInputStyle}
                value={solForm.especificacionesMinimas}
                onChange={(e) => setSolForm((p) => ({ ...p, especificacionesMinimas: e.target.value }))}
                placeholder="Ej. Core i5 10ma+, 16GB RAM, SSD 512GB"
              />
            </div>
          </div>

          {/* VISTA PREVIA EN HOJA BLANCA EN PARALELO */}
          <div className="it-formatos-preview-col">
          <div
            className="it-acta-sheet it-print-area"
            style={{
              padding: '22px 24px 26px',
              border: '1px solid #cbd5e1',
              borderRadius: 10,
              background: '#ffffff',
              color: '#0f172a',
              maxWidth: '100%',
              margin: 0,
              width: '100%',
              boxSizing: 'border-box',
              boxShadow: '0 4px 18px rgba(15,23,42,0.06)',
            }}
          >
            {/* Encabezado limpio igual al Acta */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, paddingBottom: 12, borderBottom: '2px solid #0f172a', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <img src="/logo-tc-azul.png" alt="Total Clean" style={{ height: 42, width: 'auto', objectFit: 'contain' }} />
                <div style={{ borderLeft: '1.5px solid #cbd5e1', paddingLeft: 14 }}>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#0f172a', letterSpacing: '0.01em' }}>
                    SOLICITUD DE EQUIPO TECNOLÓGICO Y CHECKLIST DE PERFIL OPERATIVO
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                    TOTAL CLEAN, C.A. • Coord. Optimización / Soporte IT
                  </div>
                </div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: '7px 12px', background: '#f8fafc', fontSize: '0.76rem', lineHeight: 1.5 }}>
                <div>Código: <strong>FOR-TI-001</strong> • v1.6</div>
                <div>N° Solicitud: <strong style={{ color: '#1d4ed8' }}>SOL-TI-2026-{solForm.numero || '___'}</strong></div>
                <div>Fecha: <strong>{formatFechaDMY(solForm.fecha)}</strong></div>
              </div>
            </div>

            {/* Sección 1 */}
            <div style={sheetSectionBarStyle}>1. DATOS DEL ÁREA SOLICITANTE Y PUESTO</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={tdLabelStyle}>Gerencia / Dpto.</td>
                  <td style={tdValStyle}>{solForm.gerenciaDpto || '______________________'}</td>
                  <td style={tdLabelStyle}>Jefe Solicitante</td>
                  <td style={{ ...tdValStyle, fontWeight: 800, color: '#0f172a' }}>{solForm.jefeSolicitante || '______________________'}</td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Usuario / Cargo</td>
                  <td style={{ ...tdValStyle, fontWeight: 900, fontSize: '0.9rem', background: '#eff6ff', color: '#0f172a' }}>
                    {solForm.usuarioCargo || '______________________'}
                  </td>
                  <td style={tdLabelStyle}>Sede / Tipo</td>
                  <td style={tdValStyle}>
                    {markBox(solForm.sede === 'MCBO')} Mcbo &nbsp;
                    {markBox(solForm.sede === 'CAMPO BOSCAN')} Boscán &nbsp;|&nbsp;
                    {markBox(solForm.tipoIngreso === 'Nuevo')} Nuevo &nbsp;
                    {markBox(solForm.tipoIngreso === 'Reemplazo')} Reemplazo
                  </td>
                </tr>
                {(solForm.idActivoRef || solForm.modeloRef) && (
                  <tr>
                    <td style={tdLabelStyle}>ID Activo (Ref.)</td>
                    <td style={{ ...tdValStyle, fontWeight: 900, fontSize: '0.92rem', color: '#1d4ed8', fontFamily: 'monospace', background: '#eff6ff' }}>
                      {solForm.idActivoRef || 'N/A'}
                    </td>
                    <td style={tdLabelStyle}>Modelo (Ref.)</td>
                    <td style={{ ...tdValStyle, fontWeight: 800, background: '#eff6ff' }}>
                      {solForm.modeloRef || 'N/A'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {/* Sección 2 */}
            <div style={sheetSectionBarStyle}>2. CHECKLIST DE ACTIVIDADES DEL PUESTO (MARQUE LO QUE USARÁ EL USUARIO)</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={{ ...tdValStyle, width: '50%' }}>{markBox(solForm.ofimatica)} <strong>Ofimática Básica:</strong> Word, Excel estándar, Correo y PDF.</td>
                  <td style={{ ...tdValStyle, width: '50%' }}>{markBox(solForm.sistemasCorp)} <strong>Sistemas Corporativos:</strong> SITC, Saint y Sistema PCP.</td>
                </tr>
                <tr>
                  <td style={tdValStyle}>{markBox(solForm.excelAvanzado)} <strong>Excel Avanzado / Datos:</strong> Macros, Power BI o bases de datos.</td>
                  <td style={tdValStyle}>{markBox(solForm.disenoMultimedia)} <strong>Diseño / Multimedia:</strong> Edición de imagen/video, Canva, Adobe.</td>
                </tr>
                <tr>
                  <td style={tdValStyle}>{markBox(solForm.ingenieriaCad)} <strong>Ingeniería / Planos (CAD):</strong> AutoCAD, Civil 3D, MS Project.</td>
                  <td style={tdValStyle}>{markBox(solForm.sistemasTi)} <strong>Sistemas / TI:</strong> Desarrollo, redes, servidores o máquinas virtuales.</td>
                </tr>
                <tr>
                  <td style={tdValStyle}>{markBox(solForm.movilidadLaptop)} <strong>Movilidad (Laptop):</strong> Visitas a clientes / traslados frecuentes.</td>
                  <td style={tdValStyle}>
                    <strong>Red en Puesto:</strong> {markBox(solForm.redTipo === 'Punto Cableado')} Punto Cableado &nbsp;
                    {markBox(solForm.redTipo !== 'Punto Cableado')} Sin cable (Wi-Fi)
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 3 */}
            <div style={sheetSectionBarStyle}>3. DICTAMEN TÉCNICO SEGÚN ESTÁNDAR POL-TI-005 (EXCLUSIVO IT)</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td colSpan={2} style={tdValStyle}>
                    <strong>Perfil Asignado:</strong> &nbsp;
                    {markBox(solForm.perfilAsignado === 'Perfil A')} Perfil A (Ofimática/SITC/Saint/PCP) &nbsp;&nbsp;
                    {markBox(solForm.perfilAsignado === 'Perfil B')} Perfil B (Datos) &nbsp;&nbsp;
                    {markBox(solForm.perfilAsignado === 'Perfil C')} Perfil C (AutoCAD/Diseño/TI)
                  </td>
                </tr>
                <tr>
                  <td style={{ ...tdValStyle, width: '50%' }}>
                    <strong>Modalidad:</strong> &nbsp;
                    {markBox(solForm.modalidad === 'PC')} PC (TC-PC) &nbsp;&nbsp;
                    {markBox(solForm.modalidad === 'Laptop')} Laptop (TC-LAP)
                  </td>
                  <td style={{ ...tdValStyle, width: '50%' }}>
                    <strong>Atención:</strong> &nbsp;
                    {markBox(solForm.atencion === 'Stock IT')} Stock IT &nbsp;&nbsp;
                    {markBox(solForm.atencion === 'Compra')} Compra (Dell/HP/Lenovo)
                  </td>
                </tr>
                <tr>
                  <td style={tdValStyle}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Kit Obligatorio PC:</div>
                    <div>{markBox(solForm.kitPcCpu)} CPU &nbsp; {markBox(solForm.kitPcMonitor)} Monitor &nbsp; {markBox(solForm.kitPcTecladoMouse)} Teclado y Mouse</div>
                    <div style={{ marginTop: 3 }}>{markBox(solForm.kitPcUps)} UPS &nbsp; Adaptador Wi-Fi: <strong>{solForm.kitPcWifi}</strong></div>
                  </td>
                  <td style={tdValStyle}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Kit Obligatorio Laptop (Solo excepción):</div>
                    <div>{markBox(solForm.kitLapCargador)} Laptop + Cargador</div>
                    <div style={{ marginTop: 3 }}>{markBox(solForm.kitLapBolso)} Estuche / Bolso &nbsp; {markBox(solForm.kitLapMouse)} Mouse Externo</div>
                  </td>
                </tr>
                <tr>
                  <td colSpan={2} style={tdValStyle}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Especificaciones Mínimas Recomendadas para Compra (CPU / RAM / Disco / GPU / UPS):</div>
                    <div>{solForm.especificacionesMinimas || '________________________________________________________________________________________'}</div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 4 */}
            <div style={sheetSectionBarStyle}>4. APROBACIONES DE SOLICITUD</div>
            <table style={sheetTableStyle}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'center' }}>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    1. Gerente / Jefe Solicitante<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Valida necesidad del puesto)</div>
                  </th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    2. Coordinador de Optimización<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Visto Bueno Técnico y Perfil)</div>
                  </th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    3. Gerencia General<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Autoriza Compra / Laptop)</div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  {[solForm.jefeSolicitante || '______________________', 'José Contreras', 'Carlos Vega'].map((nombre, i) => (
                    <td key={i} style={{ border: '1px solid #cbd5e1', padding: '18px 10px 10px', lineHeight: 1.8 }}>
                      <div>Firma: ________________________</div>
                      <div>Nombre: <strong>{nombre}</strong></div>
                      <div>Fecha: ____ / ____ / 2026</div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>

            {/* Nota de 10 días hábiles */}
            <div
              style={{
                marginTop: 14,
                padding: '9px 12px',
                borderRadius: 6,
                background: '#fefce8',
                border: '1px solid #eab308',
                fontSize: '0.78rem',
                color: '#854d0e',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Clock size={15} style={{ flexShrink: 0 }} />
              <span>
                <strong>NOTA IMPORTANTE:</strong> El tiempo estimado de compra y disponibilidad del equipo tecnológico puede demorar hasta <strong>diez (10) días hábiles</strong> contados a partir de la aprobación final de la Gerencia General.
              </span>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* FOR-TI-003 — ORDEN DE SALIDA EXTERNA DE EQUIPOS TECNOLÓGICOS */}
      {/* ===================================================================== */}
      {formatoActivo === 'FOR-TI-003' && (
        <div className="it-formatos-split">
          <div className="it-card it-no-print it-formatos-form-col" style={{ padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid var(--it-border)' }}>
              <div>
                <span style={{ fontSize: '0.68rem', fontWeight: 800, color: '#0f766e', background: 'rgba(15,118,110,0.1)', padding: '2px 8px', borderRadius: 999 }}>
                  FOR-TI-003 • v1.6
                </span>
                <h4 style={{ margin: '5px 0 0', fontSize: '0.96rem', fontWeight: 800, color: 'var(--it-text)' }}>
                  Datos de Orden de Salida
                </h4>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="it-btn it-btn-ghost" onClick={() => window.print()} style={{ padding: '6px 10px', fontSize: '0.76rem' }}>
                  <Printer size={14} /> Imprimir
                </button>
                <button type="button" className="it-btn it-btn-primary" disabled={exportando} onClick={exportarPDFOrdenSalida} style={{ padding: '6px 11px', fontSize: '0.76rem' }}>
                  <Download size={14} /> {exportando ? 'PDF...' : 'PDF'}
                </button>
              </div>
            </div>

            {equiposCustodio.length > 1 && (
              <div style={{ marginBottom: 12, padding: '8px 10px', borderRadius: 10, background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#065f46', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Sparkles size={14} color="#059669" /> Tiene {equiposCustodio.length} equipos. Elige cuál sale:
                </span>
                <select className="it-select" style={fullInputStyle} value={osForm.idActivo} onChange={(e) => handleCambiarEquipoOS(e.target.value)}>
                  {equiposCustodio.map((eq) => (
                    <option key={eq.id_activo} value={eq.id_activo}>
                      {eq.id_activo} — {eq.marca} {eq.modelo}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div style={fieldStyle}>
                <label style={labelStyle}>N° Control (OS-2026-...)</label>
                <input className="it-input" style={fullInputStyle} value={osForm.numero} onChange={(e) => setOsForm((p) => ({ ...p, numero: e.target.value }))} />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Sede Origen</label>
                <select className="it-select" style={fullInputStyle} value={osForm.sedeOrigen} onChange={(e) => setOsForm((p) => ({ ...p, sedeOrigen: e.target.value }))}>
                  <option value="MCBO">Mcbo</option>
                  <option value="CAMPO BOSCAN">Campo Boscán</option>
                </select>
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Nombre del Custodio (autocompleta datos y equipo)</label>
                <input
                  className="it-input"
                  style={fullInputStyle}
                  list="it-formatos-personas-list"
                  value={osForm.nombreCustodio}
                  onChange={(e) => handleSeleccionarCustodioOS(e.target.value)}
                  placeholder="Buscar persona del inventario..."
                />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Cédula (V-)</label>
                <input className="it-input" style={fullInputStyle} value={osForm.cedulaCustodio} onChange={(e) => setOsForm((p) => ({ ...p, cedulaCustodio: e.target.value }))} placeholder="25.123.456" />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Cargo / Dpto.</label>
                <input className="it-input" style={fullInputStyle} value={osForm.cargoDpto} onChange={(e) => setOsForm((p) => ({ ...p, cargoDpto: e.target.value }))} />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>ID Activo</label>
                <input className="it-input" style={{ ...fullInputStyle, fontWeight: 800, color: '#2563eb' }} value={osForm.idActivo} onChange={(e) => setOsForm((p) => ({ ...p, idActivo: e.target.value.toUpperCase() }))} />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Serial (S/N)</label>
                <input className="it-input" style={fullInputStyle} value={osForm.serial} onChange={(e) => setOsForm((p) => ({ ...p, serial: e.target.value }))} />
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Marca / Modelo</label>
                <input className="it-input" style={{ ...fullInputStyle, fontWeight: 700 }} value={osForm.marcaModelo} onChange={(e) => setOsForm((p) => ({ ...p, marcaModelo: e.target.value }))} />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Alcance del Plazo</label>
                <select className="it-select" style={fullInputStyle} value={osForm.plazo} onChange={(e) => handleCambiarPlazoOS(e.target.value)}>
                  <option value="24h">24h (Mismo día)</option>
                  <option value="72h">72h (Comisión)</option>
                  <option value="7 Días">7 Días</option>
                  <option value="15 Días">15 Días</option>
                  <option value="30 Días">30 Días</option>
                </select>
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Jefe Directo (Firma 2)</label>
                <input className="it-input" style={fullInputStyle} list="it-formatos-personas-list" value={osForm.jefeDirecto} onChange={(e) => setOsForm((p) => ({ ...p, jefeDirecto: e.target.value }))} placeholder="Nombre..." />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Fecha Salida</label>
                <input
                  type="date"
                  className="it-input"
                  style={fullInputStyle}
                  value={osForm.fechaSalida}
                  onChange={(e) => {
                    const val = e.target.value;
                    const dias = PLAZO_DIAS_MAP[osForm.plazo] || 7;
                    setOsForm((p) => ({ ...p, fechaSalida: val, fechaVence: sumarDiasISO(val, dias) }));
                  }}
                />
              </div>
              <div style={fieldStyle}>
                <label style={labelStyle}>Fecha Vence</label>
                <input type="date" className="it-input" style={fullInputStyle} value={osForm.fechaVence} onChange={(e) => setOsForm((p) => ({ ...p, fechaVence: e.target.value }))} />
              </div>
              <div style={{ ...fieldStyle, gridColumn: '1 / -1' }}>
                <label style={labelStyle}>Destino / Motivo Operativo</label>
                <input className="it-input" style={fullInputStyle} value={osForm.destinoMotivo} onChange={(e) => setOsForm((p) => ({ ...p, destinoMotivo: e.target.value }))} placeholder="Ej. Reunión operativa / Trabajo en Campo Boscán..." />
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={osForm.accCargador} onChange={(e) => setOsForm((p) => ({ ...p, accCargador: e.target.checked }))} /> Cargador
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={osForm.accBolso} onChange={(e) => setOsForm((p) => ({ ...p, accBolso: e.target.checked }))} /> Bolso
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.78rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={osForm.accMouse} onChange={(e) => setOsForm((p) => ({ ...p, accMouse: e.target.checked }))} /> Mouse
              </label>
            </div>
          </div>

          {/* VISTA PREVIA EN HOJA BLANCA EN PARALELO */}
          <div className="it-formatos-preview-col">
          <div
            className="it-acta-sheet it-print-area"
            style={{
              padding: '22px 24px 26px',
              border: '1px solid #cbd5e1',
              borderRadius: 10,
              background: '#ffffff',
              color: '#0f172a',
              maxWidth: '100%',
              margin: 0,
              width: '100%',
              boxSizing: 'border-box',
              boxShadow: '0 4px 18px rgba(15,23,42,0.06)',
            }}
          >
            {/* Encabezado */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, paddingBottom: 12, borderBottom: '2px solid #0f172a', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <img src="/logo-tc-azul.png" alt="Total Clean" style={{ height: 42, width: 'auto', objectFit: 'contain' }} />
                <div style={{ borderLeft: '1.5px solid #cbd5e1', paddingLeft: 14 }}>
                  <div style={{ fontSize: '1.08rem', fontWeight: 900, color: '#0f172a' }}>
                    ORDEN DE SALIDA EXTERNA DE EQUIPOS TECNOLÓGICOS
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                    TOTAL CLEAN, C.A. • Coord. Optimización / Soporte IT
                  </div>
                </div>
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: '7px 12px', background: '#f8fafc', fontSize: '0.76rem', lineHeight: 1.5 }}>
                <div>Código: <strong>FOR-TI-003</strong> • v1.6</div>
                <div>N° Control: <strong style={{ color: '#1d4ed8' }}>OS-2026-{osForm.numero || '___'}</strong></div>
                <div>Fecha Emisión: <strong>{formatFechaDMY(osForm.fechaEmision)}</strong></div>
              </div>
            </div>

            {/* Banda resumen resaltada: Persona, ID Activo, Modelo */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 10,
                marginTop: 14,
                padding: '10px 14px',
                borderRadius: 8,
                background: '#eff6ff',
                border: '1.5px solid #93c5fd',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <UserCheck size={18} color="#1d4ed8" />
                <div>
                  <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Trabajador Custodio</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 900, color: '#0f172a' }}>{osForm.nombreCustodio || '________________'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="#1d4ed8" />
                <div>
                  <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>ID del Activo</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#1d4ed8', fontFamily: 'monospace' }}>{osForm.idActivo || 'TC-LAP-___'}</div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Laptop size={18} color="#0f766e" />
                <div>
                  <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase' }}>Marca / Modelo</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 900, color: '#0f172a' }}>{osForm.marcaModelo || '________________'}</div>
                </div>
              </div>
            </div>

            {/* Sección 1 */}
            <div style={sheetSectionBarStyle}>1. DATOS DEL TRABAJADOR AUTORIZADO (CUSTODIO)</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={tdLabelStyle}>Nombre y Apellido</td>
                  <td style={{ ...tdValStyle, fontWeight: 900, fontSize: '0.92rem', background: '#eff6ff' }}>{osForm.nombreCustodio || '______________________'}</td>
                  <td style={tdLabelStyle}>Cédula de Identidad</td>
                  <td style={tdValStyle}>V- {osForm.cedulaCustodio || '__________________'}</td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Cargo / Dpto.</td>
                  <td style={tdValStyle}>{osForm.cargoDpto || '______________________'}</td>
                  <td style={tdLabelStyle}>Sede Origen</td>
                  <td style={tdValStyle}>
                    {markBox(osForm.sedeOrigen === 'MCBO')} Mcbo &nbsp;&nbsp;
                    {markBox(osForm.sedeOrigen === 'CAMPO BOSCAN')} Boscán
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 2 */}
            <div style={sheetSectionBarStyle}>2. EQUIPO PORTÁTIL AUTORIZADO</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={tdLabelStyle}>Tipo</td>
                  <td style={tdValStyle}>
                    {markBox(osForm.tipoEquipo === 'LAP')} LAP &nbsp;
                    {markBox(osForm.tipoEquipo === 'PRY')} PRY &nbsp;
                    {markBox(osForm.tipoEquipo === 'Otro')} Otro
                  </td>
                  <td style={tdLabelStyle}>ID Activo</td>
                  <td style={{ ...tdValStyle, fontWeight: 900, fontSize: '1rem', color: '#1d4ed8', fontFamily: 'monospace', background: '#eff6ff' }}>
                    {osForm.idActivo || 'TC-LAP-___'}
                  </td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Marca / Modelo</td>
                  <td style={{ ...tdValStyle, fontWeight: 900, fontSize: '0.92rem', background: '#f8fafc' }}>{osForm.marcaModelo || '______________________'}</td>
                  <td style={tdLabelStyle}>Serial (S/N)</td>
                  <td style={{ ...tdValStyle, fontWeight: 700, fontFamily: 'monospace' }}>{osForm.serial || '______________________'}</td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Accesorios</td>
                  <td colSpan={3} style={tdValStyle}>
                    {markBox(osForm.accCargador)} Cargador (CRG) &nbsp;&nbsp;
                    {markBox(osForm.accBolso)} Bolso &nbsp;&nbsp;
                    {markBox(osForm.accMouse)} Mouse (MOU)
                    {osForm.accOtro ? `   |   Otro: ${osForm.accOtro}` : ''}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 3 */}
            <div style={sheetSectionBarStyle}>3. DESTINO, ALCANCE DEL PLAZO Y RENOVACIÓN</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={tdLabelStyle}>Destino / Motivo</td>
                  <td colSpan={3} style={tdValStyle}>{osForm.destinoMotivo || '______________________________________________________'}</td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Alcance del Plazo</td>
                  <td colSpan={3} style={tdValStyle}>
                    {markBox(osForm.plazo === '24h')} 24h &nbsp;&nbsp;
                    {markBox(osForm.plazo === '72h')} 72h &nbsp;&nbsp;
                    {markBox(osForm.plazo === '7 Días')} 7 Días &nbsp;&nbsp;
                    {markBox(osForm.plazo === '15 Días')} 15 Días &nbsp;&nbsp;
                    {markBox(osForm.plazo === '30 Días')} 30 Días
                  </td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>Salida</td>
                  <td style={tdValStyle}><strong>{formatFechaDMY(osForm.fechaSalida)}</strong> • Hora: {osForm.horaSalida}</td>
                  <td style={tdLabelStyle}>Vence (Retorno)</td>
                  <td style={{ ...tdValStyle, fontWeight: 800, color: '#b45309' }}>{formatFechaDMY(osForm.fechaVence)} • Hora: {osForm.horaVence}</td>
                </tr>
                <tr>
                  <td colSpan={4} style={{ ...tdValStyle, fontSize: '0.75rem', color: '#334155' }}>
                    <strong>Renovación:</strong> Plazos de 24h a 7 días requieren retorno físico al vencer. Plazos de 15 o 30 días pueden renovarse 48h antes de vencer, previa revisión física del equipo por Soporte IT.
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 4 */}
            <div style={sheetSectionBarStyle}>4. FIRMAS DE AUTORIZACIÓN</div>
            <table style={sheetTableStyle}>
              <thead>
                <tr style={{ background: '#f8fafc', textAlign: 'center' }}>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    1. Trabajador Custodio<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Acepto custodia y condiciones)</div>
                  </th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    2. Jefe Directo / Gerencia<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Valida necesidad operativa)</div>
                  </th>
                  <th style={{ border: '1px solid #cbd5e1', padding: '7px 8px', width: '33.3%' }}>
                    3. Coordinador de Optimización<div style={{ fontWeight: 400, fontSize: '0.72rem' }}>(Valida registro en Sistema IT)</div>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ border: '1px solid #cbd5e1', padding: '18px 10px 10px', lineHeight: 1.8 }}>
                    <div>Firma: ________________________</div>
                    <div>Nombre: <strong>{osForm.nombreCustodio || '__________________'}</strong></div>
                    <div>C.I.: V- {osForm.cedulaCustodio || '________________'}</div>
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '18px 10px 10px', lineHeight: 1.8 }}>
                    <div>Firma: ________________________</div>
                    <div>Nombre: <strong>{osForm.jefeDirecto || '__________________'}</strong></div>
                    <div>C.I.: V- {osForm.cedulaJefe || '________________'}</div>
                  </td>
                  <td style={{ border: '1px solid #cbd5e1', padding: '18px 10px 10px', lineHeight: 1.8 }}>
                    <div>Firma: ________________________</div>
                    <div>Nombre: <strong>José Contreras</strong></div>
                    <div>Cargo: Coord. de Optimización</div>
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Sección 5 */}
            <div style={sheetSectionBarStyle}>5. CONTROL DE VIGILANCIA EN PORTERÍA</div>
            <table style={sheetTableStyle}>
              <tbody>
                <tr>
                  <td style={{ ...tdLabelStyle, width: '24%' }}>SALIDA (EGRESO)</td>
                  <td style={{ ...tdValStyle, width: '76%' }}>ID y Serial ok: [ &nbsp; ] SÍ &nbsp;|&nbsp; Fecha: ___/___/2026 &nbsp; Hora: ___:___ &nbsp; Vigilante: ____________________</td>
                </tr>
                <tr>
                  <td style={tdLabelStyle}>RETORNO (INGRESO)</td>
                  <td style={tdValStyle}>Equipo ok: [ &nbsp; ] SÍ &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;|&nbsp; Fecha: ___/___/2026 &nbsp; Hora: ___:___ &nbsp; Vigilante: ____________________</td>
                </tr>
              </tbody>
            </table>
            <div style={{ marginTop: 10, fontSize: '0.74rem', color: '#475569' }}>
              <strong>NOTA:</strong> Orden personal e intransferible. Si está vencida o sin las 3 firmas, Vigilancia retendrá el equipo en portería. Prohibido dejar equipos dentro de vehículos estacionados.
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
