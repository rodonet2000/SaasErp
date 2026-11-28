import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { getEspecialidadesAdmin } from '@/actions/catalogos-crm'
import { EspecialidadTable } from '@/features/admin/components/especialidad-table'

export default async function EspecialidadesPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const especialidades = await getEspecialidadesAdmin()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Especialidades</h1>
        <p className="mt-1 text-sm text-gray-500">
          Gestiona las especialidades médicas que se asignan al perfil de cada doctor.
        </p>
      </div>
      <EspecialidadTable especialidades={especialidades} />
    </div>
  )
}
