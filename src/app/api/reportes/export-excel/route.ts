import { NextRequest, NextResponse } from 'next/server'
import * as XLSX from 'xlsx'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile || profile.role === 'recepcion') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  }
  // coordinador: puede exportar pero sin permisos administrativos

  const searchParams = request.nextUrl.searchParams

  // tenant_id e is_active siempre obligatorios
  const conditions: string[] = [`tenant_id = $1`, `is_active = true`]
  const params: unknown[] = [profile.tenant_id]
  let idx = 2

  const status = searchParams.get('status')
  if (status) {
    conditions.push(`estatus = $${idx}`)
    params.push(status)
    idx++
  }

  const nivel = searchParams.get('nivel')
  if (nivel) {
    conditions.push(`nivel_fidelizacion = $${idx}`)
    params.push(nivel)
    idx++
  }

  const zona = searchParams.get('zona')
  if (zona) {
    conditions.push(`zona_id = $${idx}`)
    params.push(zona)
    idx++
  }

  const colonia = searchParams.get('colonia')
  if (colonia) {
    conditions.push(`colonia ILIKE $${idx}`)
    params.push(`%${colonia}%`)
    idx++
  }

  const especialidad = searchParams.get('especialidad')
  if (especialidad) {
    conditions.push(`especialidad_id = $${idx}`)
    params.push(especialidad)
    idx++
  }

  const asesorId = searchParams.get('asesor_id')
  if (asesorId) {
    conditions.push(`asesor_id = $${idx}`)
    params.push(asesorId)
    idx++
  }

  const tendencia = searchParams.get('tendencia')
  if (tendencia) {
    conditions.push(`tendencia = $${idx}`)
    params.push(tendencia)
    idx++
  }

  const search = searchParams.get('search')
  if (search) {
    conditions.push(`nombre ILIKE $${idx}`)
    params.push(`%${search}%`)
    idx++
  }

  const allowedSortCols = ['nombre', 'nivel_fidelizacion', 'tendencia', 'estatus', 'pacientes_mes_actual', 'ingresos_mes_actual']
  const sortBy = allowedSortCols.includes(searchParams.get('sort_by') ?? '') ? searchParams.get('sort_by') : 'nombre'
  const sortDir = searchParams.get('sort_dir') === 'desc' ? 'DESC' : 'ASC'

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  const { rows: data } = await pool.query(
    `SELECT * FROM view_doctores_metricas ${where} ORDER BY ${sortBy} ${sortDir}`,
    params
  )

  if (!data || data.length === 0) {
    return NextResponse.json({ error: 'Sin datos' }, { status: 404 })
  }

  const wsData = data.map((d) => ({
    'Nombre': d.nombre,
    'Especialidad': d.especialidad_nombre ?? '',
    'Zona': d.zona_nombre ?? '',
    'Colonia': d.colonia ?? '',
    'Nivel': d.nivel_fidelizacion,
    'Tendencia': d.tendencia,
    'Estatus': d.estatus,
    'Pacientes Mes': d.pacientes_mes_actual,
    'Promedio 3M': d.pacientes_promedio_3m,
    'Ingresos Mes': d.ingresos_mes_actual,
    'Ultima Visita': d.ultima_visita ?? 'Sin visitas',
    'Asesor': d.asesor_nombre ?? 'Sin asignar',
  }))

  const ws = XLSX.utils.json_to_sheet(wsData)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Doctores')
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })

  const today = new Date().toISOString().split('T')[0]
  return new NextResponse(buf, {
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename=reporte-doctores-${today}.xlsx`,
    },
  })
}
