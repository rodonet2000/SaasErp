import 'server-only'
import type { Pool, PoolClient } from 'pg'
import pool from './pool'

export interface TimbresStatus {
  asignados:    number
  disponibles:  number
  alertaUmbral: number
}

// Estado actual del paquete de timbres CFDI de un emisor fiscal. Cada RFC
// compra su propio paquete ante el PAC, por eso el control es por emisor
// (ver migración 028 — antes vivía en tenants, migración 027).
export async function getTimbresStatus(emisorFiscalId: string): Promise<TimbresStatus | null> {
  const { rows } = await pool.query<{
    timbres_asignados: number
    timbres_disponibles: number
    timbres_alerta_umbral: number
  }>(
    `SELECT timbres_asignados, timbres_disponibles, timbres_alerta_umbral
     FROM emisores_fiscales WHERE id = $1`,
    [emisorFiscalId]
  )
  const row = rows[0]
  if (!row) return null
  return {
    asignados:    row.timbres_asignados,
    disponibles:  row.timbres_disponibles,
    alertaUmbral: row.timbres_alerta_umbral,
  }
}

// Descuenta 1 timbre de forma atómica vía descontar_timbre_emisor() (migración
// 028). Se llama justo después de que Finkok confirma el timbrado exitoso —
// independiente de la transacción de guardado de la factura, para que el
// conteo refleje el consumo real ante el PAC aunque el guardado local falle
// después. Best-effort: un fallo aquí no debe tumbar la respuesta al usuario
// porque el timbre YA fue consumido en Finkok.
export async function descontarTimbre(
  emisorFiscalId: string,
  client: Pool | PoolClient = pool
): Promise<number | null> {
  try {
    const { rows } = await client.query<{ descontar_timbre_emisor: number }>(
      'SELECT descontar_timbre_emisor($1) AS descontar_timbre_emisor',
      [emisorFiscalId]
    )
    return rows[0]?.descontar_timbre_emisor ?? null
  } catch (err) {
    console.error('[timbres] error al descontar timbre para emisor', emisorFiscalId, err instanceof Error ? err.message : err)
    return null
  }
}
