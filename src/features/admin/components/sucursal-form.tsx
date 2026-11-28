'use client'

import { useActionState } from 'react'
import { X, Save, Building2 } from 'lucide-react'
import { createSucursal, updateSucursal } from '@/actions/admin'
import type { Sucursal } from '@/shared/types/database'
import type { EmisorListItem } from '@/actions/emisores'

interface SucursalFormProps {
  sucursal?: Sucursal
  emisores: EmisorListItem[]
  onClose: () => void
}

interface FormState {
  error?: string
  success?: boolean
}

export function SucursalForm({ sucursal, emisores, onClose }: SucursalFormProps) {
  const isEdit = Boolean(sucursal)

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev: FormState, formData: FormData) => {
      const result = isEdit && sucursal
        ? await updateSucursal(sucursal.id, formData)
        : await createSucursal(formData)

      if (result && 'success' in result && result.success) {
        onClose()
        return { success: true }
      }
      return { error: (result && 'error' in result ? result.error : undefined) ?? 'Error desconocido' }
    },
    { error: undefined }
  )

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-brand-500" />
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Editar Sucursal' : 'Nueva Sucursal'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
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
            <label htmlFor="nombre" className="block text-sm font-medium text-gray-700">
              Nombre *
            </label>
            <input
              id="nombre"
              name="nombre"
              type="text"
              required
              defaultValue={sucursal?.nombre ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Nombre de la sucursal"
            />
          </div>

          <div>
            <label htmlFor="direccion" className="block text-sm font-medium text-gray-700">
              Dirección
            </label>
            <input
              id="direccion"
              name="direccion"
              type="text"
              defaultValue={sucursal?.direccion ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Dirección completa"
            />
          </div>

          <div>
            <label htmlFor="telefono" className="block text-sm font-medium text-gray-700">
              Teléfono
            </label>
            <input
              id="telefono"
              name="telefono"
              type="tel"
              defaultValue={sucursal?.telefono ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="(000) 000-0000"
            />
          </div>

          <div>
            <label htmlFor="tipo" className="block text-sm font-medium text-gray-700">
              Tipo
            </label>
            <select
              id="tipo"
              name="tipo"
              defaultValue={sucursal?.tipo ?? 'sucursal'}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="sucursal">Sucursal</option>
              <option value="almacen_interno">Almacén Interno</option>
            </select>
          </div>

          <div>
            <label htmlFor="emisor_fiscal_id" className="block text-sm font-medium text-gray-700">
              Emisor de facturación
            </label>
            <select
              id="emisor_fiscal_id"
              name="emisor_fiscal_id"
              defaultValue={sucursal?.emisor_fiscal_id ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">— Usa el emisor por defecto —</option>
              {emisores.filter(e => !e.is_default).map(e => (
                <option key={e.id} value={e.id}>{e.razon_social} ({e.rfc})</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-gray-500">
              Solo si esta sucursal factura con una razón social distinta a la principal.
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex items-center gap-2 rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Guardando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  {isEdit ? 'Actualizar' : 'Crear Sucursal'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
