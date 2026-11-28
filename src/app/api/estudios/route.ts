import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const { rows } = await pool.query(
    `SELECT e.id, e.nombre, e.descripcion, e.precio, e.clave_sat, e.clave_unidad_sat,
            e.iva_tasa, e.objeto_imp, e.is_active, e.created_at, e.duracion_minutos,
            COALESCE(json_agg(es.sucursal_id) FILTER (WHERE es.sucursal_id IS NOT NULL), '[]') AS sucursal_ids
     FROM estudios e
     LEFT JOIN estudio_sucursales es ON es.estudio_id = e.id
     WHERE e.tenant_id = $1 AND e.is_active = true
     GROUP BY e.id
     ORDER BY e.nombre`,
    [session.tenantId]
  )

  return NextResponse.json(rows)
}
