ALTER TABLE sucursales
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'sucursal'
  CONSTRAINT sucursales_tipo_check CHECK (tipo IN ('sucursal', 'almacen_interno'));
