import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Plus, Stamp, ShieldCheck, ShieldAlert } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import { listEmisores } from '@/actions/emisores'
import { EmisorToggleButton } from '@/features/admin/components/emisor-toggle-button'

export default async function EmisoresPage() {
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const emisores = await listEmisores()

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Emisores Fiscales</h1>
          <p className="mt-1 text-sm text-gray-500">
            Razones sociales que pueden facturar CFDI. Cada sucursal usa el emisor que tenga
            asignado, o el emisor por defecto si no tiene uno propio.
          </p>
        </div>
        <Link
          href="/admin/emisores/nuevo"
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" /> Nuevo Emisor
        </Link>
      </div>

      <div className="space-y-3">
        {emisores.map(e => (
          <div key={e.id} className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link href={`/admin/emisores/${e.id}`} className="truncate text-base font-semibold text-gray-900 hover:text-brand-600">
                    {e.razon_social}
                  </Link>
                  {e.is_default && (
                    <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">Default</span>
                  )}
                  {!e.is_active && (
                    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">Inactivo</span>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-sm text-gray-500">{e.rfc}</p>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-1.5 text-sm">
                  {e.tiene_csd
                    ? <ShieldCheck className="h-4 w-4 text-green-600" />
                    : <ShieldAlert className="h-4 w-4 text-amber-500" />}
                  <span className={e.tiene_csd ? 'text-green-700' : 'text-amber-600'}>
                    {e.tiene_csd ? 'CSD configurado' : 'Sin CSD'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-sm">
                  <Stamp className={`h-4 w-4 ${e.timbres_disponibles <= e.timbres_alerta_umbral ? 'text-amber-500' : 'text-gray-400'}`} />
                  <span className={e.timbres_disponibles <= 0 ? 'font-semibold text-red-600' : e.timbres_disponibles <= e.timbres_alerta_umbral ? 'font-semibold text-amber-600' : 'text-gray-600'}>
                    {e.timbres_disponibles.toLocaleString('es-MX')} timbres
                  </span>
                </div>
                <Link
                  href={`/admin/emisores/${e.id}`}
                  className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  Configurar
                </Link>
                <EmisorToggleButton emisorId={e.id} isActive={e.is_active} isDefault={e.is_default} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
