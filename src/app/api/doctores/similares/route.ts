import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const q = request.nextUrl.searchParams.get('q') ?? ''
  const excluirId = request.nextUrl.searchParams.get('excluir_id')

  const palabras = q
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .filter((palabra) => palabra.length >= 3)

  if (palabras.length < 2) {
    return NextResponse.json([])
  }

  const params: unknown[] = [session.tenantId]
  const condiciones = palabras.map((palabra) => {
    params.push(`%${palabra}%`)
    return `d.nombre ILIKE $${params.length}`
  })

  let excluirClause = ''
  if (excluirId) {
    params.push(excluirId)
    excluirClause = `AND d.id != $${params.length}`
  }

  const { rows } = await pool.query(
    `SELECT d.id, d.nombre, d.telefono, d.is_active
     FROM doctores d
     WHERE d.tenant_id = $1
       AND ${condiciones.join(' AND ')}
       ${excluirClause}
     ORDER BY d.is_active DESC, d.nombre
     LIMIT 10`,
    params
  )

  return NextResponse.json(rows)
}
