import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Building2 } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { getEmisor } from '@/actions/emisores'
import { getTimbresStatus } from '@/shared/lib/db/timbres'
import { EmisorForm } from '@/features/admin/components/emisor-form'
import { CSDUpload } from '@/features/facturacion/components/csd-upload'
import { TimbresConfig } from '@/features/admin/components/timbres-config'
import { FinkokCredencialesForm } from '@/features/admin/components/finkok-credenciales-form'

interface PageProps {
  params: Promise<{ id: string }>
}

export default async function EmisorDetallePage({ params }: PageProps) {
  const { id } = await params
  const session = await getSession()
  if (!session) redirect('/login')
  if (session.role !== 'direccion') redirect('/dashboard')

  const [emisor, timbres, sucursalesRes] = await Promise.all([
    getEmisor(id),
    getTimbresStatus(id),
    pool.query<{ nombre: string }>(
      'SELECT nombre FROM sucursales WHERE emisor_fiscal_id = $1 ORDER BY nombre',
      [id]
    ),
  ])

  if (!emisor) notFound()

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/emisores" className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700">
          <ArrowLeft className="h-4 w-4" /> Volver a emisores
        </Link>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-gray-900">{emisor.razon_social}</h1>
          {emisor.is_default && (
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700">Default</span>
          )}
        </div>
        <p className="mt-1 font-mono text-sm text-gray-500">{emisor.rfc}</p>
      </div>

      {/* Sucursales que facturan con este emisor */}
      <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <Building2 className="mt-0.5 h-5 w-5 shrink-0 text-gray-400" />
        <div className="text-sm text-gray-600">
          {emisor.is_default ? (
            <p>Emisor por defecto — lo usa cualquier sucursal sin emisor propio asignado{sucursalesRes.rows.length > 0 ? ', además de:' : '.'}</p>
          ) : (
            <p>Sucursales asignadas a este emisor:</p>
          )}
          {sucursalesRes.rows.length > 0 && (
            <p className="mt-1 font-medium text-gray-800">
              {sucursalesRes.rows.map(r => r.nombre).join(', ')}
            </p>
          )}
          {!emisor.is_default && sucursalesRes.rows.length === 0 && (
            <p className="mt-1 text-amber-600">Ninguna sucursal asignada todavía. Asígnalo desde Admin → Sucursales.</p>
          )}
        </div>
      </div>

      <EmisorForm emisor={emisor} />

      <CSDUpload emisorId={emisor.id} />

      <FinkokCredencialesForm emisorId={emisor.id} tieneCredencialesPropias={Boolean(emisor.finkok_user)} />

      {timbres && <TimbresConfig emisorId={emisor.id} timbres={timbres} />}
    </div>
  )
}
