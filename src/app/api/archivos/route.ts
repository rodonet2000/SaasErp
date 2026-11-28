import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { r2Delete } from '@/shared/lib/storage/r2'

const ALLOWED_ROLES = ['recepcion', 'administracion', 'direccion']

const TIPOS_ARCHIVO = [
  'pdf_reporte', 'dicom', 'imagen', 'modelo_3d', 'otro',
  'url_wetransfer', 'jpg', 'pdf', 'zip_romexis', 'ondemand', 'fotos',
]

// POST /api/archivos — registrar enlace externo de descarga para una orden
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (!ALLOWED_ROLES.includes(session.role)) {
    return NextResponse.json({ error: 'Sin permisos para agregar archivos' }, { status: 403 })
  }

  const body = await req.json()
  const { orden_id, tipo, nombre, url } = body

  if (!orden_id || !nombre?.trim() || !url?.trim()) {
    return NextResponse.json({ error: 'orden_id, nombre y url son requeridos' }, { status: 400 })
  }
  if (!/^https?:\/\//i.test(url.trim())) {
    return NextResponse.json({ error: 'URL inválida: debe comenzar con http:// o https://' }, { status: 400 })
  }
  if (tipo && !TIPOS_ARCHIVO.includes(tipo)) {
    return NextResponse.json({ error: 'Tipo de archivo invalido' }, { status: 400 })
  }

  // Verificar que la orden pertenece al tenant
  const { rows } = await pool.query<{ id: string; tenant_id: string }>(
    'SELECT id, tenant_id FROM ordenes WHERE id = $1 AND tenant_id = $2',
    [orden_id, session.tenantId]
  )
  const orden = rows[0]
  if (!orden) return NextResponse.json({ error: 'Orden no encontrada' }, { status: 404 })

  const { rows: archRows } = await pool.query(
    `INSERT INTO estudio_archivos (tenant_id, orden_id, tipo, nombre, url, uploaded_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, tipo, nombre, url, size_kb, created_at`,
    [orden.tenant_id, orden_id, tipo ?? 'url_wetransfer', nombre.trim(), url.trim(), session.userId]
  )

  return NextResponse.json(archRows[0])
}

// GET /api/archivos?orden_id= — listar archivos de una orden
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json([], { status: 401 })

  const ordenId = req.nextUrl.searchParams.get('orden_id')
  if (!ordenId) return NextResponse.json([])

  const { rows } = await pool.query(
    `SELECT ea.id, ea.tipo, ea.nombre, ea.url, ea.size_kb, ea.created_at,
            p.full_name AS subido_por
     FROM estudio_archivos ea
     LEFT JOIN profiles p ON p.id = ea.uploaded_by
     WHERE ea.orden_id = $1
     ORDER BY ea.created_at DESC`,
    [ordenId]
  )
  return NextResponse.json(rows)
}

// DELETE /api/archivos?id= — eliminar enlace
export async function DELETE(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (!ALLOWED_ROLES.includes(session.role)) {
    return NextResponse.json({ error: 'Sin permisos' }, { status: 403 })
  }

  const id = req.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id requerido' }, { status: 400 })

  const { rows } = await pool.query<{ id: string; storage_key: string | null }>(
    `DELETE FROM estudio_archivos ea
     USING ordenes o
     WHERE ea.id = $1 AND ea.orden_id = o.id AND o.tenant_id = $2
     RETURNING ea.id, ea.storage_key`,
    [id, session.tenantId]
  )
  if (!rows[0]) return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })

  if (rows[0].storage_key) {
    try {
      await r2Delete(rows[0].storage_key)
    } catch (err) {
      console.error('Error eliminando archivo de R2:', err)
    }
  }

  return NextResponse.json({ success: true })
}
