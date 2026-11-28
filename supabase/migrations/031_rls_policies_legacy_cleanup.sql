-- PRP-011 (Fase 2): Resuelve la inconsistencia entre `002_portal_doctor.sql`
-- y el mecanismo de sesión real de esta aplicación.
--
-- LA INCONSISTENCIA REAL:
-- `002_portal_doctor.sql` escribió policies de RLS (`doctor_membresias`,
-- `horarios_disponibles`, `citas`, `estudio_archivos`, `casos_clinicos`,
-- y adiciones sobre `ordenes`/`pacientes`/`orden_items`) asumiendo Supabase
-- Auth (`auth.uid()`, funciones `get_doctor_id()`/`get_doctor_tier()` con
-- `SECURITY DEFINER` que leen `auth.uid()`). esta aplicación **nunca** usó Supabase
-- Auth — usa JWT propio (`jose` + `bcryptjs`) verificado en `session.ts`
-- contra una única conexión `pg.Pool`. Fuera de un contexto de Supabase Auth,
-- `auth.uid()` es SIEMPRE NULL, así que estas policies quedaron INERTES desde
-- el momento en que se crearon en 002 (2026, antes de esta línea base): toda
-- policy que compara algo contra `auth.uid()` nunca fue verdadera, así que
-- (dependiendo del `USING`) o bloqueaba todo silenciosamente o dependía por
-- completo del bypass de RLS del rol `postgres` para funcionar en absoluto —
-- exactamente el mismo bypass que el resto de esta línea base de seguridad
-- (PRP-011) está cerrando.
--
-- Esta migración las hace FUNCIONALES por primera vez, reemplazando
-- `auth.uid()` por `current_user_id()` (creada en 030_rls_policies_core_tables.sql,
-- lee `current_setting('app.user_id', true)` — fijado por `pool.ts` desde el
-- `userId` del JWT ya verificado en `session.ts`).
--
-- Idempotente: `DROP POLICY IF EXISTS` antes de cada `CREATE POLICY`.
-- NO SE APLICÓ esta migración contra ninguna base de datos real.

-- ============================================================================
-- 1. REESCRITURA DE FUNCIONES HELPER — auth.uid() → current_user_id()
-- ============================================================================
-- Se mantienen SECURITY DEFINER y STABLE tal cual estaban: SECURITY DEFINER
-- sigue siendo necesario porque estas funciones leen `profiles`/
-- `doctor_membresias` desde dentro de una policy de OTRAS tablas (evita
-- recursión de RLS al evaluarse a sí mismas con los privilegios del rol que
-- las invoca).

CREATE OR REPLACE FUNCTION get_doctor_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT doctor_id FROM profiles
  WHERE id = current_user_id() AND role = 'doctor' AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION get_doctor_tier()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT dm.tier
  FROM doctor_membresias dm
  JOIN profiles p ON p.doctor_id = dm.doctor_id
  WHERE p.id = current_user_id()
    AND p.role = 'doctor'
    AND dm.status = 'activa'
    AND (dm.fecha_vence IS NULL OR dm.fecha_vence >= CURRENT_DATE)
  LIMIT 1;
$$;

-- ============================================================================
-- 2. POLICIES QUE USABAN auth.uid() DIRECTAMENTE (no vía get_doctor_id()/
--    get_doctor_tier(), esas ya quedan cubiertas por el punto 1 sin tocarlas)
-- ============================================================================
-- Mismo nombre y misma lógica de negocio que en 002_portal_doctor.sql —
-- único cambio: `p.id = auth.uid()` → `p.id = current_user_id()`.

-- --------------------------------------------------------------------------
-- doctor_membresias: personal de la clinica gestiona
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS "Membresias: personal de la clinica puede gestionar" ON doctor_membresias;
CREATE POLICY "Membresias: personal de la clinica puede gestionar"
  ON doctor_membresias FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = current_user_id()
        AND p.tenant_id = doctor_membresias.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

-- --------------------------------------------------------------------------
-- horarios_disponibles: personal de la clinica gestiona
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS "Horarios: personal de la clinica gestiona" ON horarios_disponibles;
CREATE POLICY "Horarios: personal de la clinica gestiona"
  ON horarios_disponibles FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = current_user_id()
        AND p.tenant_id = horarios_disponibles.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

-- --------------------------------------------------------------------------
-- citas: personal de la clinica gestiona las de su tenant
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS "Citas: personal de la clinica gestiona las de su tenant" ON citas;
CREATE POLICY "Citas: personal de la clinica gestiona las de su tenant"
  ON citas FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = current_user_id()
        AND p.tenant_id = citas.tenant_id
        AND p.role IN ('direccion', 'recepcion', 'asesor')
        AND p.is_active = true
    )
  );

-- --------------------------------------------------------------------------
-- estudio_archivos: personal de la clinica gestiona
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS "Archivos: personal de la clinica gestiona" ON estudio_archivos;
CREATE POLICY "Archivos: personal de la clinica gestiona"
  ON estudio_archivos FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = current_user_id()
        AND p.tenant_id = estudio_archivos.tenant_id
        AND p.role IN ('direccion', 'recepcion')
        AND p.is_active = true
    )
  );

-- --------------------------------------------------------------------------
-- casos_clinicos: personal de la clinica gestiona
-- --------------------------------------------------------------------------
DROP POLICY IF EXISTS "Casos: personal de la clinica gestiona" ON casos_clinicos;
CREATE POLICY "Casos: personal de la clinica gestiona"
  ON casos_clinicos FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = current_user_id()
        AND p.tenant_id = casos_clinicos.tenant_id
        AND p.role IN ('direccion')
        AND p.is_active = true
    )
  );

-- ============================================================================
-- 3. POLICIES QUE YA USABAN get_doctor_id()/get_doctor_tier() — NO requieren
--    reescritura propia: Postgres resuelve el cuerpo de una función SQL en
--    cada invocación (no lo "congela" dentro de la policy que la llama), así
--    que al reescribir las funciones en el punto 1 estas policies quedan
--    funcionales automáticamente. Se listan aquí solo para dejar constancia
--    de que fueron REVISADAS y no requieren cambio de definición:
--      - "Membresias: doctor ve la suya"              (doctor_membresias)
--      - "Horarios: doctores activos leen"             (horarios_disponibles)
--      - "Citas: doctor ve y gestiona las suyas"        (citas)
--      - "Archivos: doctor ve los de sus ordenes"       (estudio_archivos)
--      - "Casos: doctores Platino leen publicados"      (casos_clinicos)
--      - "Ordenes: doctor ve las suyas"                 (ordenes)
--      - "Pacientes: doctor ve los suyos"                (pacientes)
--      - "OrdenItems: doctor ve los suyos"               (orden_items)
--    No se emite ningún DROP/CREATE POLICY para estas ocho — recrearlas sería
--    ruido idéntico sin cambio de comportamiento.
-- ============================================================================
