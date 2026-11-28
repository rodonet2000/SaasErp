import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { getZonas } from '@/actions/catalogos-crm'
import { ZonaTable } from '@/features/admin/components/zona-table'

export default async function ZonasPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const zonas = await getZonas()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Zonas Geográficas</h1>
        <p className="mt-1 text-sm text-gray-500">
          Gestiona las zonas para segmentar tu cartera de doctores. Se enlazan en el perfil del doctor.
        </p>
      </div>
      <ZonaTable zonas={zonas} />
    </div>
  )
}
