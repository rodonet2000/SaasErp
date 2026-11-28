-- ============================================================================
-- PRP-011 (Fase 2b): Cierre de la brecha de policies detectada al simular el
-- cutover de DB_USER a `app_user`.
--
-- CONTEXTO — por qué existe esta migración:
-- La 030 y la 031 escribieron policies para las tablas del núcleo y del portal
-- de doctores, pero la base tiene RLS habilitado en 51 tablas. Al conectar como
-- `app_user` (sin BYPASSRLS) con el contexto real de sesión, 15 tablas CON
-- DATOS devolvían **cero filas en silencio**: no lanzaban error, simplemente
-- mentían. Ese es el peor modo de falla posible — la app "funciona" mostrando
-- inventario vacío, sin emisores fiscales y sin permisos de menú.
--
-- Medición previa (2026-09-04, contra la base real, sin modificarla):
--   bitacora_acciones 1776 · inventario_movimientos 545 · inventario_existencias 214
--   insumos 92 · menu_permisos 73 · estudio_sucursales 59 · sesiones_caja 19
--   proveedores 7 · ordenes_compra 6 · ordenes_compra_items 6
--   nivel_fidelizacion_config 5 · doctor_info_comercial 3 · emisores_fiscales 2
--   tenant_email_config 1 · user_profiles 2
--
-- Se agrega además `convenios`: hoy está vacía, pero el módulo de cobranza
-- (PRP-012) escribe ahí y el INSERT fallaba con
-- "new row violates row-level security policy for table convenios".
--
-- Idempotente: `DROP POLICY IF EXISTS` antes de cada `CREATE POLICY`.
-- Depende de: 029 (rol app_user) y 030 (funciones helper). Si falta alguna,
-- no hace nada y lo reporta por NOTICE.
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    RAISE NOTICE '[PRP-011 2b] Falta el rol app_user (ver 029). No se aplica nada.';
    RETURN;
  END IF;
  IF to_regprocedure('public.current_tenant_id()') IS NULL THEN
    RAISE NOTICE '[PRP-011 2b] Falta current_tenant_id() (ver 030). No se aplica nada.';
    RETURN;
  END IF;

  -- ==========================================================================
  -- 1. AISLAMIENTO SIMPLE POR tenant_id
  -- ==========================================================================
  -- Mismo patrón que 030: una policy FOR ALL cubre SELECT/INSERT/UPDATE/DELETE.
  -- Se recorre una lista para no repetir 13 bloques idénticos.
  DECLARE
    t text;
    tablas text[] := ARRAY[
      'convenios',                  -- requerida por el módulo de cobranza (PRP-012)
      'doctor_info_comercial',
      'emisores_fiscales',
      'insumos',
      'inventario_existencias',
      'inventario_movimientos',
      'menu_permisos',
      'nivel_fidelizacion_config',
      'ordenes_compra',
      'ordenes_compra_items',
      'proveedores',
      'sesiones_caja',
      'tenant_email_config'
    ];
  BEGIN
    FOREACH t IN ARRAY tablas LOOP
      IF to_regclass('public.' || t) IS NULL THEN
        RAISE NOTICE '[PRP-011 2b] Tabla % no existe; se omite.', t;
        CONTINUE;
      END IF;

      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_tenant_isolation', t);
      EXECUTE format(
        'CREATE POLICY %I ON %I FOR ALL TO app_user
           USING (tenant_id = current_tenant_id())
           WITH CHECK (tenant_id = current_tenant_id())',
        t || '_tenant_isolation', t
      );
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO app_user', t);
    END LOOP;
  END;

  -- ==========================================================================
  -- 2. bitacora_acciones — APPEND-ONLY
  -- ==========================================================================
  -- La app solo hace INSERT (coordinador.ts:75,157,269) y SELECT (:301).
  -- Nunca UPDATE ni DELETE. Una bitácora que se puede editar o borrar no es una
  -- bitácora: es una sugerencia. Al no declarar policy para UPDATE/DELETE,
  -- ninguna regla permisiva los habilita y Postgres los rechaza.
  ALTER TABLE bitacora_acciones ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "bitacora_acciones_tenant_isolation" ON bitacora_acciones;
  DROP POLICY IF EXISTS "bitacora_acciones_select" ON bitacora_acciones;
  DROP POLICY IF EXISTS "bitacora_acciones_insert" ON bitacora_acciones;

  CREATE POLICY "bitacora_acciones_select" ON bitacora_acciones
    FOR SELECT TO app_user
    USING (tenant_id = current_tenant_id());

  CREATE POLICY "bitacora_acciones_insert" ON bitacora_acciones
    FOR INSERT TO app_user
    WITH CHECK (tenant_id = current_tenant_id());

  GRANT SELECT, INSERT ON bitacora_acciones TO app_user;
  REVOKE UPDATE, DELETE ON bitacora_acciones FROM app_user;

  -- ==========================================================================
  -- 3. estudio_sucursales — sin tenant_id propio
  -- ==========================================================================
  -- Es una tabla puente (estudio_id, sucursal_id) sin columna de tenant. Se
  -- delimita a través del estudio padre. La subconsulta sobre `estudios` se
  -- evalúa bajo la policy de `estudios` (aislamiento por tenant, creada en
  -- 030), que no referencia esta tabla: no hay recursión.
  --
  -- Usada en 6 lugares del código (catalogo.ts, /api/estudios,
  -- /api/webhooks/agenda/estudios, /api/webhooks/agenda/citas, portal/agendar,
  -- catalogo/page.tsx), así que dejarla bloqueada rompería el catálogo y la
  -- disponibilidad por sucursal.
  ALTER TABLE estudio_sucursales ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS "estudio_sucursales_tenant_isolation" ON estudio_sucursales;

  CREATE POLICY "estudio_sucursales_tenant_isolation" ON estudio_sucursales
    FOR ALL TO app_user
    USING (EXISTS (
      SELECT 1 FROM estudios e
       WHERE e.id = estudio_sucursales.estudio_id
         AND e.tenant_id = current_tenant_id()
    ))
    WITH CHECK (EXISTS (
      SELECT 1 FROM estudios e
       WHERE e.id = estudio_sucursales.estudio_id
         AND e.tenant_id = current_tenant_id()
    ));

  GRANT SELECT, INSERT, UPDATE, DELETE ON estudio_sucursales TO app_user;

  RAISE NOTICE '[PRP-011 2b] Policies aplicadas: 13 de aislamiento simple + bitacora append-only + estudio_sucursales.';
