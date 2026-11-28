import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json(null, { status: 401 })

  const rfc = request.nextUrl.searchParams.get('rfc')
  const id  = request.nextUrl.searchParams.get('id')

  try {
    // Por ID (para retry de factura con error)
    if (id) {
      const { rows } = await pool.query(
        `SELECT * FROM receptores_fiscal WHERE id = $1 AND tenant_id = $2 LIMIT 1`,
        [id, session.tenantId]
      )
      return NextResponse.json(rows[0] ?? null)
    }

    // Sin RFC → devuelve todos los activos (para el selector y admin)
    if (!rfc) {
      const { rows } = await pool.query(
        `SELECT * FROM receptores_fiscal
         WHERE tenant_id = $1 AND is_active = true
         ORDER BY razon_social ASC`,
        [session.tenantId]
      )
      return NextResponse.json(rows)
    }

    // Con RFC → búsqueda exacta (activo o inactivo, para pre-llenar factura)
    const { rows } = await pool.query(
      `SELECT * FROM receptores_fiscal
       WHERE tenant_id = $1 AND LOWER(rfc) = LOWER($2)
       ORDER BY is_active DESC
       LIMIT 1`,
      [session.tenantId, rfc]
    )
    return NextResponse.json(rows[0] ?? null)
  } catch (err) {
    console.error('[GET /api/receptores]', err)
    return NextResponse.json(null, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  try {
    const body = await request.json()
    const { id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email } = body

    if (!razon_social || !regimen_fiscal || !codigo_postal) {
      return NextResponse.json({ error: 'Faltan campos requeridos' }, { status: 400 })
    }

    if (id) {
      // Edición de receptor existente (no cambia el RFC)
      const { rows } = await pool.query(
        `UPDATE receptores_fiscal
         SET razon_social=$1, regimen_fiscal=$2, codigo_postal=$3, uso_cfdi=$4, email=$5
         WHERE id=$6 AND tenant_id=$7
         RETURNING *`,
        [razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email || null, id, session.tenantId]
      )
      if (!rows[0]) return NextResponse.json({ error: 'Receptor no encontrado' }, { status: 404 })
      return NextResponse.json(rows[0])
    }

    if (!rfc) return NextResponse.json({ error: 'RFC requerido' }, { status: 400 })

    // Upsert: crea nuevo O reactiva uno borrado (soft-delete) con el mismo RFC
    const { rows } = await pool.query(
      `INSERT INTO receptores_fiscal
         (tenant_id, rfc, razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true)
       ON CONFLICT (tenant_id, rfc) DO UPDATE
         SET razon_social  = EXCLUDED.razon_social,
             regimen_fiscal = EXCLUDED.regimen_fiscal,
             codigo_postal  = EXCLUDED.codigo_postal,
             uso_cfdi       = EXCLUDED.uso_cfdi,
             email          = EXCLUDED.email,
             is_active      = true
       RETURNING *`,
      [session.tenantId, rfc.toUpperCase(), razon_social, regimen_fiscal, codigo_postal, uso_cfdi, email || null]
    )
    return NextResponse.json(rows[0])
  } catch (err) {
    console.error('[POST /api/receptores]', err)
    return NextResponse.json({ error: 'Error al guardar el receptor' }, { status: 500 })
  }
}

// Desactiva un receptor (soft-delete)
export async function DELETE(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const id = request.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  try {
    await pool.query(
      'UPDATE receptores_fiscal SET is_active = false WHERE id = $1 AND tenant_id = $2',
      [id, session.tenantId]
    )
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error('[DELETE /api/receptores]', err)
    return NextResponse.json({ error: 'Error al desactivar receptor' }, { status: 500 })
  }
}
