-- PRP-011 (Fase 4): Bitácora de acceso inmutable para trazabilidad
-- NOM-024-SSA3-2012 sobre entidades sensibles (pacientes, doctores,
-- csd_credentials como mínimo — ver integración en la capa de aplicación,
-- src/shared/lib/db/audit.ts).
--
-- Contexto (ver PRP-011 Fases 1-2, ya completadas):
--   - `current_tenant_id()` / `current_app_role()` / `current_user_id()` ya
--     existen (030_rls_policies_core_tables.sql), leen las variables de
--     sesión Postgres fijadas por `src/shared/lib/db/pool.ts` desde el
--     AsyncLocalStorage de `session-context.ts`.
--   - `log_audit()` reutiliza esas 3 funciones — NO usa `auth.uid()` (este
--     stack no usa Supabase Auth, ver Fase 1).
--
-- IMPORTANTE: esta migración por sí sola NO cambia el comportamiento de
-- producción. La app sigue conectando como `postgres` (superusuario, bypass
-- de RLS) hasta el cutover explícito de DB_USER a `app_user` (029), diferido
-- a una fase posterior del PRP-011.
--
-- Esta migración es IDEMPOTENTE donde aplica (`DROP POLICY IF EXISTS` antes
-- de cada `CREATE POLICY`, `CREATE OR REPLACE FUNCTION`). `CREATE TABLE` no
-- lleva `IF NOT EXISTS` porque es la primera vez que se crea `audit_trail`.
--
-- NO SE APLICÓ esta migración contra ninguna base de datos real como parte
-- de este trabajo (ni Supabase MCP, ni `execute_sql`, ni `psql`).

-- ============================================================================
-- 1. TABLA audit_trail — inmutable por diseño (sin updated_at, sin policy de
--    UPDATE/DELETE más abajo)
-- ============================================================================
CREATE TABLE audit_trail (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  user_id uuid NOT NULL REFERENCES profiles(id),
  user_role text NOT NULL,
  user_name text NOT NULL,
  action text NOT NULL CHECK (action IN (
    'create','read','update','delete',
    'login','logout','failed_login',
    'export_pdf','export_excel','print'
  )),
  resource_type text NOT NULL,
  resource_id text,
  details jsonb,
  previous_data jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
  -- SIN updated_at a propósito: inmutable
);

CREATE INDEX idx_audit_trail_tenant_date ON audit_trail(tenant_id, created_at DESC);
CREATE INDEX idx_audit_trail_user ON audit_trail(user_id, created_at DESC);
CREATE INDEX idx_audit_trail_resource ON audit_trail(resource_type, resource_id, created_at DESC);

-- ============================================================================
-- 2. FUNCIÓN log_audit() — SECURITY DEFINER, usa las 3 funciones helper ya
--    existentes (current_tenant_id/current_role/current_user_id), NO
--    auth.uid(). ip_address/user_agent vienen de la capa de app (Postgres no
--    puede saberlos) — ver src/shared/lib/db/audit.ts.
-- ============================================================================
CREATE OR REPLACE FUNCTION log_audit(
  p_action text,
  p_resource_type text,
  p_resource_id text DEFAULT NULL,
  p_details jsonb DEFAULT NULL,
  p_previous_data jsonb DEFAULT NULL,
  p_ip_address text DEFAULT NULL,
  p_user_agent text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_tenant_id uuid := current_tenant_id();
  v_user_id   uuid := current_user_id();
  v_role      text := current_app_role();
  v_user_name text;
  v_audit_id  uuid;
BEGIN
  IF v_tenant_id IS NULL OR v_user_id IS NULL THEN
    RETURN NULL; -- sin contexto de sesión: no hay quién auditar (no debería
                  -- pasar en flujos ya autenticados; los callers de login/
                  -- logout/failed_login deben envolver con runWithTenant()
                  -- primero para que este contexto exista)
  END IF;

  SELECT full_name INTO v_user_name FROM profiles WHERE id = v_user_id;

  INSERT INTO audit_trail (
    tenant_id, user_id, user_role, user_name,
    action, resource_type, resource_id,
    details, previous_data, ip_address, user_agent
  ) VALUES (
    v_tenant_id, v_user_id, v_role, COALESCE(v_user_name, 'desconocido'),
    p_action, p_resource_type, p_resource_id,
    p_details, p_previous_data,
    NULLIF(p_ip_address, '')::inet, p_user_agent
  )
  RETURNING id INTO v_audit_id;

  RETURN v_audit_id;
END;
$$;

-- ============================================================================
-- 3. RLS — inmutable de verdad: sin policy de UPDATE ni DELETE, RLS
--    habilitado deniega ambas operaciones por defecto (incluso para
--    'direccion'). Eso ES la inmutabilidad exigida por NOM-024, no un
--    descuido.
-- ============================================================================
ALTER TABLE audit_trail ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "audit_trail_insert" ON audit_trail;
CREATE POLICY "audit_trail_insert" ON audit_trail
  FOR INSERT TO app_user
  WITH CHECK (tenant_id = current_tenant_id() AND user_id = current_user_id());
  -- Defensa en profundidad: aunque log_audit() es SECURITY DEFINER (bypassea
  -- RLS al insertar porque corre como dueño de la función), esta policy
  -- protege contra un INSERT directo de app_user que intente falsear
  -- tenant_id/user_id de otra sesión (029 ya le dio GRANT INSERT amplio).

DROP POLICY IF EXISTS "audit_trail_select" ON audit_trail;
CREATE POLICY "audit_trail_select" ON audit_trail
  FOR SELECT TO app_user
  USING (tenant_id = current_tenant_id() AND current_app_role() = 'direccion');
  -- Sin policy de UPDATE ni DELETE — RLS habilitado sin esas policies deniega
  -- ambas operaciones por defecto, incluso para 'direccion'. Eso ES la
  -- inmutabilidad exigida por NOM-024, no un descuido.