END $$;


-- ============================================================================
-- 4. TABLAS MUERTAS — deliberadamente SIN policy
-- ============================================================================
-- Estas 5 tablas tienen RLS habilitado y CERO referencias en `src/`. Son restos
-- de un scaffold multi-cuenta que nunca se usó (`accounts` / `account_members` /
-- `contribuyentes` / `timbre_transactions`) y de Supabase Auth (`user_profiles`,
-- cuyas policies siguen comparando contra `auth.uid()`, que en esta app es
-- siempre NULL porque usa JWT propio).
--
--   accounts             0 filas   0 referencias en código
--   account_members      0 filas   0 referencias
--   contribuyentes       0 filas   0 referencias
--   timbre_transactions  0 filas   0 referencias  (el control de timbres real
--                                                  vive en emisores_fiscales,
--                                                  ver src/shared/lib/db/timbres.ts:21)
--   user_profiles        2 filas   0 referencias
--
-- NO se les escribe policy A PROPÓSITO: sin policy y sin BYPASSRLS quedan
-- inaccesibles para la app, que es el comportamiento correcto para una tabla
-- muerta. Escribirles una policy sería legitimar deuda.
--
-- ACCIÓN PENDIENTE (fuera del alcance de esta migración, requiere decisión
-- humana): confirmar que no las usa ningún proceso externo — reportes, ETL,
-- integraciones — y darlas de baja con un DROP en una migración posterior.
