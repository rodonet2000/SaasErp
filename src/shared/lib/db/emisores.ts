import 'server-only'
import pool from './pool'
import { decryptSecret } from '@/features/csd-manager/csd-crypto'
import type { FinkokCredenciales } from '@/features/finkok-adapter/finkok-client'

export interface EmisorFiscal {
  id:                    string
  tenant_id:             string
  rfc:                   string
  razon_social:          string
  regimen_fiscal:        string
  codigo_postal:         string
  is_default:            boolean
  is_active:             boolean
  finkok_user:           string | null
  finkok_password_enc:   string | null
  finkok_iv:             string | null
  finkok_auth_tag:       string | null
  timbres_asignados:     number
  timbres_disponibles:   number
  timbres_alerta_umbral: number
}

export interface CSDCredentials {
  no_certificado: string
  cer_base64:     string
  encrypted_key:  string
  iv:             string
  auth_tag:       string
}

// Resuelve el emisor fiscal que debe timbrar/facturar para una sucursal dada:
// usa el emisor asignado a la sucursal, o el emisor is_default del tenant si
// la sucursal no tiene uno propio asignado (caso de todas las sucursales hoy).
export async function getEmisorForSucursal(
  tenantId: string,
  sucursalId: string
): Promise<EmisorFiscal | null> {
  const { rows } = await pool.query<EmisorFiscal>(
    `SELECT e.*
     FROM sucursales s
     JOIN emisores_fiscales e
       ON e.id = COALESCE(
            s.emisor_fiscal_id,
            (SELECT id FROM emisores_fiscales WHERE tenant_id = s.tenant_id AND is_default = true)
          )
     WHERE s.id = $1 AND s.tenant_id = $2 AND e.is_active = true`,
    [sucursalId, tenantId]
  )
  return rows[0] ?? null
}

// Resuelve el emisor a partir del RFC ya grabado en una factura existente —
// usado en cancelaciones, donde debe usarse el mismo emisor que la timbró
// originalmente, no el de la sucursal activa del usuario que cancela.
export async function getEmisorByRfc(tenantId: string, rfc: string): Promise<EmisorFiscal | null> {
  const { rows } = await pool.query<EmisorFiscal>(
    `SELECT * FROM emisores_fiscales WHERE tenant_id = $1 AND rfc = $2 LIMIT 1`,
    [tenantId, rfc]
  )
  return rows[0] ?? null
}

// Credenciales Finkok propias del emisor, descifradas — o undefined si el
// emisor no tiene cuenta propia (usa las variables de entorno globales).
export function getFinkokCredenciales(emisor: EmisorFiscal): FinkokCredenciales | undefined {
  if (!emisor.finkok_user || !emisor.finkok_password_enc || !emisor.finkok_iv || !emisor.finkok_auth_tag) {
    return undefined
  }
  return {
    user: emisor.finkok_user,
    password: decryptSecret(
      Buffer.from(emisor.finkok_password_enc, 'base64'),
      Buffer.from(emisor.finkok_iv, 'base64'),
      Buffer.from(emisor.finkok_auth_tag, 'base64'),
    ),
  }
}

export async function getCSDForEmisor(emisorFiscalId: string): Promise<CSDCredentials | null> {
  const { rows } = await pool.query<CSDCredentials>(
    `SELECT no_certificado, cer_base64, encrypted_key, iv, auth_tag
     FROM csd_credentials
     WHERE emisor_fiscal_id = $1 AND is_active = true
     LIMIT 1`,
    [emisorFiscalId]
  )
  return rows[0] ?? null
}
