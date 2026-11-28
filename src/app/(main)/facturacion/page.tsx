import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Plus, Globe } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { FacturaList } from '@/features/facturacion/components/factura-list'
import { TimbresAlert } from '@/features/facturacion/components/timbres-alert'
import { getTimbresStatus } from '@/shared/lib/db/timbres'
import { getEmisorForSucursal } from '@/shared/lib/db/emisores'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'

export default async function FacturacionPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile || (profile.role !== 'direccion' && profile.role !== 'recepcion')) {
    redirect('/dashboard')
  }

  const effectiveSucursalId = await getEffectiveSucursalId(session)
  const emisor = effectiveSucursalId
    ? await getEmisorForSucursal(profile.tenant_id, effectiveSucursalId)
    : null
  const timbres = emisor ? await getTimbresStatus(emisor.id) : null

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <TimbresAlert timbres={timbres} />
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Facturacion</h1>
          <p className="mt-1 text-sm text-gray-500">
            Facturas CFDI 4.0 emitidas
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/facturacion/global/nueva"
            className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Globe className="h-4 w-4" />
            Factura Global
          </Link>
          <Link
            href="/facturacion/nueva"
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Nueva Factura
          </Link>
        </div>
      </div>

      <FacturaList />
    </div>
  )
}
