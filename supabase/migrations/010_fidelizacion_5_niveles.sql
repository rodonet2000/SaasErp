-- ============================================================================
-- MIGRACIÓN 010: Sistema de Fidelización 5 Niveles
-- Corrige umbrales de view_doctores_metricas según FEATURES.docx y
-- crea tabla doctor_info_comercial para gestión comercial de doctores.
-- ============================================================================

-- 1. Recrear vista con umbrales correctos (PLATINO/ORO/PLATA/BRONCE/INACTIVO)
CREATE OR REPLACE VIEW view_doctores_metricas AS
WITH
  pacientes_por_mes AS (
    SELECT
      o.doctor_id, o.tenant_id,
      date_trunc('month', o.fecha) AS mes,
      COUNT(DISTINCT o.paciente_id) AS total_pacientes,
      SUM(o.total) AS ingresos
    FROM ordenes o
    WHERE o.estado != 'cancelado'
      AND o.fecha >= date_trunc('month', now()) - interval '3 months'
    GROUP BY o.doctor_id, o.tenant_id, date_trunc('month', o.fecha)
  ),
  promedios AS (
    SELECT doctor_id, tenant_id,
      AVG(total_pacientes)  AS pacientes_promedio_3m,
      SUM(ingresos)         AS ingresos_3m
    FROM pacientes_por_mes
    GROUP BY doctor_id, tenant_id
  ),
  mes_actual AS (
    SELECT doctor_id, tenant_id,
      COALESCE(total_pacientes, 0) AS pacientes_mes_actual,
      COALESCE(ingresos, 0)        AS ingresos_mes_actual
    FROM pacientes_por_mes
    WHERE mes = date_trunc('month', now())
  ),
  ultima_visita_cte AS (
    SELECT doctor_id, tenant_id, MAX(fecha) AS ultima_visita
    FROM ordenes
    WHERE estado != 'cancelado'
    GROUP BY doctor_id, tenant_id
  )
SELECT
  d.*,
  -- NIVEL: umbrales exactos según FEATURES.docx
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 12 THEN 'platino'
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 6  THEN 'oro'
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 3  THEN 'plata'
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 1  THEN 'bronce'
    ELSE 'inactivo'
  END AS nivel_fidelizacion,
  -- TENDENCIA: 4 valores canónicos (±15% de tolerancia)
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) = 0                                             THEN 'sin_datos'
    WHEN COALESCE(ma.pacientes_mes_actual, 0)::numeric > COALESCE(p.pacientes_promedio_3m, 0) * 1.15 THEN 'subiendo'
    WHEN COALESCE(ma.pacientes_mes_actual, 0)::numeric < COALESCE(p.pacientes_promedio_3m, 0) * 0.85 THEN 'bajando'
    ELSE 'estable'
  END AS tendencia,
  -- ESTATUS: basado en última visita
  CASE
    WHEN uv.ultima_visita IS NULL                             THEN 'nuevo'
    WHEN uv.ultima_visita >= now() - interval '30 days'       THEN 'activo'
    WHEN uv.ultima_visita >= now() - interval '90 days'       THEN 'inactivo'
    ELSE                                                           'critico'
  END AS estatus,
  COALESCE(ma.pacientes_mes_actual, 0)                    AS pacientes_mes_actual,
  COALESCE(p.pacientes_promedio_3m, 0)::numeric(10,2)    AS pacientes_promedio_3m,
  COALESCE(ma.ingresos_mes_actual, 0)                    AS ingresos_mes_actual,
  COALESCE(p.ingresos_3m, 0)                             AS ingresos_3m,
  uv.ultima_visita,
  pf.full_name   AS asesor_nombre,
  zg.nombre      AS zona_nombre,
  esp.nombre     AS especialidad_nombre
FROM doctores d
LEFT JOIN promedios          p   ON p.doctor_id  = d.id AND p.tenant_id  = d.tenant_id
LEFT JOIN mes_actual         ma  ON ma.doctor_id = d.id AND ma.tenant_id = d.tenant_id
LEFT JOIN ultima_visita_cte  uv  ON uv.doctor_id = d.id AND uv.tenant_id = d.tenant_id
LEFT JOIN profiles           pf  ON pf.id        = d.asesor_id
LEFT JOIN zonas_geograficas  zg  ON zg.id        = d.zona_id
LEFT JOIN especialidades     esp ON esp.id       = d.especialidad_id;

-- 2. Tabla de información comercial vinculada a doctores (1-a-1)
CREATE TABLE IF NOT EXISTS doctor_info_comercial (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id             uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  doctor_id             uuid NOT NULL REFERENCES doctores(id) ON DELETE CASCADE,
  -- Datos del consultorio
  nombre_consultorio    text,
  direccion_consultorio text,
  horario_atencion      text,
  -- Contacto comercial
  whatsapp              varchar(20),
  facebook              text,
  instagram             text,
  -- Gestión comercial
  potencial_mensual     integer,       -- pacientes/mes que PODRÍA enviar
  observaciones         text,
  fecha_ultimo_contacto date,
  proxima_visita        date,
  resultado_visita      text,
  -- Control
  created_by            uuid REFERENCES profiles(id),
  created_at            timestamptz DEFAULT now(),
  updated_at            timestamptz DEFAULT now(),
  UNIQUE(doctor_id)
);

CREATE INDEX IF NOT EXISTS idx_info_comercial_tenant ON doctor_info_comercial(tenant_id);
CREATE INDEX IF NOT EXISTS idx_info_comercial_doctor ON doctor_info_comercial(doctor_id);

CREATE TRIGGER set_updated_at_info_comercial
  BEFORE UPDATE ON doctor_info_comercial
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();
