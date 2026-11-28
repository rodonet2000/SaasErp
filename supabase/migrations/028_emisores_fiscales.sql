-- ============================================================================
-- MIGRACIÓN 028: Emisores fiscales (multi-RFC por tenant)
-- ============================================================================
-- Separa "quién soy fiscalmente" (RFC, razón social, régimen, CSD, timbres)
-- de "quién es mi negocio" (tenants). Un tenant puede tener varios emisores
-- fiscales; cada sucursal factura bajo el emisor que tenga asignado, o bajo
-- el emisor por defecto del tenant si no tiene ninguno asignado.
--
-- 100% aditiva: ninguna sucursal existente cambia de comportamiento (todas
-- quedan con emisor_fiscal_id = NULL, que resuelve al emisor is_default).
-- ============================================================================

CREATE TABLE emisores_fiscales (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id              UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  rfc                    VARCHAR(13) NOT NULL,
  razon_social           TEXT NOT NULL,
  regimen_fiscal         VARCHAR(3) NOT NULL,
  codigo_postal          VARCHAR(5) NOT NULL,
  is_default             BOOLEAN NOT NULL DEFAULT false,
  is_active              BOOLEAN NOT NULL DEFAULT true,
  -- Credenciales Finkok propias (opcionales). NULL = usa FINKOK_USER/PASSWORD
  -- globales del proceso (comportamiento actual, sin cambios).
  finkok_user            TEXT,
  finkok_password_enc    TEXT,
  finkok_iv              TEXT,
  finkok_auth_tag        TEXT,
  -- Paquete de timbres CFDI — antes vivía en tenants (migración 027), ahora
  -- es por emisor porque cada RFC compra su propio paquete ante el PAC.
  timbres_asignados      INTEGER NOT NULL DEFAULT 0,
  timbres_disponibles    INTEGER NOT NULL DEFAULT 0,
  timbres_alerta_umbral  INTEGER NOT NULL DEFAULT 20,
  created_at             TIMESTAMPTZ DEFAULT now(),
  updated_at             TIMESTAMPTZ DEFAULT now(),
  UNIQUE(tenant_id, rfc)
);

CREATE INDEX idx_emisores_fiscales_tenant ON emisores_fiscales(tenant_id);

-- Garantiza exactamente un emisor default por tenant
CREATE UNIQUE INDEX idx_emisor_default_unico
  ON emisores_fiscales(tenant_id) WHERE is_default = true;

CREATE TRIGGER set_updated_at_emisores_fiscales
  BEFORE UPDATE ON emisores_fiscales
  FOR EACH ROW EXECUTE PROCEDURE trigger_set_updated_at();

-- --------------------------------------------------------------------------
-- csd_credentials y sucursales apuntan al emisor fiscal
-- --------------------------------------------------------------------------
ALTER TABLE csd_credentials
  ADD COLUMN IF NOT EXISTS emisor_fiscal_id UUID REFERENCES emisores_fiscales(id);

ALTER TABLE sucursales
  ADD COLUMN IF NOT EXISTS emisor_fiscal_id UUID REFERENCES emisores_fiscales(id);
  -- NULL = usa el emisor is_default del tenant

-- --------------------------------------------------------------------------
-- Migración de datos: el emisor actual del tenant se vuelve el default,
-- hereda su CSD activo y su saldo de timbres actual. Cero sucursales
-- cambian de comportamiento (todas quedan NULL → default).
-- --------------------------------------------------------------------------
INSERT INTO emisores_fiscales (
  tenant_id, rfc, razon_social, regimen_fiscal, codigo_postal, is_default,
  timbres_asignados, timbres_disponibles, timbres_alerta_umbral
)
SELECT id, rfc, razon_social, regimen_fiscal, codigo_postal, true,
       timbres_asignados, timbres_disponibles, timbres_alerta_umbral
FROM tenants
WHERE rfc IS NOT NULL;

UPDATE csd_credentials c
   SET emisor_fiscal_id = e.id
  FROM emisores_fiscales e
 WHERE e.tenant_id = c.tenant_id AND e.is_default = true;

-- --------------------------------------------------------------------------
-- Función atómica descontar_timbre_emisor: mismo patrón que descontar_timbre
-- (migración 027), pero contra emisores_fiscales en vez de tenants.
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION descontar_timbre_emisor(p_emisor_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql AS $$
DECLARE
  v_restantes INTEGER;
BEGIN
  UPDATE emisores_fiscales
     SET timbres_disponibles = timbres_disponibles - 1
   WHERE id = p_emisor_id
     AND timbres_disponibles > 0
  RETURNING timbres_disponibles INTO v_restantes;

  IF v_restantes IS NULL THEN
    RAISE EXCEPTION 'Sin timbres disponibles para emisor %', p_emisor_id;
  END IF;

  RETURN v_restantes;
END;
$$;
