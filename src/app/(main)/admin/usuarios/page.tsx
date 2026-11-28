import { redirect } from 'next/navigation'
import { getSession } from '@/shared/lib/db/session'
import pool from '@/shared/lib/db/pool'
import { UsuarioTable } from '@/features/admin/components/usuario-table'
import type { Sucursal } from '@/shared/types/database'

export default async function UsuariosPage() {
  const session = await getSession()
  if (!session) redirect('/login')

  const { rows: profileRows } = await pool.query<{ role: string; tenant_id: string }>(
    'SELECT role, tenant_id FROM profiles WHERE id = $1',
    [session.userId]
  )
  const profile = profileRows[0] ?? null

  if (!profile || profile.role !== 'direccion') {
    redirect('/dashboard')
  }

  const { rows: usuarios } = await pool.query(
    `SELECT p.*, s.nombre AS sucursal_nombre, u.email
     FROM profiles p
     LEFT JOIN sucursales s ON s.id = p.sucursal_id
     LEFT JOIN users u ON u.id = p.id
     WHERE p.tenant_id = $1
     ORDER BY p.full_name`,
    [profile.tenant_id]
  )

  const usuariosFormatted = usuarios.map((u) => ({
    ...u,
    sucursales: u.sucursal_nombre ? { nombre: u.sucursal_nombre } : null,
    email: u.email ?? '',
  }))

  const { rows: sucursales } = await pool.query<Sucursal>(
    'SELECT * FROM sucursales WHERE tenant_id = $1 ORDER BY nombre',
    [profile.tenant_id]
  )

  return (
    <div className="min-h-screen p-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Usuarios</h1>
        <p className="mt-1 text-sm text-gray-500">
          Administra los usuarios de tu equipo
        </p>
      </div>

      <UsuarioTable
        usuarios={usuariosFormatted ?? []}
        sucursales={sucursales ?? []}
      />
    </div>
  )
}
