import { type NextRequest, NextResponse } from 'next/server'
import pool from '@/shared/lib/db/pool'
import { getSession } from '@/shared/lib/db/session'

async function getPortalProfile(userId: string) {
  const { rows: pRows } = await pool.query<{ role: string; doctor_id: string }>(
    'SELECT role, doctor_id FROM profiles WHERE id = $1',
    [userId]
  )
  const p = pRows[0]
  if (!p || p.role !== 'doctor') return null
  return p
}

function timeToMin(t: string) {
  const [h, m] = t.substring(0, 5).split(':').map(Number)
  return h * 60 + m
}
function minToTime(m: number) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

// GET /api/portal/slots?sucursal_id=&fecha=YYYY-MM-DD&duracion=30
export async function GET(request: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })

  const profile = await getPortalProfile(session.userId)
  if (!profile) return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 })

  const { searchParams } = new URL(request.url)
  const sucursalId = searchParams.get('sucursal_id')
  const fecha      = searchParams.get('fecha')
  const duracion   = Math.max(5, parseInt(searchParams.get('duracion') ?? '15'))

  if (!sucursalId || !fecha) return NextResponse.json({ slots: [] })

  // Día de la semana (0=dom, 6=sáb)
  const date = new Date(`${fecha}T12:00:00`)
  const dow  = date.getDay()
  if (dow === 0) return NextResponse.json({ slots: [] }) // Domingo cerrado

  const { rows: sucRows } = await pool.query<{
    hora_apertura: string
    hora_cierre: string
    hora_apertura_sab: string | null
    hora_cierre_sab: string | null
  }>(
    `SELECT hora_apertura::text, hora_cierre::text,
            hora_apertura_sab::text, hora_cierre_sab::text
     FROM sucursales WHERE id = $1`,
    [sucursalId]
  )
  const suc = sucRows[0]
  if (!suc) return NextResponse.json({ slots: [] })

  const esSab = dow === 6
  if (esSab && !suc.hora_apertura_sab) return NextResponse.json({ slots: [] })

  const apertura = esSab ? suc.hora_apertura_sab! : suc.hora_apertura
  const cierre   = esSab ? suc.hora_cierre_sab!   : suc.hora_cierre

  // Citas ya ocupadas en esa sucursal y fecha
  const { rows: citas } = await pool.query<{ hora_inicio: string; hora_fin: string }>(
    `SELECT
       COALESCE(c.hora_inicio::text, to_char(c.fecha_hora AT TIME ZONE 'America/Mexico_City', 'HH24:MI:SS')) AS hora_inicio,
       COALESCE(c.hora_fin::text,    to_char((c.fecha_hora AT TIME ZONE 'America/Mexico_City') + interval '${duracion} min', 'HH24:MI:SS')) AS hora_fin
     FROM citas c
     WHERE c.sucursal_id = $1
       AND COALESCE(c.fecha, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date) = $2::date
       AND c.status != 'cancelada'`,
    [sucursalId, fecha]
  )

  const occupied = citas.map(c => ({
    inicio: timeToMin(c.hora_inicio),
    fin:    timeToMin(c.hora_fin),
  }))

  const start = timeToMin(apertura)
  const end   = timeToMin(cierre)

  // Hora actual en México (zona horaria del negocio, no del servidor VPS)
  const nowUtc = new Date()
  const mxParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(nowUtc)
  const get = (t: string) => mxParts.find(p => p.type === t)?.value ?? '0'
  const todayMX = `${get('year')}-${get('month')}-${get('day')}`
  const isToday = fecha === todayMX
  const nowMin  = parseInt(get('hour')) * 60 + parseInt(get('minute')) + 10 // +10 min buffer

  const slots: string[] = []
  for (let t = start; t + duracion <= end; t += 15) {
    if (isToday && t < nowMin) continue
    const fin = t + duracion
    const blocked = occupied.some(o => t < o.fin && fin > o.inicio)
    if (!blocked) slots.push(minToTime(t))
  }

  return NextResponse.json({ slots })
}
