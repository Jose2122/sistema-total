-- ============================================================================
-- SOPORTE DE NOTIFICACIONES WHATSAPP PARA APROBACIÓN DE REQUISICIONES (SITC)
-- Agrega el campo telefono_whatsapp en perfiles (formato internacional sin + ni espacios,
-- ej: 584121234567) para envío automático y enlace directo de aprobación.
-- ============================================================================

ALTER TABLE public.perfiles
  ADD COLUMN IF NOT EXISTS telefono_whatsapp VARCHAR(30);
