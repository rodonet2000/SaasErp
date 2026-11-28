-- ============================================================================
-- MIGRACIÓN 027: Control de timbres CFDI por tenant
-- ============================================================================
-- Los timbres se compran por paquete al PAC (Finkok) y son compartidos por
-- todas las series de facturación del tenant (una sola sucripción de CSD/PAC
-- por tenant, ver LIMIT 1 en csd_credentials). Por eso el control es a nivel
-- tenant y no por serie: bloquear en 0 timbres bloquea automaticamente TODAS
-- las series (DS, factura global, autofactura, etc).
--
-- Los defaults quedan altos (999999) a propósito: este tenant ya factura en
-- producción y no debe bloquearse por una migración. Direccion debe entrar a
-- Admin > Empresa > Timbres CFDI y capturar el saldo real una sola vez para
-- que el conteo empiece a reflejar la realidad.
-- ============================================================================

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS timbres_asignados     INTEGER NOT NULL DEFAULT 999999,
  ADD COLUMN IF NOT EXISTS timbres_disponibles   INTEGER NOT NULL DEFAULT 999999,
  ADD COLUMN IF NOT EXISTS timbres_alerta_umbral INTEGER NOT NULL DEFAULT 20;

COMMENT ON COLUMN tenants.timbres_asignados     IS 'Total de timbres CFDI cargados/comprados (histórico acumulado)';
COMMENT ON COLUMN tenants.timbres_disponibles   IS 'Timbres CFDI restantes; se descuenta 1 por cada CFDI timbrado exitosamente ante el PAC';
COMMENT ON COLUMN tenants.timbres_alerta_umbral IS 'Debajo de este umbral se muestra alerta de timbres bajos (default 20)';

-- --------------------------------------------------------------------------
-- Función atómica descontar_timbre: evita condiciones de carrera entre
-- timbrados concurrentes, igual patrón que next_folio() en 003_series_folios.
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION descontar_timbre(p_tenant_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql AS $$
DECLARE
  v_restantes INTEGER;
BEGIN
  UPDATE tenants
     SET timbres_disponibles = timbres_disponibles - 1
   WHERE id = p_tenant_id
     AND timbres_disponibles > 0
  RETURNING timbres_disponibles INTO v_restantes;

  IF v_restantes IS NULL THEN
    RAISE EXCEPTION 'Sin timbres disponibles para tenant %', p_tenant_id;
  END IF;

  RETURN v_restantes;
END;
$$;
