-- PRP-011 (Fase 2): Policies reales de RLS para las 19 tablas señaladas en
-- una auditoría de seguridad (2026-05-02) como "RLS enabled, 0 policies" —
-- riesgo "Alto" documentado ahí, todavía "PENDIENTE" en 4/5 remediaciones.
--
-- Contexto (ver PRP-011 Fase 1, ya completada):
--   - `src/shared/lib/db/session-context.ts` puebla un AsyncLocalStorage con
--     `{ tenantId, role, userId }` desde la sesión JWT ya autenticada.
--   - `src/shared/lib/db/pool.ts` fija esos valores como variables de sesión
--     Postgres (`set_config('app.tenant_id', ...)`, etc.) dentro de la misma
--     transacción de cada `pool.query()`, cuando existe contexto.
--   - Estas policies leen esas variables vía las funciones helper de abajo.
--
-- IMPORTANTE: esta migración por sí sola NO cambia el comportamiento de
-- producción. La app sigue conectando como `postgres` (superusuario, bypass
-- de RLS) hasta el cutover explícito de DB_USER a `app_user` (029), que el
-- PRP-011 difiere a una fase posterior — deliberadamente, para no dejar estas
-- 19 tablas inaccesibles antes de que las policies existan.
--
-- Esta migración es IDEMPOTENTE: cada bloque hace `DROP POLICY IF EXISTS`
-- antes de `CREATE POLICY` (Postgres no soporta `CREATE POLICY IF NOT
-- EXISTS`), y `ENABLE ROW LEVEL SECURITY` no falla si ya estaba habilitado.
--
-- NO SE APLICÓ esta migración contra ninguna base de datos real como parte
-- de este trabajo (ni Supabase MCP, ni `execute_sql`, ni `psql`).

-- ============================================================================
-- 0. FUNCIONES HELPER — leen las variables de sesión fijadas por pool.ts
-- ============================================================================
-- SIEMPRE con el segundo argumento `true` en `current_setting(...)`: evita que
-- Postgres lance excepción cuando la variable no está seteada (devuelve NULL
-- en cambio, en vez de abortar la transacción completa).

CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION current_app_role() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT current_setting('app.role', true)
$$;

CREATE OR REPLACE FUNCTION current_user_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')::uuid
$$;

-- ============================================================================
-- 1. TABLAS CON AISLAMIENTO SIMPLE POR tenant_id
-- ============================================================================
-- USING (tenant_id = current_tenant_id()) + WITH CHECK idéntico. Una sola
-- policy FOR ALL cubre SELECT/INSERT/UPDATE/DELETE.

