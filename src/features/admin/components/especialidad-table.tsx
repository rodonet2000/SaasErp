'use client'

import { useState, useTransition } from 'react'
import { Pencil, Power, Stethoscope, Plus } from 'lucide-react'
import { toggleEspecialidad } from '@/actions/catalogos-crm'
import { useRouter } from 'next/navigation'
import { EspecialidadForm } from './especialidad-form'
import type { Especialidad } from '@/shared/types/database'

export function EspecialidadTable({ especialidades }: { especialidades: Especialidad[] }) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState<Especialidad | undefined>()
  const [isPending, startTransition] = useTransition()

  const handleEdit  = (e: Especialidad) => { setEditing(e); setShowForm(true) }
  const handleAdd   = () => { setEditing(undefined); setShowForm(true) }
  const handleClose = () => { setShowForm(false); setEditing(undefined); router.refresh() }
  const handleToggle = (id: string) => startTransition(async () => { await toggleEspecialidad(id); router.refresh() })

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button onClick={handleAdd}
          className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600">
          <Plus className="h-4 w-4" /> Nueva Especialidad
        </button>
      </div>

      {especialidades.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 py-16">
          <Stethoscope className="mb-4 h-12 w-12 text-gray-300" />
          <p className="mb-2 text-lg font-medium text-gray-500">Sin especialidades</p>
          <p className="mb-6 text-sm text-gray-400">Agrega las especialidades médicas de tu cartera</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                {['Nombre', 'Estado', 'Acciones'].map(h => (
                  <th key={h} className={`px-6 py-3 text-xs font-medium uppercase tracking-wider text-gray-500 ${h === 'Acciones' ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {especialidades.map(e => (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900">{e.nombre}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${e.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {e.is_active ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button onClick={() => handleEdit(e)} className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-brand-500" title="Editar">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleToggle(e.id)} disabled={isPending}
                        className={`rounded-lg p-2 hover:bg-gray-100 ${e.is_active ? 'text-gray-400 hover:text-red-500' : 'text-gray-400 hover:text-green-500'}`}
                        title={e.is_active ? 'Desactivar' : 'Activar'}>
                        <Power className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showForm && <EspecialidadForm especialidad={editing} onClose={handleClose} />}
    </>
  )
}
