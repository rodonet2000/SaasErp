'use server'

import { redirect } from 'next/navigation'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import type { SerieFolio } from '@/shared/lib/db/series'

async function requireDireccion() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') return { error: 'Solo Dirección puede gestionar series' }
  return session
}

export async function getSeriesAdmin() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows } = await pool.query(
    `SELECT sf.*, s.nombre AS sucursal_nombre
     FROM series_folios sf
     JOIN sucursales s ON s.id = sf.sucursal_id
     WHERE sf.tenant_id = $1
     ORDER BY s.nombre, sf.tipo, sf.serie`,
    [session.tenantId]
  )
  return rows as (SerieFolio & { sucursal_nombre: string })[]
}

export async function createSerie(formData: FormData) {
  const session = await requireDireccion()
  if ('error' in session) return session

  const sucursal_id = formData.get('sucursal_id') as string
  const serie = (formData.get('serie') as string)?.trim().toUpperCase()
  const tipo = formData.get('tipo') as 'ticket' | 'factura'
  const is_default = formData.get('is_default') === 'true'

  if (!sucursal_id || !serie || !tipo) return { error: 'Campos requeridos: sucursal, serie, tipo' }
  if (!/^[A-Z0-9]{1,10}$/.test(serie)) return { error: 'La serie debe ser alfanumérica, máx 10 caracteres' }

  // Validar sucursal del tenant
  const { rows: sr } = await pool.query(
    'SELECT id FROM sucursales WHERE id = $1 AND tenant_id = $2',
    [sucursal_id, session.tenantId]
  )
  if (!sr[0]) return { error: 'Sucursal no válida' }

  await pool.query(
    `INSERT INTO series_folios (tenant_id, sucursal_id, serie, tipo, is_default)
     VALUES ($1, $2, $3, $4, $5)`,
    [session.tenantId, sucursal_id, serie, tipo, is_default]
  )
  return { success: true }
}

export async function updateSerie(data: {
  id: string
  sucursal_id: string
  serie: string
  tipo: 'ticket' | 'factura'
  ultimo_folio: number
  is_default: boolean
  is_active: boolean
}) {
  const session = await requireDireccion()
  if ('error' in session) return session

  const serie = data.serie.trim().toUpperCase()
  if (!data.sucursal_id || !serie || !data.tipo) return { error: 'Campos requeridos' }
  if (!/^[A-Z0-9]{1,10}$/.test(serie)) return { error: 'La serie debe ser alfanumérica, máx 10 caracteres' }

  const { rows: sr } = await pool.query(
    'SELECT id FROM sucursales WHERE id = $1 AND tenant_id = $2',
    [data.sucursal_id, session.tenantId]
  )
  if (!sr[0]) return { error: 'Sucursal no válida' }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    if (data.is_default) {
      await client.query(
        `UPDATE series_folios SET is_default = false
         WHERE tenant_id = $1 AND sucursal_id = $2 AND tipo = $3 AND id != $4`,
        [session.tenantId, data.sucursal_id, data.tipo, data.id]
      )
    }

    const { rows } = await client.query(
      `UPDATE series_folios
         SET sucursal_id  = $1,
             serie        = $2,
             tipo         = $3,
             ultimo_folio = $4,
             is_default   = $5,
             is_active    = $6,
             updated_at   = NOW()
       WHERE id = $7 AND tenant_id = $8
       RETURNING id`,
      [data.sucursal_id, serie, data.tipo, data.ultimo_folio,
       data.is_default, data.is_active, data.id, session.tenantId]
    )

    await client.query('COMMIT')
    if (!rows[0]) return { error: 'Serie no encontrada' }
    return { success: true }
  } catch (err) {
    await client.query('ROLLBACK')
    const msg = err instanceof Error ? err.message : 'Error'
    if (msg.includes('unique')) return { error: `La serie "${serie}" ya existe` }
    return { error: msg }
  } finally {
    client.release()
  }
}

export async function toggleSerie(id: string, is_active: boolean) {
  const session = await requireDireccion()
  if ('error' in session) return session

  await pool.query(
    'UPDATE series_folios SET is_active = $1 WHERE id = $2 AND tenant_id = $3',
    [is_active, id, session.tenantId]
  )
  return { success: true }
}

export async function toggleDefault(id: string) {
  const session = await requireDireccion()
  if ('error' in session) return session

  // Obtener la serie para saber sucursal y tipo
  const { rows } = await pool.query(
    'SELECT sucursal_id, tipo FROM series_folios WHERE id = $1 AND tenant_id = $2',
    [id, session.tenantId]
  )
  if (!rows[0]) return { error: 'Serie no encontrada' }

  // Desactivar default en otras series del mismo sucursal+tipo
  await pool.query(
    'UPDATE series_folios SET is_default = false WHERE tenant_id = $1 AND sucursal_id = $2 AND tipo = $3',
    [session.tenantId, rows[0].sucursal_id, rows[0].tipo]
  )
  // Activar esta
  await pool.query(
    'UPDATE series_folios SET is_default = true WHERE id = $1',
    [id]
  )
  return { success: true }
}
