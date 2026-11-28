import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { TIER_PERMISSIONS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'
import { subDays } from 'date-fns'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profileRes = await pool.query<{ role: string; doctor_id: string }>(
    'SELECT role, doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRes.rows[0] ?? null

  if (profile?.role !== 'doctor') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  const membresiaRes = await pool.query<{ tier: string }>(
    'SELECT tier FROM doctor_membresias WHERE doctor_id = $1',
    [profile.doctor_id]
  )
  const membresia = membresiaRes.rows[0] ?? null

  const tier = (membresia?.tier ?? 'esencial') as TierMembresia
  const permissions = TIER_PERMISSIONS[tier]

  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q') ?? ''
  const page = parseInt(searchParams.get('page') ?? '1')
  const limit = 20
  const offset = (page - 1) * limit

  const params: unknown[] = [profile.doctor_id]
  const conditions: string[] = ['o.doctor_id = $1']

  if (!permissions.historial_ilimitado) {
    params.push(subDays(new Date(), 90).toISOString())
    conditions.push(`o.fecha >= $${params.length}`)
  }

  if (q && permissions.busqueda_avanzada) {
    params.push(`%${q}%`)
    conditions.push(`p.nombre ILIKE $${params.length}`)
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  // Count query
  const countRes = await pool.query<{ count: string }>(
    `SELECT COUNT(*) AS count
     FROM ordenes o
     LEFT JOIN pacientes p ON p.id = o.paciente_id
     ${whereClause}`,
    params
  )
  const total = parseInt(countRes.rows[0]?.count ?? '0')

  params.push(limit, offset)
  const ordenesRes = await pool.query(
    `SELECT
       o.id,
       o.fecha,
       o.estado,
       p.nombre AS paciente_nombre,
       s.nombre AS sucursal_nombre,
       COALESCE(
         json_agg(
           json_build_object('nombre', e.nombre)
         ) FILTER (WHERE e.nombre IS NOT NULL),
         '[]'
       ) AS estudios
     FROM ordenes o
     LEFT JOIN pacientes p ON p.id = o.paciente_id
     LEFT JOIN sucursales s ON s.id = o.sucursal_id
     LEFT JOIN orden_items oi ON oi.orden_id = o.id
     LEFT JOIN estudios e ON e.id = oi.estudio_id
     ${whereClause}
     GROUP BY o.id, o.fecha, o.estado, p.nombre, s.nombre
     ORDER BY o.fecha DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  )

  if (!ordenesRes) {
    return NextResponse.json({ error: 'Error al cargar estudios' }, { status: 500 })
  }

  return NextResponse.json({ ordenes: ordenesRes.rows, total, page, limit })
}
