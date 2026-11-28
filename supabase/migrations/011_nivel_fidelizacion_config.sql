-- ============================================================================
-- MIGRACIÓN 011: Tabla parametrizable de niveles del programa de fidelización
-- Niveles basados en INGRESOS mensuales (programa comercial).
-- ============================================================================

CREATE TABLE IF NOT EXISTS nivel_fidelizacion_config (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid        NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre         varchar(20) NOT NULL,            -- clave interna: platino|oro|plata|bronce|cobre
  label          text        NOT NULL,             -- etiqueta: Platino, Oro, etc.
  icono          text        NOT NULL DEFAULT '⭐',
  color_badge    text        NOT NULL DEFAULT 'bg-gray-100 text-gray-600',
  ingreso_minimo numeric(12,2) NOT NULL,
  ingreso_maximo numeric(12,2),                   -- NULL = sin límite superior
  orden          integer     NOT NULL,
  is_active      boolean     DEFAULT true,
  created_at     timestamptz DEFAULT now(),
  updated_at     timestamptz DEFAULT now(),
  UNIQUE(tenant_id, nombre)
);

CREATE INDEX IF NOT EXISTS idx_nivel_config_tenant ON nivel_fidelizacion_config(tenant_id);

CREATE TRIGGER set_updated_at_nivel_config
  BEFORE UPDATE ON nivel_fidelizacion_config
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

-- Seed: valores por defecto según programa de fidelizacion.docx
INSERT INTO nivel_fidelizacion_config
  (tenant_id, nombre, label, icono, color_badge, ingreso_minimo, ingreso_maximo, orden)
SELECT
  t.id,
  v.nombre, v.label, v.icono, v.color_badge, v.imin, v.imax, v.ord
FROM tenants t
CROSS JOIN (VALUES
  ('platino', 'Platino',  '💎', 'bg-violet-100 text-violet-700 border border-violet-200', 50000,  NULL,   1),
  ('oro',     'Oro',      '🥇', 'bg-amber-100  text-amber-700  border border-amber-200',  20000,  49999,  2),
  ('plata',   'Plata',    '🥈', 'bg-slate-100  text-slate-600  border border-slate-200',  10000,  19999,  3),
  ('bronce',  'Bronce',   '🥉', 'bg-orange-100 text-orange-700 border border-orange-200', 5000,   9999,   4),
  ('cobre',   'Cobre',    '🏅', 'bg-yellow-100 text-yellow-700 border border-yellow-200', 330,    4999,   5)
) AS v(nombre, label, icono, color_badge, imin, imax, ord)
ON CONFLICT (tenant_id, nombre) DO NOTHING;
