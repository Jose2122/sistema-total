import { supabase } from '../supabaseClient';

export function normalizarTelefonoWhatsApp(tel) {
  if (!tel) return '';
  let digits = String(tel).replace(/\D/g, '');
  if (!digits) return '';
  // Si viene formato local venezolano 0412... / 0414... / 0424... / 0416... / 0426...
  if (digits.length === 11 && digits.startsWith('0')) {
    digits = `58${digits.slice(1)}`;
  } else if (digits.length === 10 && /^4\d{9}$/.test(digits)) {
    digits = `58${digits}`;
  }
  return digits;
}

export function buildUrlAprobacionReq(correlativo) {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://sitc.totalclean.com.ve';
  const cod = encodeURIComponent(String(correlativo || '').trim());
  return cod ? `${origin}/aprobar-req/${cod}` : `${origin}/dashboard?tab=requisiciones`;
}

/**
 * Construye el enlace wa.me (Opción B — gratis, 1 clic) con el resumen y enlace directo de aprobación.
 */
export function buildWhatsAppAprobacionUrl({
  telefono = '',
  correlativo = '',
  solicitante = '',
  gerencia = '',
  centroCosto = '',
  etapa = 'Aprobación Pendiente',
}) {
  const cleanPhone = normalizarTelefonoWhatsApp(telefono);
  const link = buildUrlAprobacionReq(correlativo);
  const texto = [
    '📝 *Requisición Pendiente de Aprobación — SITC*',
    correlativo ? `• *Correlativo:* ${correlativo}` : null,
    solicitante ? `• *Solicitante:* ${solicitante}` : null,
    gerencia ? `• *Gerencia:* ${gerencia}` : null,
    centroCosto ? `• *Centro de Costo:* ${centroCosto}` : null,
    etapa ? `• *Etapa:* ${etapa}` : null,
    '',
    `👉 *Revisar y aprobar aquí:*`,
    link,
  ]
    .filter((l) => l !== null)
    .join('\n');

  const encoded = encodeURIComponent(texto);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

/**
 * Dispara notificación automática por Correo (Resend) y WhatsApp Automático (Opción A,
 * si el proveedor Meta/Evolution está configurado en Supabase Secrets) a los aprobadores indicados.
 * Devuelve además los teléfonos encontrados para habilitar el botón 1-clic (Opción B).
 */
export async function notificarAprobadoresExterno(targetIds = [], reqDatos = {}) {
  const ids = [...new Set((targetIds || []).filter(Boolean))];
  if (ids.length === 0) return { correos: [], telefonos: [] };

  try {
    const { data: perfiles } = await supabase
      .from('perfiles')
      .select('id, nombre, apellido, correo, telefono_whatsapp')
      .in('id', ids);

    const correos = (perfiles || [])
      .map((p) => String(p.correo || '').trim())
      .filter((c) => c.includes('@'));

    const permitirWhatsApp = reqDatos.enviarWhatsApp !== false;
    const telefonos = permitirWhatsApp
      ? (perfiles || [])
          .map((p) => normalizarTelefonoWhatsApp(p.telefono_whatsapp))
          .filter((t) => t.length >= 10)
      : [];

    const primerAprobador = (perfiles || [])[0] || null;
    const aprobadorNombre = primerAprobador
      ? `${primerAprobador.nombre || ''} ${primerAprobador.apellido || ''}`.trim()
      : '';

    const siteUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://sitc.totalclean.com.ve';

    // Solo invocar la Edge Function cuando hay WhatsApp habilitado (correos de requisición desactivados)
    if (telefonos.length > 0) {
      await supabase.functions.invoke('enviar-notificacion-req', {
        body: {
          to: [],
          send_email: false,
          whatsapp_to: telefonos,
          site_url: siteUrl,
          record: {
            id: reqDatos.id || null,
            correlativo: reqDatos.correlativo || '',
            solicitante: reqDatos.solicitante || 'Colaborador',
            gerencia: reqDatos.gerencia || 'Operaciones',
            centro_costo: reqDatos.centro_costo || 'N/A',
            fecha_requerida: reqDatos.fecha_requerida || 'Pendiente',
            prioridad: reqDatos.prioridad || 'Normal',
            justificacion: reqDatos.justificacion || '',
            observaciones: reqDatos.observaciones || '',
            items: reqDatos.items || [],
            etapa: reqDatos.etapa || 'Pendiente por Aprobación',
          },
        },
      });
    }

    return {
      correos,
      telefonos,
      primerTelefono: telefonos[0] || '',
      aprobadorNombre,
    };
  } catch (err) {
    console.warn('[notificarAprobadoresExterno] Error enviando correo/WhatsApp automático:', err);
    return { correos: [], telefonos: [], primerTelefono: '', aprobadorNombre: '' };
  }
}
