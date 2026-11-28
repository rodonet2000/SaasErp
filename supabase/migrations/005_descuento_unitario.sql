-- Agrega descuento por concepto en orden_items
ALTER TABLE orden_items
  ADD COLUMN IF NOT EXISTS descuento_unitario numeric(10,2) NOT NULL DEFAULT 0;
