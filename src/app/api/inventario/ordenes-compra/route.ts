import { NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET() {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })
  if (!['direccion', 'administracion'].includes(session.role))
    return NextResponse.json([], { status: 403 })

  const { rows } = await pool.query(
    `SELECT oc.*, pr.nombre AS proveedor_nombre, s.nombre AS sucursal_nombre
     FROM ordenes_compra oc
     JOIN proveedores pr ON pr.id = oc.proveedor_id
     JOIN sucursales  s  ON s.id  = oc.sucursal_id
     WHERE oc.tenant_id = $1
     ORDER BY oc.created_at DESC`,
    [session.tenantId]
  )
  return NextResponse.json(rows)
}
