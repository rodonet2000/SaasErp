-- ============================================================================
-- MIGRACIÓN 012: Actualiza CHECK constraint de profiles.role
-- Agrega coordinador y administracion a los valores permitidos.
-- ============================================================================
ALTER TABLE profiles
  DROP CONSTRAINT IF EXISTS profiles_role_check,
  ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('direccion','asesor','coordinador','recepcion','administracion','doctor'));
