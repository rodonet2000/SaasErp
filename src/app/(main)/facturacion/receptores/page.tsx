import { redirect } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { ReceptoresAdmin } from '@/features/facturacion/components/receptores-admin'
import type { ReceptorFiscal } from '@/shared/types/database'

export default async function ReceptoresPage() {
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

  const { rows } = await pool.query<ReceptorFiscal>(
    `SELECT * FROM receptores_fiscal
     WHERE tenant_id = $1 AND is_active = true
     ORDER BY razon_social ASC`,
    [profile.tenant_id]
  )

  return (
    <div className="min-h-screen p-6 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div>
          <Link
            href="/facturacion"
            className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a Facturación
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Receptores Fiscales</h1>
          <p className="mt-1 text-sm text-gray-500">
            Administra los datos fiscales de tus clientes para emitir CFDI 4.0.
          </p>
        </div>

        <ReceptoresAdmin initial={rows} />
      </div>
    </div>
  )
}
