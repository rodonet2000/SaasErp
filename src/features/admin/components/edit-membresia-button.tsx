'use client'

import { useState } from 'react'
import { X, Pencil } from 'lucide-react'

interface Props {
  id: string
  tier: string
  status: string
  fecha_vence: string | null
  doctorNombre: string
  updateAction: (formData: FormData) => Promise<void>
}

export function EditMembresiaButton({ id, tier, status, fecha_vence, doctorNombre, updateAction }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-xs text-brand-500 hover:text-brand-700 hover:underline"
      >
        <Pencil className="w-3 h-3" /> Editar
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white rounded-xl shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <div>
                <h3 className="font-semibold text-gray-900 text-sm">Editar membresía</h3>
                <p className="text-xs text-gray-500 mt-0.5">{doctorNombre}</p>
              </div>
              <button onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form action={updateAction} className="p-5 space-y-4">
              <input type="hidden" name="id" value={id} />

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Tier</label>
                <select name="tier" defaultValue={tier}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                  <option value="esencial">Esencial</option>
                  <option value="oro">Oro</option>
                  <option value="platino">Platino</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Estado</label>
                <select name="status" defaultValue={status}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none">
                  <option value="activa">Activa</option>
                  <option value="suspendida">Suspendida</option>
                  <option value="cancelada">Cancelada</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Fecha de vencimiento</label>
                <input type="date" name="fecha_vence" defaultValue={fecha_vence ?? ''}
                  className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none" />
              </div>

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setOpen(false)}
                  className="flex-1 py-2 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50 transition-colors">
                  Cancelar
                </button>
                <button type="submit"
                  className="flex-1 py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition-colors">
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
