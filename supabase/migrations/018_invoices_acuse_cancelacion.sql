-- Migration 016: Agregar columna acuse_cancelacion a invoices
-- Guarda el acuse de cancelacion (XML/base64) que devuelve el PAC (Finkok)
-- al cancelar un CFDI, para poder visualizarlo o descargarlo despues.

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS acuse_cancelacion TEXT;
