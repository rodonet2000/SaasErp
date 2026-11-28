import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json(null, { status: 401 })

  const id = request.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json(null, { status: 400 })

  const { rows } = await pool.query(
    `SELECT o.*,
            COALESCE(
              json_agg(
                json_build_object(
                  'id', oi.id,
                  'cantidad', oi.cantidad,
                  'precio_unitario', oi.precio_unitario,
                  'importe', oi.importe,
                  'estudios', json_build_object(
                    'nombre', e.nombre,
                    'clave_sat', e.clave_sat,
                    'clave_unidad_sat', e.clave_unidad_sat
                  )
                )
              ) FILTER (WHERE oi.id IS NOT NULL), '[]'
            ) AS orden_items
     FROM ordenes o
     LEFT JOIN orden_items oi ON oi.orden_id = o.id
     LEFT JOIN estudios e ON e.id = oi.estudio_id
     WHERE o.id = $1 AND o.tenant_id = $2
     GROUP BY o.id`,
    [id, session.tenantId]
  )

  return NextResponse.json(rows[0] ?? null)
}
