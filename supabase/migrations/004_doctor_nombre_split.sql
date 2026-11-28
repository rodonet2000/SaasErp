-- ============================================================================
-- MIGRACIÓN 004: Dividir nombre del doctor en nombres + apellidos
-- ============================================================================

-- 1. Agregar columnas nuevas
ALTER TABLE doctores
  ADD COLUMN IF NOT EXISTS nombres          TEXT,
  ADD COLUMN IF NOT EXISTS apellido_paterno TEXT,
  ADD COLUMN IF NOT EXISTS apellido_materno TEXT;

-- 2. Migrar datos existentes: todo lo que estaba en `nombre` pasa a `nombres`
UPDATE doctores SET nombres = nombre WHERE nombres IS NULL AND nombre IS NOT NULL;

-- 3. NOT NULL después de migrar
ALTER TABLE doctores ALTER COLUMN nombres SET NOT NULL;

-- 4. Dropear vista que depende de `nombre`, luego la columna, luego recrear
DROP VIEW IF EXISTS view_doctores_metricas;
ALTER TABLE doctores DROP COLUMN IF EXISTS nombre;

-- 5. Columna generada `nombre` (retrocompatibilidad: todo el código que lee sigue igual)
ALTER TABLE doctores ADD COLUMN nombre TEXT GENERATED ALWAYS AS (
  TRIM(
    COALESCE(nombres, '') ||
    CASE WHEN apellido_paterno IS NOT NULL AND apellido_paterno <> ''
         THEN ' ' || apellido_paterno ELSE '' END ||
    CASE WHEN apellido_materno IS NOT NULL AND apellido_materno <> ''
         THEN ' ' || apellido_materno ELSE '' END
  )
) STORED;

CREATE INDEX IF NOT EXISTS idx_doctores_nombre_gen ON doctores(tenant_id, nombre);

-- 6. Recrear view_doctores_metricas (igual que antes — usa `d.*` que ya incluye nombre generado)
CREATE OR REPLACE VIEW view_doctores_metricas AS
WITH
  pacientes_por_mes AS (
    SELECT
      o.doctor_id,
      o.tenant_id,
      date_trunc('month', o.fecha) AS mes,
      COUNT(DISTINCT o.paciente_id) AS total_pacientes,
      SUM(o.total) AS ingresos
    FROM ordenes o
    WHERE o.estado != 'cancelado'
      AND o.fecha >= date_trunc('month', now()) - interval '3 months'
    GROUP BY o.doctor_id, o.tenant_id, date_trunc('month', o.fecha)
  ),
  promedios AS (
    SELECT
      doctor_id,
      tenant_id,
      AVG(total_pacientes) AS pacientes_promedio_3m,
      SUM(ingresos) AS ingresos_3m
    FROM pacientes_por_mes
    GROUP BY doctor_id, tenant_id
  ),
  mes_actual AS (
    SELECT
      doctor_id,
      tenant_id,
      COALESCE(total_pacientes, 0) AS pacientes_mes_actual,
      COALESCE(ingresos, 0) AS ingresos_mes_actual
    FROM pacientes_por_mes
    WHERE mes = date_trunc('month', now())
  ),
  ultima_visita_cte AS (
    SELECT
      doctor_id,
      tenant_id,
      MAX(fecha) AS ultima_visita
    FROM ordenes
    WHERE estado != 'cancelado'
    GROUP BY doctor_id, tenant_id
  )
SELECT
  d.*,
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 10 THEN 'alto'
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 5  THEN 'medio'
    ELSE 'bajo'
  END AS nivel_fidelizacion,
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) = 0 THEN 'sin_datos'
    WHEN COALESCE(ma.pacientes_mes_actual, 0) > COALESCE(p.pacientes_promedio_3m, 0) THEN 'subiendo'
    WHEN COALESCE(ma.pacientes_mes_actual, 0) < COALESCE(p.pacientes_promedio_3m, 0) THEN 'bajando'
    ELSE 'estable'
  END AS tendencia,
  CASE
    WHEN uv.ultima_visita IS NULL                              THEN 'nuevo'
    WHEN uv.ultima_visita >= now() - interval '30 days'       THEN 'activo'
    WHEN uv.ultima_visita >= now() - interval '90 days'       THEN 'inactivo'
    ELSE 'critico'
  END AS estatus,
  COALESCE(ma.pacientes_mes_actual, 0)           AS pacientes_mes_actual,
  COALESCE(p.pacientes_promedio_3m, 0)::numeric(10,2) AS pacientes_promedio_3m,
  COALESCE(ma.ingresos_mes_actual, 0)            AS ingresos_mes_actual,
  COALESCE(p.ingresos_3m, 0)                     AS ingresos_3m,
  uv.ultima_visita,
  pf.full_name   AS asesor_nombre,
  zg.nombre      AS zona_nombre,
  esp.nombre     AS especialidad_nombre
FROM doctores d
LEFT JOIN promedios p        ON p.doctor_id   = d.id AND p.tenant_id   = d.tenant_id
LEFT JOIN mes_actual ma      ON ma.doctor_id  = d.id AND ma.tenant_id  = d.tenant_id
LEFT JOIN ultima_visita_cte uv ON uv.doctor_id = d.id AND uv.tenant_id = d.tenant_id
LEFT JOIN profiles pf        ON pf.id = d.asesor_id
LEFT JOIN zonas_geograficas zg  ON zg.id = d.zona_id
LEFT JOIN especialidades esp ON esp.id = d.especialidad_id;
