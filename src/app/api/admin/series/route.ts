import { NextRequest, NextResponse } from 'next/server'
import pool, { applyTenantContext } from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

async function getProfile(session: { userId: string; tenantId: string }) {
  const { rows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  return rows[0] ?? null
}

// GET /api/admin/series — lista series del tenant con nombre de sucursal
export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getProfile(session)
  if (!profile || profile.role !== 'direccion')
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })

  const { rows } = await pool.query(
    `SELECT sf.*, s.nombre AS sucursal_nombre
     FROM series_folios sf
     JOIN sucursales s ON s.id = sf.sucursal_id
     WHERE sf.tenant_id = $1
     ORDER BY s.nombre, sf.tipo, sf.serie`,
    [profile.tenant_id]
  )
  return NextResponse.json(rows)
}

// POST /api/admin/series — crear nueva serie
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getProfile(session)
  if (!profile || profile.role !== 'direccion')
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })

  const { sucursal_id, serie, tipo, ultimo_folio, is_default, is_active } = await req.json()

  if (!sucursal_id) return NextResponse.json({ error: 'Sucursal requerida' }, { status: 400 })
  if (!serie?.trim()) return NextResponse.json({ error: 'Serie requerida' }, { status: 400 })
  if (!['ticket', 'factura'].includes(tipo)) return NextResponse.json({ error: 'Tipo inválido' }, { status: 400 })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    // Si es default, quitar default anterior del mismo tipo/sucursal
    if (is_default) {
      await client.query(
        `UPDATE series_folios SET is_default = false
         WHERE tenant_id = $1 AND sucursal_id = $2 AND tipo = $3`,
        [profile.tenant_id, sucursal_id, tipo]
      )
    }

    const { rows } = await client.query(
      `INSERT INTO series_folios (tenant_id, sucursal_id, serie, tipo, ultimo_folio, is_default, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [profile.tenant_id, sucursal_id, serie.trim().toUpperCase(), tipo,
       ultimo_folio ?? 0, is_default ?? false, is_active ?? true]
    )

    await client.query('COMMIT')
    return NextResponse.json(rows[0])
  } catch (err) {
    await client.query('ROLLBACK')
    const msg = err instanceof Error ? err.message : 'Error'
    if (msg.includes('unique')) return NextResponse.json({ error: `La serie "${serie.trim().toUpperCase()}" ya existe` }, { status: 409 })
    return NextResponse.json({ error: msg }, { status: 500 })
  } finally {
    client.release()
  }
}

// PUT /api/admin/series — actualizar serie
export async function PUT(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getProfile(session)
  if (!profile || profile.role !== 'direccion')
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })

  const { id, sucursal_id, serie, tipo, ultimo_folio, is_default, is_active } = await req.json()
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await applyTenantContext(client)

    if (is_default) {
      await client.query(
        `UPDATE series_folios SET is_default = false
         WHERE tenant_id = $1 AND sucursal_id = $2 AND tipo = $3 AND id != $4`,
        [profile.tenant_id, sucursal_id, tipo, id]
      )
    }

    const { rows } = await client.query(
      `UPDATE series_folios
       SET sucursal_id  = $1,
           serie        = $2,
           tipo         = $3,
           ultimo_folio = $4,
           is_default   = $5,
           is_active    = $6
       WHERE id = $7 AND tenant_id = $8
       RETURNING *`,
      [sucursal_id, serie.trim().toUpperCase(), tipo,
       ultimo_folio ?? 0, is_default ?? false, is_active ?? true,
       id, profile.tenant_id]
    )

    await client.query('COMMIT')
    return NextResponse.json(rows[0])
  } catch (err) {
    await client.query('ROLLBACK')
    const msg = err instanceof Error ? err.message : 'Error'
    if (msg.includes('unique')) return NextResponse.json({ error: `La serie "${serie?.trim().toUpperCase()}" ya existe` }, { status: 409 })
    return NextResponse.json({ error: msg }, { status: 500 })
  } finally {
    client.release()
  }
}

// DELETE /api/admin/series?id=
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getProfile(session)
  if (!profile || profile.role !== 'direccion')
    return NextResponse.json({ error: 'Sin permiso' }, { status: 403 })

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  await pool.query(
    'DELETE FROM series_folios WHERE id = $1 AND tenant_id = $2',
    [id, profile.tenant_id]
  )
  return NextResponse.json({ success: true })
}
