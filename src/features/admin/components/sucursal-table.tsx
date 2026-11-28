'use client'

import { useState, useTransition } from 'react'
import { Pencil, Power, Building2, Plus } from 'lucide-react'
import { toggleSucursal } from '@/actions/admin'
import { useRouter } from 'next/navigation'
import { SucursalForm } from './sucursal-form'
import type { Sucursal } from '@/shared/types/database'
import type { EmisorListItem } from '@/actions/emisores'

interface SucursalTableProps {
  sucursales: Sucursal[]
  emisores: EmisorListItem[]
}

export function SucursalTable({ sucursales, emisores }: SucursalTableProps) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [editingSucursal, setEditingSucursal] = useState<Sucursal | undefined>()
  const [isPending, startTransition] = useTransition()

  function handleEdit(sucursal: Sucursal) {
    setEditingSucursal(sucursal)
    setShowForm(true)
  }

  function handleAdd() {
    setEditingSucursal(undefined)
    setShowForm(true)
  }

  function handleClose() {
    setShowForm(false)
    setEditingSucursal(undefined)
    router.refresh()
  }

  function handleToggle(id: string) {
    startTransition(async () => {
      await toggleSucursal(id)
      router.refresh()
    })
  }

  if (sucursales.length === 0 && !showForm) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
        <Building2 className="mb-4 h-12 w-12 text-gray-300" />
        <p className="mb-2 text-lg font-medium text-gray-500">Sin sucursales</p>
        <p className="mb-6 text-sm text-gray-400">
          Agrega tu primera sucursal para comenzar
        </p>
        <button
          onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" />
          Nueva Sucursal
        </button>
        {showForm && <SucursalForm sucursal={editingSucursal} emisores={emisores} onClose={handleClose} />}
      </div>
    )
  }

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button
          onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
        >
          <Plus className="h-4 w-4" />
          Nueva Sucursal
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Nombre
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Dirección
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Teléfono
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Tipo
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Estado
              </th>
              <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {sucursales.map((sucursal) => (
              <tr key={sucursal.id} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                  {sucursal.nombre}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500">
                  {sucursal.direccion ?? '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {sucursal.telefono ?? '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      sucursal.tipo === 'almacen_interno'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {sucursal.tipo === 'almacen_interno' ? 'Almacén' : 'Sucursal'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      sucursal.is_active
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {sucursal.is_active ? 'Activa' : 'Inactiva'}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-right">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      onClick={() => handleEdit(sucursal)}
                      className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-brand-500"
                      title="Editar"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleToggle(sucursal.id)}
                      disabled={isPending}
                      className={`rounded-lg p-2 hover:bg-gray-100 ${
                        sucursal.is_active
                          ? 'text-gray-400 hover:text-red-500'
                          : 'text-gray-400 hover:text-green-500'
                      }`}
                      title={sucursal.is_active ? 'Desactivar' : 'Activar'}
                    >
                      <Power className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && <SucursalForm sucursal={editingSucursal} emisores={emisores} onClose={handleClose} />}
    </>
  )
}
