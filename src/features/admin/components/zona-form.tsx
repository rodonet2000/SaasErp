'use client'

import { useActionState } from 'react'
import { X, Save, MapPin } from 'lucide-react'
import { createZona, updateZona } from '@/actions/catalogos-crm'
import type { ZonaGeografica } from '@/shared/types/database'

interface ZonaFormProps {
  zona?: ZonaGeografica
  onClose: () => void
}

interface FormState { error?: string; success?: boolean }

export function ZonaForm({ zona, onClose }: ZonaFormProps) {
  const isEdit = Boolean(zona)

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev, formData) => {
      const result = isEdit && zona
        ? await updateZona(zona.id, formData)
        : await createZona(formData)
      if (result && 'success' in result && result.success) { onClose(); return { success: true } }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    {}
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="h-5 w-5 text-brand-500" />
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Editar Zona' : 'Nueva Zona'}
            </h2>
          </div>
          <button type="button" onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        {state.error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {state.error}
          </div>
        )}

        <form action={formAction} className="space-y-4">
          <div>
            <label htmlFor="nombre" className="block text-sm font-medium text-gray-700">Nombre *</label>
            <input id="nombre" name="nombre" type="text" required
              defaultValue={zona?.nombre ?? ''}
              placeholder="Ej: Zona Norte"
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </div>
          <div>
            <label htmlFor="descripcion" className="block text-sm font-medium text-gray-700">Descripción</label>
            <textarea id="descripcion" name="descripcion" rows={2}
              defaultValue={zona?.descripcion ?? ''}
              placeholder="Cobertura geográfica, municipios, etc."
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
              Cancelar
            </button>
            <button type="submit" disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-50">
              {isPending
                ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Guardando...</>
                : <><Save className="h-4 w-4" />{isEdit ? 'Actualizar' : 'Crear Zona'}</>
              }
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
