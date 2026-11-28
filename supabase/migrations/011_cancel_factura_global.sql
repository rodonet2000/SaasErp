-- Migration 011: Cancelacion de factura global — reactivar tickets para refacturar
-- Al cancelar una factura global ante el SAT, las ordenes vinculadas se liberan
-- (global_invoice_id -> NULL) y se guarda referencia a la factura cancelada
-- en global_invoice_id_anterior para validar el total al volver a facturar.

ALTER TABLE ordenes
  ADD COLUMN IF NOT EXISTS global_invoice_id_anterior UUID
    REFERENCES invoices(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ordenes_global_invoice_id_anterior
  ON ordenes(global_invoice_id_anterior)
  WHERE global_invoice_id_anterior IS NOT NULL;
