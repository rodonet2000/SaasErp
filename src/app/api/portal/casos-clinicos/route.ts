import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'
import { TIER_PERMISSIONS } from '@/shared/types/portal.types'
import type { TierMembresia } from '@/shared/types/portal.types'

export async function GET(_request: NextRequest) {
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
  if (!TIER_PERMISSIONS[tier].biblioteca_casos) {
    return NextResponse.json({ error: 'Requiere membresía Platino' }, { status: 403 })
  }

  const doctorRes = await pool.query<{ tenant_id: string }>(
    'SELECT tenant_id FROM doctores WHERE id = $1',
    [profile.doctor_id]
  )
  const doctorData = doctorRes.rows[0] ?? null

  try {
    const casosRes = await pool.query(
      `SELECT id, titulo, descripcion, tipo_estudio, imagen_portada, tags, publicado_en
       FROM casos_clinicos
       WHERE tenant_id = $1
         AND is_published = true
       ORDER BY publicado_en DESC`,
      [doctorData?.tenant_id ?? '']
    )

    return NextResponse.json({ casos: casosRes.rows })
  } catch {
    return NextResponse.json({ error: 'Error al cargar casos' }, { status: 500 })
  }
}
