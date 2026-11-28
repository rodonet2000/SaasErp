-- ============================================================================
-- MIGRACIÓN 001: Tabla `convenios` y `ordenes.convenio_id`
--
-- POR QUÉ EXISTE ESTA MIGRACIÓN (y por qué lleva el número 001)
--
-- `convenios` se creó a mano directamente en la base de producción, fuera del
-- control de versiones. No la define `supabase/schema.sql` ni ninguna
-- migración: las únicas que la mencionan son la 033 y la 034, y solo para
-- REFERENCIARLA. Lo mismo pasa con la columna `ordenes.convenio_id`, que la
-- aplicación inserta en `src/actions/ordenes.ts:112` pero nadie declara.
--
-- Consecuencia: hasta hoy el repositorio NO podía reconstruir la base desde
-- cero. En un servidor limpio, la migración 033 abortaría con
-- "relation convenios does not exist" al crear su clave foránea. Nunca se
-- detectó porque nunca se había levantado este proyecto desde cero — se
-- descubrió al preparar el despliegue del servidor local (2026-09-04).
--
-- Va numerada 001 porque la secuencia empieza en 002 y esta tabla es
-- anterior a todas: se aplica justo después de `schema.sql` (que crea
-- `tenants` y `ordenes`) y antes que cualquier migración que la use.
--
-- Definición tomada del esquema real de producción
-- (backup/dump-postgres-202605081228.sql:147), no inventada.
--
-- Idempotente. No inserta datos: los convenios se dan de alta desde
-- /admin/convenios.
-- ============================================================================

CREATE TABLE IF NOT EXISTS convenios (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id            uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre               text NOT NULL,
  descuento_porcentaje numeric(5,2) NOT NULL DEFAULT 0,
  is_active            boolean DEFAULT true,
  created_at           timestamptz DEFAULT now(),

  CONSTRAINT convenios_descuento_porcentaje_check
    CHECK (descuento_porcentaje >= 0 AND descuento_porcentaje <= 100)
);

CREATE INDEX IF NOT EXISTS idx_convenios_tenant_activo
  ON convenios(tenant_id, is_active);

-- La orden puede facturarse contra un convenio (aplica su descuento, y desde
-- el PRP-012 también define a quién se le cobra a crédito).
ALTER TABLE ordenes
  ADD COLUMN IF NOT EXISTS convenio_id uuid REFERENCES convenios(id);

CREATE INDEX IF NOT EXISTS idx_ordenes_convenio
  ON ordenes(convenio_id) WHERE convenio_id IS NOT NULL;
