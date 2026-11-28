import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import { FidelizacionTabs } from '@/features/fidelizacion/components/fidelizacion-tabs'
import { getNivelesConfig } from '@/actions/reportes-fidelizacion'

export default async function FidelizacionPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion' && session.role !== 'asesor' && session.role !== 'coordinador') redirect('/dashboard')

  const niveles = await getNivelesConfig()

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Programa de Fidelización</h1>
        <p className="mt-1 text-sm text-gray-500">
          Reportes por nivel de ingresos y resumen comparativo mensual.
        </p>
      </div>
      <FidelizacionTabs niveles={niveles} userRole={session.role} />
    </div>
  )
}
