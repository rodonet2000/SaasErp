import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { PacientesAdmin } from '@/features/recepcion/components/pacientes-admin'

export default async function PacientesPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  // Accesible para todos los roles excepto portal
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Catálogo de Pacientes</h1>
        <p className="mt-1 text-sm text-gray-500">
          Busca y edita los datos de los pacientes registrados.
        </p>
      </div>
      <PacientesAdmin />
    </div>
  )
}
