import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { FacturaForm } from '@/features/facturacion/components/factura-form'
import { TimbresAlert } from '@/features/facturacion/components/timbres-alert'
import { getTimbresStatus } from '@/shared/lib/db/timbres'
import { getEmisorForSucursal, getCSDForEmisor } from '@/shared/lib/db/emisores'
import { getEffectiveSucursalId } from '@/shared/lib/db/active-sucursal'

export default async function NuevaFacturaPage() {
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

  // El CSD/timbres a mostrar dependen del emisor de la sucursal activa —
  // mismo criterio que usa /api/cfdi/stamp por defecto (una orden vinculada
  // puede resolver otro emisor al momento de timbrar).
  const effectiveSucursalId = await getEffectiveSucursalId(session)
  const emisor = effectiveSucursalId
    ? await getEmisorForSucursal(profile.tenant_id, effectiveSucursalId)
    : null
  const csd = emisor ? await getCSDForEmisor(emisor.id) : null
  const timbres = emisor ? await getTimbresStatus(emisor.id) : null
  const sinTimbres = (timbres?.disponibles ?? 0) <= 0

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-4xl">
        {/* Header */}
        <div className="mb-8">
          <Link
            href="/facturacion"
            className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a facturas
          </Link>
          <h1 className="text-3xl font-bold text-gray-900">Nueva Factura</h1>
          <p className="mt-1 text-sm text-gray-500">
            Crear y timbrar factura CFDI 4.0
          </p>
        </div>

        <TimbresAlert timbres={csd && !sinTimbres ? timbres : null} />

        {!csd ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 text-center">
            <p className="text-amber-800">
              No hay CSD configurado. Configure sus certificados antes de
              facturar.
            </p>
            <Link
              href="/facturacion/configuracion"
              className="mt-4 inline-block rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              Ir a Configuracion
            </Link>
          </div>
        ) : sinTimbres ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center">
            <p className="text-red-800">
              Sin timbres CFDI disponibles. No se pueden generar facturas hasta recargar el paquete.
            </p>
          </div>
        ) : (
          <FacturaForm />
        )}
      </div>
    </div>
  )
}
