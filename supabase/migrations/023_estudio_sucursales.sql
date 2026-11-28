-- Migration 023: Disponibilidad de estudios por sucursal.
-- Sin filas para un estudio = disponible en TODAS las sucursales.
CREATE TABLE IF NOT EXISTS estudio_sucursales (
  estudio_id  uuid NOT NULL REFERENCES estudios(id) ON DELETE CASCADE,
  sucursal_id uuid NOT NULL REFERENCES sucursales(id) ON DELETE CASCADE,
  PRIMARY KEY (estudio_id, sucursal_id)
);
