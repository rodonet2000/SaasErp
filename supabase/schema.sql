-- ============================================================================
-- ERP — Esquema de Base de Datos
-- Sistema SaaS multi-tenant para gestión de radiografías dentales
-- Plataforma: PostgreSQL (servidor propio)
-- ============================================================================

-- --------------------------------------------------------------------------
-- FUNCIÓN: gen_random_uuid() — sin extensiones, sin permisos de superusuario
-- Usa md5 sobre clock_timestamp + random para producir UUIDs únicos.
-- En PG >= 13 esta función ya existe en pg_catalog; CREATE OR REPLACE
-- simplemente crea una versión local en public (ambas coexisten sin error).
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION gen_random_uuid()
RETURNS uuid LANGUAGE sql AS $$
  SELECT md5(clock_timestamp()::text || random()::text)::uuid;
$$;

-- --------------------------------------------------------------------------
-- 0. USUARIOS — Tabla de autenticación propia (reemplaza auth.users de Supabase)
-- --------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- ============================================================================
-- 1. TABLAS PRINCIPALES
-- ============================================================================

-- --------------------------------------------------------------------------
-- 1.1 TENANTS — Cada clínica/empresa es un tenant
-- --------------------------------------------------------------------------
CREATE TABLE tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL,
  rfc varchar(13),
  razon_social text,
  regimen_fiscal varchar(3),
  codigo_postal varchar(5),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.2 SUCURSALES — Cada tenant puede tener múltiples sucursales (4 ramas)
-- --------------------------------------------------------------------------
CREATE TABLE sucursales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  direccion text,
  telefono varchar(15),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.3 PROFILES — Perfil de usuario, vinculado a users (tabla propia)
-- Roles: direccion (admin), asesor (vendedor), recepcion (operador), doctor (portal)
-- --------------------------------------------------------------------------
CREATE TABLE profiles (
  id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  sucursal_id uuid REFERENCES sucursales(id),
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('direccion', 'asesor', 'recepcion', 'doctor')),
  doctor_id uuid,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.4 ZONAS GEOGRÁFICAS — Agrupación geográfica de doctores
-- --------------------------------------------------------------------------
CREATE TABLE zonas_geograficas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  descripcion text
);

-- --------------------------------------------------------------------------
-- 1.5 ESPECIALIDADES — Catálogo de especialidades médicas/dentales
-- --------------------------------------------------------------------------
CREATE TABLE especialidades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL
);

-- --------------------------------------------------------------------------
-- 1.6 DOCTORES — Doctores referidores que envían pacientes
-- --------------------------------------------------------------------------
CREATE TABLE doctores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  especialidad_id uuid REFERENCES especialidades(id),
  telefono varchar(15),
  email text,
  direccion text,
  colonia text,
  codigo_postal varchar(5),
  ciudad text,
  zona_id uuid REFERENCES zonas_geograficas(id),
  asesor_id uuid REFERENCES profiles(id),
  notas text,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_doctores_tenant_zona ON doctores(tenant_id, zona_id);
CREATE INDEX idx_doctores_tenant_asesor ON doctores(tenant_id, asesor_id);
CREATE INDEX idx_doctores_tenant_nombre ON doctores(tenant_id, nombre);

-- --------------------------------------------------------------------------
-- 1.7 ESTUDIOS — Catálogo de estudios radiográficos (CRUD admin)
-- --------------------------------------------------------------------------
CREATE TABLE estudios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  descripcion text,
  precio numeric(10,2),
  clave_sat varchar(8),
  clave_unidad_sat varchar(3),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.8 PACIENTES — Datos básicos del paciente
-- --------------------------------------------------------------------------
CREATE TABLE pacientes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  edad integer,
  telefono varchar(15),
  email text,
  created_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.9 ORDENES — Orden de trabajo / ticket de servicio
