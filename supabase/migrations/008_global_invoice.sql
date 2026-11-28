-- Migration 008: Factura Global — columna global_invoice_id en ordenes
-- Permite rastrear qué órdenes ya fueron incluidas en una factura global
-- para prevenir doble-facturación.

ALTER TABLE ordenes
  ADD COLUMN IF NOT EXISTS global_invoice_id UUID
    REFERENCES invoices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ordenes_global_invoice_id
  ON ordenes(global_invoice_id)
  WHERE global_invoice_id IS NULL;
