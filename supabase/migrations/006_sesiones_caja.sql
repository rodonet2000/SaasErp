-- ============================================================================
-- MIGRACIÓN 006: Sesiones de Caja (corte de caja con fondo inicial)
-- ============================================================================

CREATE TABLE IF NOT EXISTS sesiones_caja (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id     UUID NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  fecha           DATE NOT NULL DEFAULT CURRENT_DATE,
  fondo_inicial   NUMERIC(10,2) NOT NULL DEFAULT 0,
  hora_apertura   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  efectivo_declarado NUMERIC(10,2),
  hora_cierre     TIMESTAMPTZ,
  usuario_apertura UUID REFERENCES profiles(id),
  usuario_cierre  UUID REFERENCES profiles(id),
  notas           TEXT,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sesiones_caja_tenant_sucursal_fecha
  ON sesiones_caja(tenant_id, sucursal_id, fecha);
