-- PRP-011 (Fase 1): Rol de aplicación sin privilegios de superusuario/bypass
-- de RLS.
--
-- IMPORTANTE — antes de aplicar esta migración contra una BD real:
--   1. Reemplazar '__REEMPLAZAR_ANTES_DE_APLICAR__' por una contraseña fuerte
--      generada aparte, y guardarla como secret (variable de entorno /
--      secret manager), NUNCA committeada en este archivo ni en el repo.
--   2. Esta migración, aplicada por sí sola, NO tiene efecto funcional
--      alguno: la app sigue conectando con el rol/usuario actual (DB_USER)
--      hasta que se haga el cutover explícito de DB_USER/DB_PASSWORD en el
--      entorno de la app. Crear este rol ahora no cambia el comportamiento
--      de producción.
--   3. El cutover real de DB_USER (env var) a `app_user` se hace en una fase
--      POSTERIOR del PRP-011, una vez que las policies de RLS (Fase 2) para
--      las 19 tablas señaladas en una auditoría de seguridad existan y estén
--      verificadas con este mismo rol. Hoy esas tablas tienen "RLS enabled,
--      0 policies" — cortar a un rol sin BYPASSRLS ANTES de que las policies
--      existan dejaría esas tablas inaccesibles para la app.
--
-- Ver también: src/shared/lib/db/pool.ts (SET LOCAL app.tenant_id/app.role
-- por transacción) y src/shared/lib/db/session-context.ts (AsyncLocalStorage
-- que propaga tenantId/role desde session.ts hacia pool.query()).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') THEN
    CREATE ROLE app_user LOGIN PASSWORD '__REEMPLAZAR_ANTES_DE_APLICAR__'
      NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO app_user;
