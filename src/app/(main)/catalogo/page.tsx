import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { EstudioTable } from '@/features/catalogo/components/estudio-table'
import type { Estudio } from '@/shared/types/database'

export default async function CatalogoPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile) redirect('/login')

  const { rows: estudios } = await pool.query<Estudio>(
    'SELECT * FROM estudios WHERE tenant_id = $1 ORDER BY nombre',
    [profile.tenant_id]
  )

  const { rows: sucursales } = await pool.query<{ id: string; nombre: string }>(
    `SELECT id, nombre FROM sucursales WHERE tenant_id = $1 AND is_active = true AND tipo = 'sucursal' ORDER BY nombre`,
    [profile.tenant_id]
  )

  const { rows: disponibilidad } = await pool.query<{ estudio_id: string; sucursal_id: string }>(
    `SELECT es.estudio_id, es.sucursal_id
     FROM estudio_sucursales es
     JOIN estudios e ON e.id = es.estudio_id
     WHERE e.tenant_id = $1`,
    [profile.tenant_id]
  )

  // Solo recepción es solo lectura; dirección, asesor y administración pueden editar
  const isReadOnly = profile.role === 'recepcion'

  return (
    <div className="min-h-screen p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Catálogo de Estudios</h1>
        <p className="mt-1 text-sm text-gray-500">
          {isReadOnly
            ? 'Consulta los estudios disponibles'
            : 'Administra los estudios y sus precios'}
        </p>
      </div>

      <EstudioTable
        estudios={estudios ?? []}
        sucursales={sucursales ?? []}
        disponibilidad={disponibilidad ?? []}
        readOnly={isReadOnly}
      />
    </div>
  )
}
