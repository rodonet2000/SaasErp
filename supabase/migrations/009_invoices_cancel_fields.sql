-- Migration 009: Campos de cancelación en invoices
-- folio_sustitucion: UUID del CFDI que sustituye a este (motivo 01)
-- cancelled_by: usuario que realizó la cancelación (auditoría)

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS folio_sustitucion TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS cancelled_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
