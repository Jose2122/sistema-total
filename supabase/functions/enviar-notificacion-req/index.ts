import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY');
// Correos de requisiciones desactivados por defecto para no saturar bandejas (activar solo si ENVIAR_CORREOS_REQ='true')
const ENVIAR_CORREOS_REQ = Deno.env.get('ENVIAR_CORREOS_REQ') === 'true';
// Opción A — WhatsApp Automático (soporta Meta WhatsApp Cloud API o Evolution API)
const WHATSAPP_TOKEN = Deno.env.get('WHATSAPP_TOKEN');
const WHATSAPP_PHONE_ID = Deno.env.get('WHATSAPP_PHONE_ID');
const EVOLUTION_API_URL = Deno.env.get('EVOLUTION_API_URL');
const EVOLUTION_API_KEY = Deno.env.get('EVOLUTION_API_KEY');
const EVOLUTION_INSTANCE = Deno.env.get('EVOLUTION_INSTANCE');

async function enviarWhatsAppAutomatico(telefonos: string[], mensaje: string) {
  if (!telefonos || telefonos.length === 0) {
    return { skipped: true, reason: 'Sin teléfonos de aprobadores configurados' };
  }

  // 1. Meta WhatsApp Cloud API oficial
  if (WHATSAPP_TOKEN && WHATSAPP_PHONE_ID) {
    const results = [];
    for (const tel of telefonos) {
      try {
        const resp = await fetch(`https://graph.facebook.com/v20.0/${WHATSAPP_PHONE_ID}/messages`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${WHATSAPP_TOKEN}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: tel,
            type: 'text',
            text: { preview_url: true, body: mensaje },
          }),
        });
        results.push({ tel, ok: resp.ok, status: resp.status });
      } catch (err: any) {
        results.push({ tel, ok: false, error: err?.message || 'Error Meta API' });
      }
    }
    return { provider: 'meta_cloud_api', results };
  }

  // 2. Evolution API (WhatsApp vinculado por QR corporativo)
  if (EVOLUTION_API_URL && EVOLUTION_API_KEY && EVOLUTION_INSTANCE) {
    const base = EVOLUTION_API_URL.replace(/\/+$/, '');
    const results = [];
    for (const tel of telefonos) {
      try {
        const resp = await fetch(`${base}/message/sendText/${EVOLUTION_INSTANCE}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'apikey': EVOLUTION_API_KEY,
          },
          body: JSON.stringify({
            number: tel,
            text: mensaje,
            linkPreview: true,
          }),
        });
        results.push({ tel, ok: resp.ok, status: resp.status });
      } catch (err: any) {
        results.push({ tel, ok: false, error: err?.message || 'Error Evolution API' });
      }
    }
    return { provider: 'evolution_api', results };
  }

  return {
    skipped: true,
    reason: 'Configura WHATSAPP_TOKEN + WHATSAPP_PHONE_ID (Meta) o EVOLUTION_API_URL + EVOLUTION_API_KEY + EVOLUTION_INSTANCE en Supabase Secrets',
  };
}

const COLORES = {
  fondo_oscuro: '#1f2937', // Gris pizarra elegante
  texto_header: '#ffffff',
  accento: '#f97316',      // Solo para el borde lateral del título
  fondo_body: '#ffffff',
  texto_main: '#1f2937',   // Casi negro para máxima legibilidad
  texto_secundario: '#4b5563', // Gris más oscuro que antes
  fondo_resumen: '#f9fafb',
  borde: '#e5e7eb',
  borde_nota: '#d1d5db',   // Gris sólido para la justificación
  fondo_nota: '#f3f4f6',   // Gris tenue para la justificación
  fondo_boton: '#111827',  // Botón negro para sobriedad
};

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

serve(async (req) => {
  // Manejo de peticiones preflight CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const datos = body.record || body;

    // Obtener y estructurar destinatarios dinámicos
    let destinatarios: string[] = [];
    const inputTo = body.to || datos.to;

    if (inputTo) {
      if (Array.isArray(inputTo)) {
        destinatarios = inputTo
          .map((email: any) => String(email).trim())
          .filter((email: string) => email.length > 0);
      } else if (typeof inputTo === 'string') {
        destinatarios = inputTo
          .split(',')
          .map((email: string) => email.trim())
          .filter((email: string) => email.length > 0);
      }
    }

    // Destinatarios por defecto (fallback) para Jose Contreras y Carlos Vega
    if (destinatarios.length === 0) {
      destinatarios = [
        'jcontreras.totalclean@gmail.com',
        'cvega@totalclean.com.ve'
      ];
    }

    // Generar renglones con diseño sobrio
    const filasItems = datos.items?.map((item: any) => `
      <tr style="border-bottom: 1px solid ${COLORES.borde};">
        <td style="padding: 12px; color: ${COLORES.texto_main}; text-align: center; font-weight: bold; font-size: 14px;">${item.cant || item.cantidad || '0'}</td>
        <td style="padding: 12px; color: ${COLORES.texto_main}; font-size: 14px;">${item.descripcion || 'Sin descripción'}</td>
      </tr>
    `).join('') || `<tr><td colspan="2" style="padding: 20px; text-align: center; color: ${COLORES.texto_secundario}; font-size: 14px;">No hay artículos registrados</td></tr>`;

    // Enlace directo inteligente de aprobación (abre en SITC Móvil en teléfonos o en PC en escritorio)
    const siteUrl = (body.site_url || Deno.env.get('SITE_URL') || 'https://sitc.totalclean.com.ve').replace(/\/+$/, '');
    const correlativoVal = String(datos.correlativo || datos.correlativo_req || '').trim();
    const urlAprobacion = correlativoVal
      ? `${siteUrl}/aprobar-req/${encodeURIComponent(correlativoVal)}`
      : `${siteUrl}/dashboard?tab=requisiciones`;

    // Asunto adaptado: Pendiente por Aprobación
    const subject = `📝 [Pendiente por Aprobación] ${correlativoVal ? `${correlativoVal} — ` : ''}Requisición de ${datos.solicitante} | C. Costo: ${datos.centro_costo || 'N/A'}`;

    // Envío de correos desactivado por defecto (solo se envía si ENVIAR_CORREOS_REQ='true' y body.send_email !== false)
    let emailResult: any = { skipped: true, reason: 'Envío de correos de requisición desactivado' };
    if (ENVIAR_CORREOS_REQ && body.send_email !== false && RESEND_API_KEY) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: 'SITC Total Clean <notificaciones@totalclean.com.ve>',
          to: destinatarios,
          subject: subject,
          html: `
          <!DOCTYPE html>
          <html>
          <head>
            <meta charset="UTF-8">
            <style>
              body { -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
            </style>
          </head>
          <body style="font-family: 'Segoe UI', Arial, sans-serif; background-color: #f3f4f6; margin: 0; padding: 0;">
            <div style="max-width: 600px; margin: 20px auto; background-color: ${COLORES.fondo_body}; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border: 1px solid ${COLORES.borde};">
              
              <div style="background-color: ${COLORES.fondo_oscuro}; padding: 25px 20px; text-align: center;">
                <h1 style="color: white; font-size: 22px; margin: 0; letter-spacing: 3px; text-transform: uppercase; font-weight: 700;">Total Clean C.A.</h1>
                <div style="border-top: 1px solid rgba(255,255,255,0.1); width: 50px; margin: 12px auto;"></div>
                <p style="color: #94a3b8; margin: 0; font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase;">Control Interno | SITC</p>
              </div>

              <div style="padding: 35px 30px;">
                <h2 style="color: ${COLORES.texto_main}; font-size: 19px; margin: 0 0 20px 0; border-left: 4px solid ${COLORES.accento}; padding-left: 15px; font-weight: 700;">Requisición Pendiente de Aprobación</h2>
                
                <div style="background-color: ${COLORES.fondo_resumen}; border-radius: 8px; padding: 20px; border: 1px solid ${COLORES.borde}; margin-bottom: 20px;">
                  <table style="width: 100%; font-size: 14px; border-collapse: collapse; color: ${COLORES.texto_main};">
                    <tr><td style="padding: 6px 0; color: ${COLORES.texto_secundario};">👤 SOLICITANTE:</td><td style="text-align: right; font-weight: bold;">${datos.solicitante}</td></tr>
                    <tr><td style="padding: 6px 0; color: ${COLORES.texto_secundario};">🏢 GERENCIA:</td><td style="text-align: right; font-weight: bold;">${datos.gerencia || 'Operaciones'}</td></tr>
                    <tr><td style="padding: 6px 0; color: ${COLORES.texto_secundario};">📍 C. COSTO:</td><td style="text-align: right; font-weight: bold;">${datos.centro_costo}</td></tr>
                    <tr><td style="padding: 6px 0; color: ${COLORES.texto_secundario};">📅 FECHA REQ:</td><td style="text-align: right; font-weight: bold; color: ${COLORES.texto_main};">${datos.fecha_requerida || 'Pendiente'}</td></tr>
                    <tr><td style="padding: 6px 0; color: ${COLORES.texto_secundario};">🚩 PRIORIDAD:</td><td style="text-align: right; font-weight: bold; color: ${datos.prioridad === 'Alta' ? '#dc2626' : '#0284c7'};">${datos.prioridad || 'Normal'}</td></tr>
                  </table>
                </div>

                <div style="margin-bottom: 25px; padding: 15px; border-radius: 8px; background-color: ${COLORES.fondo_nota}; border: 1px solid ${COLORES.borde_nota};">
                  <h3 style="margin: 0 0 8px 0; font-size: 13px; color: ${COLORES.texto_main}; text-transform: uppercase; letter-spacing: 1px; font-weight: 600;">Motivo / Justificación:</h3>
                  <p style="margin: 0 0 12px 0; font-size: 14px; color: ${COLORES.texto_main}; line-height: 1.5; font-style: italic;">
                    "${datos.justificacion || 'No se proporcionó una justificación para esta solicitud.'}"
                  </p>
                  
                  <div style="border-top: 1px solid ${COLORES.borde}; margin: 10px 0; padding-top: 10px;"></div>
                  
                  <h3 style="margin: 0 0 8px 0; font-size: 13px; color: ${COLORES.texto_main}; text-transform: uppercase; letter-spacing: 1px; font-weight: 600;">Observaciones de Dirección / Compra:</h3>
                  <p style="margin: 0; font-size: 14px; color: ${COLORES.texto_main}; line-height: 1.5; font-style: italic;">
                    "${datos.observaciones || datos.observacion || 'Sin observaciones registradas.'}"
                  </p>
                </div>

                <h3 style="margin: 0 0 12px 0; font-size: 15px; color: ${COLORES.texto_main}; font-weight: 600;">Detalle de Materiales:</h3>
                <div style="border: 1px solid ${COLORES.borde}; border-radius: 8px; overflow: hidden; margin-bottom: 30px;">
                  <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                    <thead>
                      <tr style="background-color: #f9fafb;">
                        <th style="padding: 12px; text-align: center; border-bottom: 2px solid ${COLORES.borde}; color: ${COLORES.texto_secundario}; width: 20%; font-weight: 600;">CANT.</th>
                        <th style="padding: 12px; text-align: left; border-bottom: 2px solid ${COLORES.borde}; color: ${COLORES.texto_secundario}; font-weight: 600;">DESCRIPCIÓN</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filasItems}
                    </tbody>
                  </table>
                </div>

                <div style="text-align: center;">
                  <a href="${urlAprobacion}" 
                     style="background-color: ${COLORES.fondo_boton}; color: white; padding: 16px 35px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; font-size: 14px; letter-spacing: 0.5px;">
                    REVISAR Y APROBAR EN SITC
                  </a>
                </div>
              </div>

              <div style="background-color: #f8fafc; padding: 25px; text-align: center; border-top: 1px solid ${COLORES.borde};">
                <p style="margin: 0; color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 1px;">Estimación y Control Interno | Total Clean C.A.</p>
                <p style="margin: 5px 0 0 0; color: #cbd5e1; font-size: 10px;">© 2026 Sistema SITC Enterprise</p>
              </div>
            </div>
          </body>
          </html>
        `,
        }),
      });
      emailResult = await res.json();
    }

    // Opción A: Envío automático de WhatsApp si hay teléfonos y proveedor configurado
    const rawWa = body.whatsapp_to || datos.whatsapp_to || [];
    const telefonosWa: string[] = (Array.isArray(rawWa) ? rawWa : String(rawWa).split(','))
      .map((t: any) => String(t || '').replace(/\D/g, ''))
      .filter((t: string) => t.length >= 10);

    const mensajeWa = [
      '📝 *Requisición Pendiente de Aprobación — SITC*',
      correlativoVal ? `• *Correlativo:* ${correlativoVal}` : null,
      `• *Solicitante:* ${datos.solicitante || 'N/A'}`,
      `• *Gerencia:* ${datos.gerencia || 'Operaciones'}`,
      `• *Centro de Costo:* ${datos.centro_costo || 'N/A'}`,
      datos.etapa ? `• *Etapa:* ${datos.etapa}` : null,
      '',
      '👉 *Revisar y aprobar en SITC:*',
      urlAprobacion,
    ]
      .filter(Boolean)
      .join('\n');

    const whatsappResult = await enviarWhatsAppAutomatico(telefonosWa, mensajeWa);

    return new Response(JSON.stringify({ email: emailResult, whatsapp: whatsappResult, url_aprobacion: urlAprobacion }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});