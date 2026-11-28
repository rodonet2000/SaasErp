import { NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { r2Configured, r2Put } from '@/shared/lib/storage/r2'

const ALLOWED_ROLES = ['recepcion', 'administracion', 'direccion']

const TIPOS_ARCHIVO = [
  'pdf_reporte', 'dicom', 'imagen', 'modelo_3d', 'otro',
  'jpg', 'pdf', 'zip_romexis', 'ondemand', 'fotos',
] as const

const MAX_SIZE_BYTES = 300 * 1024 * 1024 // 300 MB

const EXTENSIONES_POR_TIPO: Record<string, string[] | null> = {
  jpg: ['jpg', 'jpeg', 'png', 'webp'],
  imagen: ['jpg', 'jpeg', 'png', 'webp'],
  fotos: ['jpg', 'jpeg', 'png', 'webp'],
  pdf: ['pdf'],
  pdf_reporte: ['pdf'],
  zip_romexis: ['zip'],
  ondemand: ['zip'],
  modelo_3d: ['zip'],
  dicom: ['dcm', 'zip'],
  otro: null, // cualquier extension
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_')
}

function extensionOf(filename: string): string {
  const idx = filename.lastIndexOf('.')
  return idx === -1 ? '' : filename.slice(idx + 1).toLowerCase()
}

// POST /api/archivos/upload — sube un archivo binario a R2 y registra el archivo
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  if (!ALLOWED_ROLES.includes(session.role)) {
    return NextResponse.json({ error: 'Sin permisos para subir archivos' }, { status: 403 })
  }

  if (!r2Configured()) {
    return NextResponse.json(
      { error: 'Almacenamiento no configurado. Configura las credenciales de R2.' },
      { status: 503 }
    )
  }

  const form = await req.formData()
  const ordenId = form.get('orden_id')
  const tipo = form.get('tipo')
  const nombreInput = form.get('nombre')
  const file = form.get('file')

  if (typeof ordenId !== 'string' || !ordenId.trim()) {
    return NextResponse.json({ error: 'orden_id es requerido' }, { status: 400 })
  }
  if (typeof tipo !== 'string' || !TIPOS_ARCHIVO.includes(tipo as (typeof TIPOS_ARCHIVO)[number])) {
    return NextResponse.json({ error: 'Tipo de archivo invalido' }, { status: 400 })
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'file es requerido' }, { status: 400 })
  }
  if (file.size === 0) {
    return NextResponse.json({ error: 'El archivo esta vacio' }, { status: 400 })
  }
  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json({ error: 'El archivo excede el limite de 300 MB' }, { status: 400 })
  }

  const extensionesPermitidas = EXTENSIONES_POR_TIPO[tipo]
  const extension = extensionOf(file.name)
  if (extensionesPermitidas && !extensionesPermitidas.includes(extension)) {
    return NextResponse.json(
      { error: `Extension .${extension || '?'} no permitida para el tipo seleccionado. Permitidas: ${extensionesPermitidas.join(', ')}` },
      { status: 400 }
    )
  }

  // Verificar que la orden pertenece al tenant
  const { rows } = await pool.query<{ id: string; tenant_id: string }>(
    'SELECT id, tenant_id FROM ordenes WHERE id = $1 AND tenant_id = $2',
    [ordenId, session.tenantId]
  )
  const orden = rows[0]
  if (!orden) return NextResponse.json({ error: 'Orden no encontrada' }, { status: 404 })

  const nombre = (typeof nombreInput === 'string' && nombreInput.trim()) || file.name
  const safeFilename = sanitizeFilename(file.name)
  const storageKey = `${orden.tenant_id}/${orden.id}/${Date.now()}-${safeFilename}`
  const mimeType = file.type || 'application/octet-stream'

  const buffer = await file.arrayBuffer()

  try {
    await r2Put(storageKey, buffer, mimeType)
  } catch (err) {
    console.error('Error subiendo archivo a R2:', err)
    return NextResponse.json({ error: 'Error al subir el archivo al almacenamiento' }, { status: 502 })
  }

  const id = crypto.randomUUID()
  const url = `/api/archivos/download/${id}`

  const { rows: archRows } = await pool.query(
    `INSERT INTO estudio_archivos
       (id, tenant_id, orden_id, tipo, nombre, url, size_kb, uploaded_by, storage_key, mime_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, tipo, nombre, url, size_kb, created_at`,
    [
      id,
      orden.tenant_id,
      orden.id,
      tipo,
      nombre.trim(),
      url,
      Math.round(file.size / 1024),
      session.userId,
      storageKey,
      mimeType,
    ]
  )

  return NextResponse.json(archRows[0])
}
