import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { getAsesoresAdmin } from '@/actions/catalogos-crm'
import { AsesorTable } from '@/features/admin/components/asesor-table'

export default async function AsesoresPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const asesores = await getAsesoresAdmin()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Asesores</h1>
        <p className="mt-1 text-sm text-gray-500">
          Vista de los usuarios con rol <strong>Asesor</strong>. Cada asesor puede tener doctores asignados en su cartera. Para crear nuevos asesores, usa el módulo de Usuarios.
        </p>
      </div>
      <AsesorTable asesores={asesores} />
    </div>
  )
}
