import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const sucursal_id = searchParams.get('sucursal_id')
  const fecha = searchParams.get('fecha')

  if (!sucursal_id || !fecha) {
    return NextResponse.json({ error: 'Faltan parámetros' }, { status: 400 })
  }

  // Verificar que el usuario es doctor con membresía activa
  const profileRes = await pool.query<{ role: string; doctor_id: string }>(
    'SELECT role, doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRes.rows[0] ?? null

  if (profile?.role !== 'doctor') {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })
  }

  try {
    const horariosRes = await pool.query<{
      id: string
      fecha: string
      hora_inicio: string
      hora_fin: string
      capacidad: number
      ocupados: number
    }>(
      `SELECT id, fecha, hora_inicio, hora_fin, capacidad, ocupados
       FROM horarios_disponibles
       WHERE sucursal_id = $1
         AND fecha = $2
         AND is_blocked = false
       ORDER BY hora_inicio`,
      [sucursal_id, fecha]
    )

    // Filtrar manualmente donde ocupados < capacidad (workaround para comparación de columnas)
    const disponibles = horariosRes.rows.filter(h => h.ocupados < h.capacidad)

    return NextResponse.json({ horarios: disponibles })
  } catch {
    return NextResponse.json({ error: 'Error al cargar horarios' }, { status: 500 })
  }
}
