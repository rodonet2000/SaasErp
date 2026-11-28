import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { r2Get } from '@/shared/lib/storage/r2'

const STAFF_ROLES = ['recepcion', 'administracion', 'direccion', 'coordinador']

// GET /api/archivos/download/[id] — descarga/streaming de un archivo (R2 o redirect a enlace externo)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { rows } = await pool.query<{
    id: string
    nombre: string
    url: string
    storage_key: string | null
    mime_type: string | null
    tenant_id: string
    doctor_id: string | null
  }>(
    `SELECT ea.id, ea.nombre, ea.url, ea.storage_key, ea.mime_type, ea.tenant_id, o.doctor_id
     FROM estudio_archivos ea
     JOIN ordenes o ON o.id = ea.orden_id
     WHERE ea.id = $1`,
    [id]
  )
  const archivo = rows[0]
  if (!archivo) return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })

  let autorizado = false
  if (STAFF_ROLES.includes(session.role)) {
    autorizado = archivo.tenant_id === session.tenantId
  } else if (session.role === 'doctor') {
    const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
      'SELECT doctor_id FROM profiles WHERE id = $1',
      [session.userId]
    )
    const doctorId = profileRows[0]?.doctor_id ?? null
    autorizado = !!doctorId && doctorId === archivo.doctor_id
  }

  if (!autorizado) {
    return NextResponse.json({ error: 'Sin permisos para acceder a este archivo' }, { status: 403 })
  }

  if (!archivo.storage_key) {
    return NextResponse.redirect(archivo.url)
  }

  const download = req.nextUrl.searchParams.get('dl') === '1'
  let r2Res: Response
  try {
    r2Res = await r2Get(archivo.storage_key)
  } catch (err) {
    console.error('Error descargando archivo de R2:', err)
    return NextResponse.json({ error: 'Error al obtener el archivo del almacenamiento' }, { status: 502 })
  }

  if (!r2Res.ok || !r2Res.body) {
    return NextResponse.json({ error: 'Archivo no disponible en el almacenamiento' }, { status: 502 })
  }

  const headers = new Headers({
    'Content-Type': archivo.mime_type || 'application/octet-stream',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${archivo.nombre.replace(/"/g, '')}"`,
    'Cache-Control': 'private, max-age=3600',
  })
  const contentLength = r2Res.headers.get('content-length')
  if (contentLength) headers.set('Content-Length', contentLength)

  return new NextResponse(r2Res.body, { headers })
}
