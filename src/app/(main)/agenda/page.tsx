import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'
import { AgendaView } from '@/features/agenda/components/agenda-view'

export default async function AgendaPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null
  if (!profile) redirect('/login')

  const { rows: sucursales } = await pool.query<{
    id: string; nombre: string;
    hora_apertura: string; hora_cierre: string;
    hora_apertura_sab: string | null; hora_cierre_sab: string | null;
  }>(
    `SELECT id, nombre,
            hora_apertura::text, hora_cierre::text,
            hora_apertura_sab::text, hora_cierre_sab::text
     FROM sucursales WHERE tenant_id = $1 AND is_active = true ORDER BY nombre`,
    [profile.tenant_id]
  )

  // Asesor y Coordinador ven todas las sucursales (sin filtro por defecto)
  const sucursalDefault = (session.role === 'asesor' || session.role === 'coordinador')
    ? null
    : await getEffectiveSucursalId(session)

  return (
    <div className="min-h-screen p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Agenda de Citas</h1>
          <p className="mt-1 text-sm text-gray-500">
            Gestiona las citas por día o semana. Haz clic en un horario para agendar.
          </p>
        </div>
        <AgendaView sucursales={sucursales} sucursalDefault={sucursalDefault} />
      </div>
    </div>
  )
}
