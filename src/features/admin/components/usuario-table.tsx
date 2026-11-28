'use client'

import { useState, useTransition } from 'react'
import { Power, Users, Plus, Pencil } from 'lucide-react'
import { toggleUsuario } from '@/actions/admin'
import { useRouter } from 'next/navigation'
import { UsuarioForm } from './usuario-form'
import { ROLE_LABELS } from '@/shared/lib/constants'
import type { Profile, Sucursal } from '@/shared/types/database'

interface ProfileWithSucursal extends Profile {
  sucursales: { nombre: string } | null
  email: string
}

interface UsuarioTableProps {
  usuarios: ProfileWithSucursal[]
  sucursales: Sucursal[]
}

const ROLE_COLORS: Record<string, string> = {
  direccion: 'bg-purple-100 text-purple-700',
  asesor:    'bg-blue-100 text-blue-700',
  recepcion: 'bg-amber-100 text-amber-700',
}

export function UsuarioTable({ usuarios, sucursales }: UsuarioTableProps) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<ProfileWithSucursal | undefined>()
  const [isPending, startTransition] = useTransition()

  function handleAdd() { setEditing(undefined); setShowForm(true) }

  function handleEdit(u: ProfileWithSucursal) { setEditing(u); setShowForm(true) }

  function handleClose() { setShowForm(false); setEditing(undefined); router.refresh() }

  function handleToggle(id: string) {
    startTransition(async () => { await toggleUsuario(id); router.refresh() })
  }

  if (usuarios.length === 0 && !showForm) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
        <Users className="mb-4 h-12 w-12 text-gray-300" />
        <p className="mb-2 text-lg font-medium text-gray-500">Sin usuarios</p>
        <p className="mb-6 text-sm text-gray-400">Agrega usuarios para tu equipo</p>
        <button onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nuevo Usuario
        </button>
        {showForm && <UsuarioForm sucursales={sucursales} onClose={handleClose} />}
      </div>
    )
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nuevo Usuario
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {['Nombre', 'Email', 'Rol', 'Sucursal', 'Estado', 'Acciones'].map(h => (
                <th key={h} className={`px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === 'Acciones' ? 'text-right' : 'text-left'}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {usuarios.map(u => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                  {u.full_name}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {u.email || '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${ROLE_COLORS[u.role] ?? 'bg-gray-100 text-gray-700'}`}>
                    {ROLE_LABELS[u.role] ?? u.role}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {u.sucursales?.nombre ?? '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${u.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {u.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button onClick={() => handleEdit(u)}
                      className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-brand-500"
                      title="Editar">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleToggle(u.id)} disabled={isPending}
                      className={`rounded-lg p-2 hover:bg-gray-100 ${u.is_active ? 'text-gray-400 hover:text-red-500' : 'text-gray-400 hover:text-green-500'}`}
                      title={u.is_active ? 'Desactivar' : 'Activar'}>
                      <Power className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <UsuarioForm
          sucursales={sucursales}
          usuario={editing ? {
            id: editing.id,
            full_name: editing.full_name,
            email: editing.email,
            role: editing.role,
            sucursal_id: editing.sucursal_id,
          } : undefined}
          onClose={handleClose}
        />
      )}
    </>
  )
}
