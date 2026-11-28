'use client'

import { useState, useTransition, useMemo } from 'react'
import { Pencil, Power, BookOpen, Plus, ArrowUpDown } from 'lucide-react'
import { toggleEstudio } from '@/actions/catalogo'
import { useRouter } from 'next/navigation'
import { EstudioForm } from './estudio-form'
import { formatCurrency } from '@/shared/lib/utils'
import type { Estudio } from '@/shared/types/database'
import { ESTUDIO_CATEGORIA_LABELS } from '@/shared/types/database'

interface Sucursal {
  id: string
  nombre: string
}

interface EstudioTableProps {
  estudios: Estudio[]
  sucursales?: Sucursal[]
  disponibilidad?: { estudio_id: string; sucursal_id: string }[]
  readOnly?: boolean
}

type SortField = 'nombre' | 'precio'
type SortDir = 'asc' | 'desc'

export function EstudioTable({ estudios, sucursales = [], disponibilidad = [], readOnly = false }: EstudioTableProps) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [editingEstudio, setEditingEstudio] = useState<Estudio | undefined>()
  const [isPending, startTransition] = useTransition()
  const [sortField, setSortField] = useState<SortField>('nombre')
  const [sortDir, setSortDir] = useState<SortDir>('asc')

  const sucursalIdsPorEstudio = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const d of disponibilidad) {
      const arr = map.get(d.estudio_id) ?? []
      arr.push(d.sucursal_id)
      map.set(d.estudio_id, arr)
    }
    return map
  }, [disponibilidad])

  function sucursalesLabel(estudioId: string) {
    const ids = sucursalIdsPorEstudio.get(estudioId) ?? []
    if (ids.length === 0) return 'Todas'
    return ids
      .map(id => sucursales.find(s => s.id === id)?.nombre ?? '?')
      .join(', ')
  }

  const sortedEstudios = useMemo(() => {
    return [...estudios].sort((a, b) => {
      const multiplier = sortDir === 'asc' ? 1 : -1
      if (sortField === 'nombre') {
        return multiplier * a.nombre.localeCompare(b.nombre)
      }
      return multiplier * (a.precio - b.precio)
    })
  }, [estudios, sortField, sortDir])

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  function handleEdit(estudio: Estudio) {
    setEditingEstudio(estudio)
    setShowForm(true)
  }

  function handleAdd() {
    setEditingEstudio(undefined)
    setShowForm(true)
  }

  function handleClose() {
    setShowForm(false)
    setEditingEstudio(undefined)
    router.refresh()
  }

  function handleToggle(id: string) {
    startTransition(async () => {
      await toggleEstudio(id)
      router.refresh()
    })
  }

  if (estudios.length === 0 && !showForm) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
        <BookOpen className="mb-4 h-12 w-12 text-gray-300" />
        <p className="mb-2 text-lg font-medium text-gray-500">Sin estudios</p>
        <p className="mb-6 text-sm text-gray-400">
          Agrega tu primer estudio al catálogo
        </p>
        {!readOnly && (
          <button
            onClick={handleAdd}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" />
            Nuevo Estudio
          </button>
        )}
        {showForm && (
          <EstudioForm
            estudio={editingEstudio}
            sucursales={sucursales}
            sucursalIdsSeleccionadas={editingEstudio ? sucursalIdsPorEstudio.get(editingEstudio.id) ?? [] : []}
            onClose={handleClose}
          />
        )}
      </div>
    )
  }

  return (
    <>
      {!readOnly && (
        <div className="mb-4 flex justify-end">
          <button
            onClick={handleAdd}
            className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600"
          >
            <Plus className="h-4 w-4" />
            Nuevo Estudio
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <button
                  onClick={() => handleSort('nombre')}
                  className="flex items-center gap-1 hover:text-gray-700"
                >
                  Nombre
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <button
                  onClick={() => handleSort('precio')}
                  className="flex items-center gap-1 hover:text-gray-700"
                >
                  Precio
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Clave SAT
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Clave Unidad
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Categoría
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Sucursales
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                Estado
              </th>
              {!readOnly && (
                <th className="px-6 py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                  Acciones
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {sortedEstudios.map((estudio) => (
              <tr key={estudio.id} className="hover:bg-gray-50">
                <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900">
                  {estudio.nombre}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900">
                  {formatCurrency(estudio.precio)}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {estudio.clave_sat ?? '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {estudio.clave_unidad_sat ?? '—'}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {estudio.categoria ? ESTUDIO_CATEGORIA_LABELS[estudio.categoria] : '—'}
                </td>
                <td className="px-6 py-4 text-sm text-gray-500 max-w-xs truncate" title={sucursalesLabel(estudio.id)}>
                  {sucursalesLabel(estudio.id)}
                </td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      estudio.is_active
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {estudio.is_active ? 'Activo' : 'Inactivo'}
                  </span>
                </td>
                {!readOnly && (
                  <td className="whitespace-nowrap px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => handleEdit(estudio)}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-brand-500"
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleToggle(estudio.id)}
                        disabled={isPending}
                        className={`rounded-lg p-2 hover:bg-gray-100 ${
                          estudio.is_active
                            ? 'text-gray-400 hover:text-red-500'
                            : 'text-gray-400 hover:text-green-500'
                        }`}
                        title={estudio.is_active ? 'Desactivar' : 'Activar'}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <EstudioForm
          estudio={editingEstudio}
          sucursales={sucursales}
          sucursalIdsSeleccionadas={editingEstudio ? sucursalIdsPorEstudio.get(editingEstudio.id) ?? [] : []}
          onClose={handleClose}
        />
      )}
    </>
  )
}