-- --------------------------------------------------------------------------
CREATE TABLE ordenes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id uuid REFERENCES sucursales(id),
  paciente_id uuid REFERENCES pacientes(id),
  doctor_id uuid NOT NULL REFERENCES doctores(id),
  atendido_por uuid REFERENCES profiles(id),
  fecha timestamptz DEFAULT now(),
  prioridad text DEFAULT 'normal' CHECK (prioridad IN ('normal', 'urgente')),
  metodo_pago text CHECK (metodo_pago IN ('efectivo', 'transferencia', 'tarjeta_debito', 'tarjeta_credito')),
  subtotal numeric(10,2) DEFAULT 0,
  descuento numeric(10,2) DEFAULT 0,
  total numeric(10,2) DEFAULT 0,
  pago_recibido numeric(10,2) DEFAULT 0,
  cambio numeric(10,2) DEFAULT 0,
  fecha_entrega timestamptz,
  notas text,
  estado text DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'en_proceso', 'entregado', 'cancelado')),
  invoice_id uuid,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_ordenes_tenant_fecha ON ordenes(tenant_id, fecha);
CREATE INDEX idx_ordenes_tenant_doctor ON ordenes(tenant_id, doctor_id);
CREATE INDEX idx_ordenes_tenant_sucursal_fecha ON ordenes(tenant_id, sucursal_id, fecha);

-- --------------------------------------------------------------------------
-- 1.10 ORDEN_ITEMS — Líneas de detalle de cada orden
-- --------------------------------------------------------------------------
CREATE TABLE orden_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_id uuid NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  estudio_id uuid REFERENCES estudios(id),
  cantidad integer DEFAULT 1,
  precio_unitario numeric(10,2),
  importe numeric(10,2)
);

-- --------------------------------------------------------------------------
-- 1.11 GASTOS CAJA CHICA — Control de gastos por sucursal
-- --------------------------------------------------------------------------
CREATE TABLE gastos_caja_chica (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id uuid REFERENCES sucursales(id),
  fecha timestamptz DEFAULT now(),
  concepto text NOT NULL,
  monto numeric(10,2) NOT NULL,
  categoria text CHECK (categoria IN ('renta', 'internet', 'proveedores', 'limpieza', 'papeleria', 'otros')),
  registrado_por uuid REFERENCES profiles(id),
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_gastos_tenant_sucursal_fecha ON gastos_caja_chica(tenant_id, sucursal_id, fecha);

-- --------------------------------------------------------------------------
-- 1.12 METAS MENSUALES — Metas de venta por sucursal y mes
-- --------------------------------------------------------------------------
CREATE TABLE metas_mensuales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id uuid REFERENCES sucursales(id),
  anio integer NOT NULL,
  mes integer NOT NULL CHECK (mes >= 1 AND mes <= 12),
  meta_monto numeric(12,2) NOT NULL,
  UNIQUE(tenant_id, sucursal_id, anio, mes)
);

-- --------------------------------------------------------------------------
-- 1.13 CUENTAS POR COBRAR — Seguimiento de pagos pendientes
-- --------------------------------------------------------------------------
CREATE TABLE cuentas_por_cobrar (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  sucursal_id uuid REFERENCES sucursales(id),
  orden_id uuid REFERENCES ordenes(id),
  monto numeric(10,2) NOT NULL,
  estado text DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'cobrado', 'cancelado')),
  fecha_cobro timestamptz,
  notas text,
  created_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.14 RECEPTORES FISCAL — Catálogo de receptores para facturación CFDI
-- --------------------------------------------------------------------------
CREATE TABLE receptores_fiscal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rfc varchar(13) NOT NULL,
  razon_social text NOT NULL,
  regimen_fiscal varchar(3) NOT NULL,
  codigo_postal varchar(5) NOT NULL,
  uso_cfdi varchar(4) DEFAULT 'G03',
  email text,
  is_active boolean DEFAULT true,
  UNIQUE(tenant_id, rfc)
);

-- --------------------------------------------------------------------------
-- 1.15 CSD CREDENTIALS — Certificados de Sello Digital para timbrado CFDI
-- --------------------------------------------------------------------------
CREATE TABLE csd_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  rfc varchar(13) NOT NULL,
  cer_pem text NOT NULL,
  key_pem_encrypted text NOT NULL,
  cer_number varchar(20) NOT NULL,
  valid_from timestamptz NOT NULL,
  valid_to timestamptz NOT NULL,
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  UNIQUE(tenant_id, rfc)
);

