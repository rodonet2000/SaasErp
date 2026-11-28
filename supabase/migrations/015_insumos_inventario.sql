-- ============================================================================
-- MIGRACIÓN 015: Módulo de Insumos e Inventario
-- 6 tablas nuevas + campo es_almacen_central en sucursales
-- ============================================================================

BEGIN;

-- Marcar almacén central en sucursales
ALTER TABLE sucursales
  ADD COLUMN IF NOT EXISTS es_almacen_central BOOLEAN NOT NULL DEFAULT FALSE;

-- Catálogo maestro de insumos
CREATE TABLE IF NOT EXISTS insumos (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID          NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre          TEXT          NOT NULL,
  descripcion     TEXT,
  unidad_medida   TEXT          NOT NULL DEFAULT 'pieza',
  cantidad_minima NUMERIC(10,3) NOT NULL DEFAULT 0,
  costo_promedio  NUMERIC(10,2) NOT NULL DEFAULT 0,
  categoria       TEXT,
  codigo          TEXT,
  is_active       BOOLEAN       NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ   DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_insumos_tenant   ON insumos(tenant_id);
CREATE INDEX IF NOT EXISTS idx_insumos_categoria ON insumos(tenant_id, categoria);

-- Existencias por almacén (una fila por insumo x sucursal)
CREATE TABLE IF NOT EXISTS inventario_existencias (
  id          UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID          NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  insumo_id   UUID          NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
  sucursal_id UUID          NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  cantidad    NUMERIC(10,3) NOT NULL DEFAULT 0,
  updated_at  TIMESTAMPTZ   DEFAULT NOW(),
  UNIQUE (insumo_id, sucursal_id)
);

CREATE INDEX IF NOT EXISTS idx_existencias_tenant   ON inventario_existencias(tenant_id);
CREATE INDEX IF NOT EXISTS idx_existencias_insumo   ON inventario_existencias(insumo_id);
CREATE INDEX IF NOT EXISTS idx_existencias_sucursal ON inventario_existencias(sucursal_id);

-- Movimientos de inventario (kardex)
CREATE TABLE IF NOT EXISTS inventario_movimientos (
  id              UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID          NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  insumo_id       UUID          NOT NULL REFERENCES insumos(id) ON DELETE CASCADE,
  sucursal_id     UUID          NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  tipo            TEXT          NOT NULL CHECK (tipo IN ('entrada', 'salida')),
  concepto        TEXT          NOT NULL,
  cantidad        NUMERIC(10,3) NOT NULL CHECK (cantidad > 0),
  costo_unitario  NUMERIC(10,2),
  costo_total     NUMERIC(10,2),
  referencia_id   UUID,
  referencia_tipo TEXT,
  notas           TEXT,
  registrado_por  UUID          REFERENCES profiles(id),
  fecha           DATE          NOT NULL DEFAULT CURRENT_DATE,
  created_at      TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movimientos_tenant   ON inventario_movimientos(tenant_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_insumo   ON inventario_movimientos(insumo_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_sucursal ON inventario_movimientos(sucursal_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha    ON inventario_movimientos(fecha DESC);

-- Proveedores
CREATE TABLE IF NOT EXISTS proveedores (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  UUID        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre     TEXT        NOT NULL,
  contacto   TEXT,
  telefono   TEXT,
  email      TEXT,
  rfc        TEXT,
  notas      TEXT,
  is_active  BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proveedores_tenant ON proveedores(tenant_id);

-- Órdenes de compra
CREATE TABLE IF NOT EXISTS ordenes_compra (
  id             UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID          NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  proveedor_id   UUID          NOT NULL REFERENCES proveedores(id),
  sucursal_id    UUID          NOT NULL REFERENCES sucursales(id),
  folio          TEXT          NOT NULL,
  fecha_emision  DATE          NOT NULL DEFAULT CURRENT_DATE,
  fecha_esperada DATE,
  estado         TEXT          NOT NULL DEFAULT 'borrador'
                   CHECK (estado IN ('borrador','aprobada','recibida_parcial','recibida','cancelada')),
  total          NUMERIC(10,2) NOT NULL DEFAULT 0,
  notas          TEXT,
  creado_por     UUID          REFERENCES profiles(id),
  created_at     TIMESTAMPTZ   DEFAULT NOW(),
  updated_at     TIMESTAMPTZ   DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ordenes_compra_tenant    ON ordenes_compra(tenant_id);
CREATE INDEX IF NOT EXISTS idx_ordenes_compra_proveedor ON ordenes_compra(proveedor_id);

-- Detalle de órdenes de compra
CREATE TABLE IF NOT EXISTS ordenes_compra_items (
  id                UUID          PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_compra_id   UUID          NOT NULL REFERENCES ordenes_compra(id) ON DELETE CASCADE,
  tenant_id         UUID          NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  insumo_id         UUID          NOT NULL REFERENCES insumos(id),
  cantidad_pedida   NUMERIC(10,3) NOT NULL,
  cantidad_recibida NUMERIC(10,3) NOT NULL DEFAULT 0,
  precio_unitario   NUMERIC(10,2) NOT NULL DEFAULT 0,
  importe           NUMERIC(10,2) NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_oc_items_orden ON ordenes_compra_items(orden_compra_id);

-- Trigger updated_at para insumos
CREATE OR REPLACE FUNCTION trigger_set_updated_at_insumos()
RETURNS trigger AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at_insumos
  BEFORE UPDATE ON insumos
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at_insumos();

CREATE TRIGGER set_updated_at_proveedores
  BEFORE UPDATE ON proveedores
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at_insumos();

CREATE TRIGGER set_updated_at_ordenes_compra
  BEFORE UPDATE ON ordenes_compra
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at_insumos();

CREATE TRIGGER set_updated_at_existencias
  BEFORE UPDATE ON inventario_existencias
  FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at_insumos();

-- Verificar tablas creadas
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('insumos','inventario_existencias','inventario_movimientos',
                     'proveedores','ordenes_compra','ordenes_compra_items')
ORDER BY table_name;

COMMIT;
