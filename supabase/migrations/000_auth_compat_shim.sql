-- ============================================================================
-- MIGRACIÓN 000: Shim de compatibilidad para el esquema `auth` de Supabase
--
-- POR QUÉ EXISTE
--
-- Dos migraciones históricas asumen que corren dentro de una instancia de
-- Supabase, donde el esquema `auth` viene provisto por GoTrue:
--
--   - `002_portal_doctor.sql:145`  usa `auth.uid()` dentro de sus policies
--   - `009_invoices_cancel_fields.sql:6`  crea
--     `invoices.cancelled_by UUID REFERENCES auth.users(id)`
--
-- Sobre PostgreSQL puro ese esquema NO existe y ambas abortan con
-- `ERROR: schema "auth" does not exist`. La 017 falla después en cascada,
-- porque intenta arreglar una columna que la 009 nunca llegó a crear.
--
-- Se detectó el 2026-09-04 al validar el arranque desde cero en una base
-- desechable, preparando el despliegue del servidor local. Nunca se había
-- notado porque las migraciones siempre se aplicaron sobre Supabase.
--
-- IMPORTANTE — esto NO reintroduce Supabase Auth:
-- Esta aplicación nunca usó Supabase Auth. Autentica con JWT propio
-- (`jose` + `bcryptjs`, ver `src/shared/lib/db/auth.ts`). Las referencias de
-- arriba son deuda histórica que las propias migraciones posteriores ya
-- corrigen:
--   - la 017 reapunta `invoices.cancelled_by` a `profiles(id)`
--   - la 031 reescribe las funciones y policies de `auth.uid()` a
--     `current_user_id()`
-- Al terminar la secuencia, NADA referencia el esquema `auth`. Este shim solo
-- evita que la cadena se rompa a mitad de camino.
--
-- SEGURO EN AMBOS ENTORNOS:
-- Cada objeto se crea únicamente si falta. Sobre una instancia real de
-- Supabase esta migración no toca nada: no pisa `auth.users` ni sustituye la
-- `auth.uid()` verdadera de GoTrue, que sí devuelve el usuario autenticado.
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS auth;

-- Tabla mínima solo para satisfacer la FK de la 009. La 017 la reapunta a
-- `profiles(id)` pocas migraciones después, así que esta tabla queda vacía y
-- sin uso. No se le declara ninguna columna de más a propósito.
CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY
);

-- `auth.uid()` devuelve NULL: es EXACTAMENTE lo que ya hacía en esta app antes
-- de esta migración, porque nunca hubo una sesión de Supabase Auth que la
-- poblara. Toda policy que la compare quedaba en falso — el mismo
-- comportamiento inerte que documenta la 031. Se crea solo si no existe, para
-- no pisar la implementación real de GoTrue en un Supabase de verdad.
DO $$
BEGIN
  IF to_regprocedure('auth.uid()') IS NULL THEN
    EXECUTE $fn$
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE
      AS 'SELECT NULL::uuid'
    $fn$;
    RAISE NOTICE '[000] auth.uid() creada como stub (devuelve NULL).';
  ELSE
    RAISE NOTICE '[000] auth.uid() ya existe; no se toca.';
  END IF;
END $$;
