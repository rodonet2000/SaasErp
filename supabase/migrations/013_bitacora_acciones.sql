-- ============================================================================
-- MIGRACIÓN 013: Bitácora de acciones del Coordinador Comercial
-- ============================================================================
CREATE TABLE IF NOT EXISTS bitacora_acciones (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  usuario_id     uuid        NOT NULL REFERENCES profiles(id),
  usuario_nombre text        NOT NULL,
  accion         text        NOT NULL,   -- 'anonimizar_paciente' | 'unificar_doctores'
  entidad        text        NOT NULL,   -- 'pacientes' | 'doctores'
  entidad_id     text,
  detalle        jsonb,
  created_at     timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bitacora_tenant     ON bitacora_acciones(tenant_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_usuario    ON bitacora_acciones(usuario_id);
CREATE INDEX IF NOT EXISTS idx_bitacora_created_at ON bitacora_acciones(created_at DESC);