-- --------------------------------------------------------------------------
-- 1.16 INVOICES — Facturas CFDI generadas
-- --------------------------------------------------------------------------
CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  uuid_fiscal varchar(36),
  serie varchar(10),
  folio integer,
  fecha timestamptz NOT NULL,
  emisor_rfc varchar(13) NOT NULL,
  emisor_nombre text NOT NULL,
  receptor_id uuid REFERENCES receptores_fiscal(id),
  receptor_rfc varchar(13) NOT NULL,
  receptor_nombre text NOT NULL,
  subtotal numeric(12,2) NOT NULL,
  total_impuestos numeric(12,2) DEFAULT 0,
  total numeric(12,2) NOT NULL,
  forma_pago varchar(2),
  metodo_pago varchar(3) DEFAULT 'PUE',
  uso_cfdi varchar(4) DEFAULT 'G03',
  xml_timbrado text,
  status varchar(20) DEFAULT 'draft' CHECK (status IN ('draft', 'stamped', 'cancelled')),
  cancel_reason varchar(2),
  cancel_uuid varchar(36),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- --------------------------------------------------------------------------
-- 1.17 INVOICE_ITEMS — Conceptos de cada factura CFDI
-- --------------------------------------------------------------------------
CREATE TABLE invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  clave_prod_serv varchar(8) NOT NULL,
  clave_unidad varchar(3) NOT NULL DEFAULT 'ACT',
  descripcion text NOT NULL,
  cantidad numeric(10,2) NOT NULL DEFAULT 1,
  valor_unitario numeric(12,2) NOT NULL,
  importe numeric(12,2) NOT NULL,
  objeto_imp varchar(2) DEFAULT '02',
  tasa_iva numeric(5,4) DEFAULT 0.16,
  importe_iva numeric(12,2) DEFAULT 0,
  created_at timestamptz DEFAULT now()
);


-- ============================================================================
-- 2. FUNCIONES Y TRIGGERS
-- ============================================================================

-- --------------------------------------------------------------------------
-- 2.1 TRIGGER: Actualizar campo updated_at automáticamente
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at_profiles
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

CREATE TRIGGER set_updated_at_doctores
  BEFORE UPDATE ON doctores
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

CREATE TRIGGER set_updated_at_ordenes
  BEFORE UPDATE ON ordenes
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

CREATE TRIGGER set_updated_at_invoices
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

-- --------------------------------------------------------------------------
-- NOTA: El trigger on_auth_user_created y la función get_user_context()
-- eran específicos de Supabase (usaban auth.users y auth.uid()).
-- Con PostgreSQL puro, la creación de usuarios y perfiles se maneja
-- directamente en el código de la aplicación (src/actions/auth.ts).
-- La función get_user_context() ya no es necesaria porque el contexto
-- del usuario se obtiene del JWT en cada server action.
-- --------------------------------------------------------------------------

-- --------------------------------------------------------------------------
-- 2.4 FUNCIÓN: Buscar doctores para dropdown (autocompletado)
-- Filtra por tenant del usuario autenticado y término de búsqueda
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION search_doctores_for_dropdown(p_tenant_id uuid, search_term text)
RETURNS TABLE(id uuid, nombre text, especialidad_nombre text)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT d.id, d.nombre, COALESCE(e.nombre, '') AS especialidad_nombre
  FROM doctores d
  LEFT JOIN especialidades e ON e.id = d.especialidad_id
  WHERE d.tenant_id = p_tenant_id
    AND d.is_active = true
    AND (
      search_term = ''
      OR d.nombre ILIKE '%' || search_term || '%'
    )
  ORDER BY d.nombre
  LIMIT 20;
END;
$$;


-- ============================================================================
-- 3. VISTA: MÉTRICAS DE DOCTORES
-- ============================================================================

