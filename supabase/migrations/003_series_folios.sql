-- ============================================================================
-- MIGRACIÓN 003: Catálogo de Series y Folio Secuencial
-- ============================================================================

-- Tabla catálogo de series por sucursal
CREATE TABLE IF NOT EXISTS series_folios (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id UUID NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  serie       VARCHAR(10) NOT NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('ticket', 'factura')),
  ultimo_folio INTEGER NOT NULL DEFAULT 0,
  is_default  BOOLEAN NOT NULL DEFAULT false,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(tenant_id, serie)
);

CREATE INDEX IF NOT EXISTS idx_series_tenant_sucursal
  ON series_folios(tenant_id, sucursal_id);

CREATE INDEX IF NOT EXISTS idx_series_tenant_tipo
  ON series_folios(tenant_id, sucursal_id, tipo);

-- Trigger updated_at
CREATE TRIGGER set_updated_at_series_folios
  BEFORE UPDATE ON series_folios
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

-- --------------------------------------------------------------------------
-- Función atómica next_folio: evita race conditions con UPDATE...RETURNING
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION next_folio(p_tenant_id UUID, p_serie VARCHAR)
RETURNS INTEGER
LANGUAGE plpgsql AS $$
DECLARE
  v_folio INTEGER;
BEGIN
  UPDATE series_folios
     SET ultimo_folio = ultimo_folio + 1
   WHERE tenant_id = p_tenant_id
     AND serie     = p_serie
     AND is_active = true
  RETURNING ultimo_folio INTO v_folio;

  IF v_folio IS NULL THEN
    RAISE EXCEPTION 'Serie % no encontrada o inactiva para tenant %', p_serie, p_tenant_id;
  END IF;

  RETURN v_folio;
END;
$$;

-- --------------------------------------------------------------------------
-- Columna folio_ticket en ordenes (ordenes históricas quedan NULL)
-- --------------------------------------------------------------------------
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS folio_ticket VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_ordenes_folio_ticket
  ON ordenes(tenant_id, folio_ticket);
