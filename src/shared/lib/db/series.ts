import 'server-only'
import pool from './pool'

export interface SerieFolio {
  id: string
  tenant_id: string
  sucursal_id: string
  serie: string
  tipo: 'ticket' | 'factura'
  ultimo_folio: number
  is_default: boolean
  is_active: boolean
}

/**
 * Incrementa y retorna el siguiente folio para la serie dada.
 * Usa UPDATE...RETURNING para atomicidad (sin race conditions).
 */
export async function getNextFolio(tenantId: string, serie: string): Promise<number> {
  const { rows } = await pool.query<{ folio: number }>(
    'SELECT next_folio($1, $2) AS folio',
    [tenantId, serie]
  )
  return rows[0].folio
}

/**
 * Retorna la serie activa default para una sucursal y tipo dado.
 * Para ticket: retorna la serie con is_default=true primero; si no, la primera activa.
 */
export async function getSerieForSucursal(
  tenantId: string,
  sucursalId: string,
  tipo: 'ticket' | 'factura'
): Promise<SerieFolio | null> {
  const { rows } = await pool.query<SerieFolio>(
    `SELECT * FROM series_folios
     WHERE tenant_id   = $1
       AND sucursal_id = $2
       AND tipo        = $3
       AND is_active   = true
     ORDER BY is_default DESC, serie ASC
     LIMIT 1`,
    [tenantId, sucursalId, tipo]
  )
  return rows[0] ?? null
}

/**
 * Formatea serie + folio como string de ticket: "A-00042"
 */
export function formatFolioTicket(serie: string, folio: number): string {
  return `${serie}-${String(folio).padStart(5, '0')}`
}

export async function getSeriesByTenant(tenantId: string): Promise<SerieFolio[]> {
  const { rows } = await pool.query<SerieFolio>(
    `SELECT sf.*, s.nombre AS sucursal_nombre
     FROM series_folios sf
     JOIN sucursales s ON s.id = sf.sucursal_id
     WHERE sf.tenant_id = $1
     ORDER BY s.nombre, sf.tipo, sf.serie`,
    [tenantId]
  )
  return rows
}