-- --------------------------------------------------------------------------
-- Vista materializada con métricas de fidelización, tendencia e ingresos
-- por doctor. Usa los últimos 3 meses de órdenes no canceladas.
-- --------------------------------------------------------------------------
CREATE OR REPLACE VIEW view_doctores_metricas AS
WITH
  -- Pacientes por mes por doctor (últimos 3 meses, excluyendo cancelados)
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

  -- Promedio de pacientes en los últimos 3 meses
  promedios AS (
    SELECT
      doctor_id,
      tenant_id,
      AVG(total_pacientes) AS pacientes_promedio_3m,
      SUM(ingresos) AS ingresos_3m
    FROM pacientes_por_mes
    GROUP BY doctor_id, tenant_id
  ),

  -- Datos del mes actual
  mes_actual AS (
    SELECT
      doctor_id,
      tenant_id,
      COALESCE(total_pacientes, 0) AS pacientes_mes_actual,
      COALESCE(ingresos, 0) AS ingresos_mes_actual
    FROM pacientes_por_mes
    WHERE mes = date_trunc('month', now())
  ),

  -- Última visita por doctor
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

  -- Nivel de fidelización basado en promedio de pacientes de 3 meses
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 10 THEN 'alto'
    WHEN COALESCE(p.pacientes_promedio_3m, 0) >= 5 THEN 'medio'
    ELSE 'bajo'
  END AS nivel_fidelizacion,

  -- Tendencia: comparación mes actual vs promedio 3 meses
  CASE
    WHEN COALESCE(p.pacientes_promedio_3m, 0) = 0 THEN 'sin_datos'
    WHEN COALESCE(ma.pacientes_mes_actual, 0) > COALESCE(p.pacientes_promedio_3m, 0) THEN 'subiendo'
    WHEN COALESCE(ma.pacientes_mes_actual, 0) < COALESCE(p.pacientes_promedio_3m, 0) THEN 'bajando'
    ELSE 'estable'
  END AS tendencia,

  -- Estatus basado en última visita
  CASE
    WHEN uv.ultima_visita IS NULL THEN 'nuevo'
    WHEN uv.ultima_visita >= now() - interval '30 days' THEN 'activo'
    WHEN uv.ultima_visita >= now() - interval '90 days' THEN 'inactivo'
    ELSE 'critico'
  END AS estatus,

  COALESCE(ma.pacientes_mes_actual, 0) AS pacientes_mes_actual,
  COALESCE(p.pacientes_promedio_3m, 0)::numeric(10,2) AS pacientes_promedio_3m,
  COALESCE(ma.ingresos_mes_actual, 0) AS ingresos_mes_actual,
  COALESCE(p.ingresos_3m, 0) AS ingresos_3m,
  uv.ultima_visita,

  -- Nombres de relaciones
  pf.full_name AS asesor_nombre,
  zg.nombre AS zona_nombre,
  esp.nombre AS especialidad_nombre

FROM doctores d
LEFT JOIN promedios p ON p.doctor_id = d.id AND p.tenant_id = d.tenant_id
LEFT JOIN mes_actual ma ON ma.doctor_id = d.id AND ma.tenant_id = d.tenant_id
LEFT JOIN ultima_visita_cte uv ON uv.doctor_id = d.id AND uv.tenant_id = d.tenant_id
LEFT JOIN profiles pf ON pf.id = d.asesor_id
LEFT JOIN zonas_geograficas zg ON zg.id = d.zona_id
LEFT JOIN especialidades esp ON esp.id = d.especialidad_id;


-- ============================================================================
-- 4. SEGURIDAD
-- ============================================================================
-- NOTA: Las políticas RLS de Supabase (que usaban auth.uid() y get_user_context())
-- han sido eliminadas ya que no aplican en PostgreSQL puro.
-- La seguridad multi-tenant se aplica en la capa de aplicación:
-- cada server action verifica el JWT y filtra por tenant_id del usuario.
-- Ver: src/shared/lib/db/session.ts y src/actions/*
-- ============================================================================
-- 5. DATOS SEMILLA (SEED DATA)
-- ============================================================================

-- --------------------------------------------------------------------------
-- NOTA: El doctor "SIN REFERENCIA" debe insertarse POR CADA TENANT.
-- Al crear un nuevo tenant, ejecutar:
--
--   INSERT INTO doctores (id, tenant_id, nombre, is_active)
--   VALUES ('00000000-0000-0000-0000-000000000000', '<TENANT_ID>', 'SIN REFERENCIA', true);
--
-- Este doctor se usa cuando un paciente no tiene doctor referidor.
-- Se recomienda incluir esto en la lógica de creación de tenant
-- (por ejemplo, en un trigger o función de onboarding).
-- --------------------------------------------------------------------------
