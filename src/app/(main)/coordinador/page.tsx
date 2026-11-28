import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { HerramientasCoordinador } from '@/features/coordinador/components/herramientas-coordinador'

export default async function CoordinadorPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'coordinador' && session.role !== 'direccion') redirect('/dashboard')

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Herramientas Coordinador</h1>
        <p className="mt-1 text-sm text-gray-500">
          Gestión avanzada: anonimizar pacientes y unificar registros de doctores duplicados.
        </p>
      </div>
      <HerramientasCoordinador />
    </div>
  )
}
