import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import { seedMenuPermisosIfEmpty, fetchMenuPermisos } from '@/actions/menu-permisos'
import { PermisosMatrix } from '@/features/admin/components/permisos-matrix'

export default async function PermisosMenuPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion' && session.role !== 'administracion') redirect('/dashboard')

  // Auto-migrar tabla y sembrar defaults en primer acceso
  await seedMenuPermisosIfEmpty(session.tenantId)

  const permisos = await fetchMenuPermisos(session.tenantId)

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-brand-50 p-2.5 mt-0.5">
          <ShieldCheck className="h-5 w-5 text-brand-500" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Permisos de Menú</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Define qué opciones del menú lateral son visibles para cada rol de usuario.
            Los cambios aplican de forma inmediata.
          </p>
        </div>
      </div>

      <PermisosMatrix initialPermisos={permisos} />
    </div>
  )
}