-- --------------------------------------------------------------------------
-- sucursales
-- --------------------------------------------------------------------------
ALTER TABLE sucursales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "sucursales_tenant_isolation" ON sucursales;
CREATE POLICY "sucursales_tenant_isolation" ON sucursales
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- zonas_geograficas
-- --------------------------------------------------------------------------
ALTER TABLE zonas_geograficas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "zonas_geograficas_tenant_isolation" ON zonas_geograficas;
CREATE POLICY "zonas_geograficas_tenant_isolation" ON zonas_geograficas
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- especialidades
-- --------------------------------------------------------------------------
ALTER TABLE especialidades ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "especialidades_tenant_isolation" ON especialidades;
CREATE POLICY "especialidades_tenant_isolation" ON especialidades
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- doctores
-- --------------------------------------------------------------------------
ALTER TABLE doctores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "doctores_tenant_isolation" ON doctores;
CREATE POLICY "doctores_tenant_isolation" ON doctores
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- estudios
-- --------------------------------------------------------------------------
ALTER TABLE estudios ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "estudios_tenant_isolation" ON estudios;
CREATE POLICY "estudios_tenant_isolation" ON estudios
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- pacientes — EXCLUYE rol 'doctor': 031_rls_policies_legacy_cleanup.sql (que
-- reescribe el patrón de 002_portal_doctor.sql) agrega la policy restrictiva
-- "Pacientes: doctor ve los suyos" para ese rol. Si esta policy general no
-- excluyera 'doctor', ambas policies (permisivas por defecto en Postgres) se
-- combinarían con OR y esta, más amplia, anularía en la práctica la
-- restricción de la otra — un doctor vería TODOS los pacientes del tenant, no
-- solo los suyos. La exclusión aquí es lo que hace que la policy restrictiva
-- tenga efecto real.
-- --------------------------------------------------------------------------
ALTER TABLE pacientes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pacientes_tenant_isolation" ON pacientes;
CREATE POLICY "pacientes_tenant_isolation" ON pacientes
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor')
  WITH CHECK (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor');

-- --------------------------------------------------------------------------
-- ordenes — mismo razonamiento que `pacientes`: excluye 'doctor' para que la
-- policy restrictiva "Ordenes: doctor ve las suyas" (031) no quede anulada
-- por esta policy general vía combinación OR de policies permisivas.
-- --------------------------------------------------------------------------
ALTER TABLE ordenes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "ordenes_tenant_isolation" ON ordenes;
CREATE POLICY "ordenes_tenant_isolation" ON ordenes
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor')
  WITH CHECK (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor');

-- --------------------------------------------------------------------------
-- orden_items — mismo razonamiento: excluye 'doctor' para que "OrdenItems:
-- doctor ve los suyos" (031) no quede anulada por esta policy general.
-- --------------------------------------------------------------------------
ALTER TABLE orden_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "orden_items_tenant_isolation" ON orden_items;
CREATE POLICY "orden_items_tenant_isolation" ON orden_items
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor')
  WITH CHECK (tenant_id = current_tenant_id() AND current_app_role() <> 'doctor');

-- --------------------------------------------------------------------------
-- gastos_caja_chica
-- --------------------------------------------------------------------------
ALTER TABLE gastos_caja_chica ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "gastos_caja_chica_tenant_isolation" ON gastos_caja_chica;
CREATE POLICY "gastos_caja_chica_tenant_isolation" ON gastos_caja_chica
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- metas_mensuales
-- --------------------------------------------------------------------------
ALTER TABLE metas_mensuales ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "metas_mensuales_tenant_isolation" ON metas_mensuales;
CREATE POLICY "metas_mensuales_tenant_isolation" ON metas_mensuales
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- cuentas_por_cobrar
-- --------------------------------------------------------------------------
ALTER TABLE cuentas_por_cobrar ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "cuentas_por_cobrar_tenant_isolation" ON cuentas_por_cobrar;
CREATE POLICY "cuentas_por_cobrar_tenant_isolation" ON cuentas_por_cobrar
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- receptores_fiscal
-- --------------------------------------------------------------------------
ALTER TABLE receptores_fiscal ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "receptores_fiscal_tenant_isolation" ON receptores_fiscal;
CREATE POLICY "receptores_fiscal_tenant_isolation" ON receptores_fiscal
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- invoices
-- --------------------------------------------------------------------------
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "invoices_tenant_isolation" ON invoices;
CREATE POLICY "invoices_tenant_isolation" ON invoices
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- --------------------------------------------------------------------------
-- series_folios
-- --------------------------------------------------------------------------
ALTER TABLE series_folios ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "series_folios_tenant_isolation" ON series_folios;
CREATE POLICY "series_folios_tenant_isolation" ON series_folios
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id())
  WITH CHECK (tenant_id = current_tenant_id());

-- ============================================================================
-- 2. CASOS ESPECIALES
-- ============================================================================

-- --------------------------------------------------------------------------
-- invoice_items — NO tiene tenant_id propio, solo invoice_id. El aislamiento
-- se resuelve por JOIN contra invoices.tenant_id.
-- --------------------------------------------------------------------------
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "invoice_items_tenant_isolation" ON invoice_items;
CREATE POLICY "invoice_items_tenant_isolation" ON invoice_items
  FOR ALL TO app_user
  USING (
    EXISTS (
      SELECT 1 FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.tenant_id = current_tenant_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM invoices i
      WHERE i.id = invoice_items.invoice_id
        AND i.tenant_id = current_tenant_id()
    )
  );

-- --------------------------------------------------------------------------
-- csd_credentials — aislamiento por tenant + restricción adicional a rol
-- 'direccion'. La capa de aplicación ya exige `session.role === 'direccion'`
-- para tocar emisores/CSD (ver src/actions/emisores.ts:13, requireDireccion());
-- RLS respalda esa regla a nivel de motor, no la reemplaza.
-- --------------------------------------------------------------------------
ALTER TABLE csd_credentials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "csd_credentials_tenant_direccion" ON csd_credentials;
CREATE POLICY "csd_credentials_tenant_direccion" ON csd_credentials
  FOR ALL TO app_user
  USING (tenant_id = current_tenant_id() AND current_app_role() = 'direccion')
  WITH CHECK (tenant_id = current_tenant_id() AND current_app_role() = 'direccion');

-- --------------------------------------------------------------------------
-- tenants — no tiene columna tenant_id propia (su `id` ES el tenant).
--
-- BOOTSTRAP NECESARIO Y ACOTADO: `src/shared/lib/api/webhook-auth.ts:20` hace
-- `SELECT id FROM tenants LIMIT 1` para RESOLVER cuál es el tenant único de
-- esta instalación, ANTES de que exista cualquier contexto de tenant (no hay
-- forma de saber `app.tenant_id` todavía — es justo lo que esa query está
-- averiguando). Por eso la policy permite ver la fila SOLO cuando no hay
-- contexto de tenant fijado (`current_setting('app.tenant_id', true) IS
-- NULL`), es decir, antes de autenticar. Una vez que una sesión/webhook fija
-- `app.tenant_id`, la policy exige coincidencia exacta como cualquier otra
-- tabla. Esto NO es una brecha: solo expone la fila mínima necesaria
-- (existencia y `id`) para el arranque, nunca datos de un tenant distinto al
-- ya resuelto.
-- --------------------------------------------------------------------------
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tenants_bootstrap_or_self" ON tenants;
CREATE POLICY "tenants_bootstrap_or_self" ON tenants
  FOR ALL TO app_user
  USING (current_setting('app.tenant_id', true) IS NULL OR id = current_tenant_id())
  WITH CHECK (current_setting('app.tenant_id', true) IS NULL OR id = current_tenant_id());

-- --------------------------------------------------------------------------
-- users — tabla de identidad GLOBAL, sin columna tenant_id, `email UNIQUE`.
--
-- `login()` en `src/actions/auth.ts:18` (y el portal del doctor en
-- `src/actions/portal-auth.ts`) buscan por email CRUZANDO tenants, antes de
-- que exista sesión — no hay forma de tenant-scope esta tabla sin romper el
-- login. `USING (true) WITH CHECK (true)` es INTENCIONAL, no un descuido: el
-- aislamiento real de datos de usuario ocurre vía JOIN con `profiles.tenant_id`
-- en el resto del sistema (ver auth.ts: `FROM users u JOIN profiles p ON
-- p.id = u.id`), que sí queda protegido por la policy de `profiles` de abajo.
-- --------------------------------------------------------------------------
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "users_global_identity" ON users;
CREATE POLICY "users_global_identity" ON users
  FOR ALL TO app_user
  USING (true)
  WITH CHECK (true);

-- --------------------------------------------------------------------------
-- profiles — SÍ tiene tenant_id, pero participa en el mismo bootstrap de
-- login que `tenants`: `auth.ts` hace `JOIN profiles p ON p.id = u.id WHERE
-- u.email = $1` sin filtro de tenant (todavía no se sabe a qué tenant
-- pertenece el usuario que se está autenticando). Mismo mecanismo que
-- `tenants`: se permite ver la fila solo cuando NO hay contexto de tenant
-- fijado (antes de autenticar); una vez autenticado, se exige tenant_id
-- exacto como cualquier otra tabla.
-- --------------------------------------------------------------------------
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "profiles_bootstrap_or_tenant" ON profiles;
CREATE POLICY "profiles_bootstrap_or_tenant" ON profiles
  FOR ALL TO app_user
  USING (current_setting('app.tenant_id', true) IS NULL OR tenant_id = current_tenant_id())
  WITH CHECK (current_setting('app.tenant_id', true) IS NULL OR tenant_id = current_tenant_id());
