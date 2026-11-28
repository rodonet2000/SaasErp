import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { PortalReservaView } from '@/features/portal-doctor/components/portal-reserva-view'

export default async function AgendarPage() {
  const session = await getSession()
  if (!session) redirect('/portal-login')

  const { rows: profileRows } = await pool.query<{ doctor_id: string | null }>(
    'SELECT doctor_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null
  if (!profile?.doctor_id) redirect('/portal-login')

  const { rows: doctorRows } = await pool.query<{ tenant_id: string }>(
    'SELECT tenant_id FROM doctores WHERE id = $1',
    [profile.doctor_id]
  )
  const tenantId = doctorRows[0]?.tenant_id ?? ''

  const [sucursalesR, estudiosR, citasR] = await Promise.all([
    // Sucursales clínicas (excluye almacén interno)
    pool.query<{
      id: string; nombre: string
      hora_apertura: string; hora_cierre: string
      hora_apertura_sab: string | null; hora_cierre_sab: string | null
    }>(
      `SELECT id, nombre,
              hora_apertura::text, hora_cierre::text,
              hora_apertura_sab::text, hora_cierre_sab::text
       FROM sucursales
       WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal'
       ORDER BY nombre`,
      [tenantId]
    ),
    // Catálogo de estudios con duración y sucursales donde está disponible
    pool.query<{ id: string; nombre: string; duracion_minutos: number; sucursal_ids: string[] }>(
      `SELECT e.id, e.nombre, e.duracion_minutos,
              COALESCE(json_agg(es.sucursal_id) FILTER (WHERE es.sucursal_id IS NOT NULL), '[]') AS sucursal_ids
       FROM estudios e
       LEFT JOIN estudio_sucursales es ON es.estudio_id = e.id
       WHERE e.tenant_id = $1 AND e.is_active = true
       GROUP BY e.id
       ORDER BY e.nombre`,
      [tenantId]
    ),
    // Próximas citas del doctor
    pool.query<{
      id: string; fecha: string; hora_inicio: string
      paciente_nombre: string; sucursal_nombre: string
      estudio_nombre_cat: string | null; status: string
    }>(
      `SELECT c.id,
              COALESCE(c.fecha::text, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date::text) AS fecha,
              COALESCE(c.hora_inicio::text, to_char(c.fecha_hora AT TIME ZONE 'America/Mexico_City', 'HH24:MI:SS')) AS hora_inicio,
              c.paciente_nombre,
              COALESCE(s.nombre, '') AS sucursal_nombre,
              COALESCE(c.estudio_nombre, c.tipo_estudio) AS estudio_nombre_cat,
              c.status
       FROM citas c
       LEFT JOIN sucursales s ON s.id = c.sucursal_id
       WHERE c.doctor_id = $1
         AND COALESCE(c.fecha, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date) >= CURRENT_DATE
         AND c.status != 'cancelada'
       ORDER BY COALESCE(c.fecha, (c.fecha_hora AT TIME ZONE 'America/Mexico_City')::date),
                COALESCE(c.hora_inicio::text, to_char(c.fecha_hora, 'HH24:MI:SS'))
       LIMIT 20`,
      [profile.doctor_id]
    ),
  ])

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mi Agenda</h1>
          <p className="text-gray-500 text-sm mt-1">
            Selecciona la sucursal, el estudio y la fecha para ver los horarios disponibles.
          </p>
        </div>
        <PortalReservaView
          sucursales={sucursalesR.rows}
          estudios={estudiosR.rows}
          proximasCitas={citasR.rows}
        />
      </div>
    </div>
  )
}
