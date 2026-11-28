-- ============================================================
-- 014: Duración de estudios + horarios de apertura por sucursal
-- Permite que la agenda calcule hora_fin automáticamente y
-- muestre el rango horario correcto según la sucursal.
-- ============================================================

BEGIN;

-- 1. Columna de duración en estudios (en minutos, default 15)
ALTER TABLE estudios
  ADD COLUMN IF NOT EXISTS duracion_minutos INTEGER NOT NULL DEFAULT 15;

-- 2. Horario de atención por sucursal (Lunes-Viernes y Sábado)
ALTER TABLE sucursales
  ADD COLUMN IF NOT EXISTS hora_apertura      TIME NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS hora_cierre        TIME NOT NULL DEFAULT '20:00',
  ADD COLUMN IF NOT EXISTS hora_apertura_sab  TIME,          -- NULL = cerrado sábados
  ADD COLUMN IF NOT EXISTS hora_cierre_sab    TIME;

COMMIT;
