'use client'

import { useActionState, useState } from 'react'
import { X, Save, BookOpen } from 'lucide-react'
import { createEstudio, updateEstudio } from '@/actions/catalogo'
import type { Estudio } from '@/shared/types/database'

interface Sucursal {
  id: string
  nombre: string
}

interface EstudioFormProps {
  estudio?: Estudio
  sucursales?: Sucursal[]
  sucursalIdsSeleccionadas?: string[]
  onClose: () => void
}

interface FormState {
  error?: string
  success?: boolean
}

export function EstudioForm({ estudio, sucursales = [], sucursalIdsSeleccionadas = [], onClose }: EstudioFormProps) {
  const isEdit = Boolean(estudio)
  const [sucursalIds, setSucursalIds] = useState<string[]>(sucursalIdsSeleccionadas)

  function toggleSucursal(id: string) {
    setSucursalIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  }

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prev: FormState, formData: FormData) => {
      const result = isEdit && estudio
        ? await updateEstudio(estudio.id, formData)
        : await createEstudio(formData)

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
            <BookOpen className="h-5 w-5 text-brand-500" />
            <h2 className="text-lg font-semibold text-gray-900">
              {isEdit ? 'Editar Estudio' : 'Nuevo Estudio'}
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
              Nombre del estudio *
            </label>
            <input
              id="nombre"
              name="nombre"
              type="text"
              required
              defaultValue={estudio?.nombre ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Ej: Panorámica dental"
            />
          </div>

          <div>
            <label htmlFor="descripcion" className="block text-sm font-medium text-gray-700">
              Descripción
            </label>
            <textarea
              id="descripcion"
              name="descripcion"
              rows={3}
              defaultValue={estudio?.descripcion ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="Descripción del estudio"
            />
          </div>

          <div>
            <label htmlFor="precio" className="block text-sm font-medium text-gray-700">
              Precio (MXN) *
            </label>
            <input
              id="precio"
              name="precio"
              type="number"
              required
              min={0}
              step="0.01"
              defaultValue={estudio?.precio ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              placeholder="0.00"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="clave_sat" className="block text-sm font-medium text-gray-700">
                Clave SAT
              </label>
              <input
                id="clave_sat"
                name="clave_sat"
                type="text"
                maxLength={8}
                defaultValue={estudio?.clave_sat ?? ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="85121800"
              />
            </div>
            <div>
              <label htmlFor="clave_unidad_sat" className="block text-sm font-medium text-gray-700">
                Clave unidad SAT
              </label>
              <input
                id="clave_unidad_sat"
                name="clave_unidad_sat"
                type="text"
                maxLength={3}
                defaultValue={estudio?.clave_unidad_sat ?? ''}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-900 placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                placeholder="E48"
              />
            </div>
          </div>

          <div>
            <label htmlFor="categoria" className="block text-sm font-medium text-gray-700">
              Categoría
            </label>
            <select
              id="categoria"
              name="categoria"
              defaultValue={estudio?.categoria ?? ''}
              className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            >
              <option value="">Sin categoría</option>
              <option value="tomo">Tomo</option>
              <option value="escaneo">Escaneo</option>
              <option value="guia">Guía</option>
              <option value="modelo_3d">Modelo 3D</option>
            </select>
          </div>

          {/* IVA CFDI 4.0 */}
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-gray-100 bg-gray-50 p-4">
            <p className="col-span-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Configuración fiscal CFDI 4.0
            </p>
            <div>
              <label htmlFor="iva_tasa" className="block text-sm font-medium text-gray-700">
                Tasa IVA
              </label>
              <select
                id="iva_tasa"
                name="iva_tasa"
                defaultValue={String(estudio?.iva_tasa ?? 0.16)}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="0.16">16% — Tasa general</option>
                <option value="0.08">8% — Zona fronteriza</option>
                <option value="0.00">0% — Tasa cero</option>
              </select>
            </div>
            <div>
              <label htmlFor="objeto_imp" className="block text-sm font-medium text-gray-700">
                Objeto de impuesto
              </label>
              <select
                id="objeto_imp"
                name="objeto_imp"
                defaultValue={estudio?.objeto_imp ?? '02'}
                className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              >
                <option value="02">02 — Sí objeto de impuesto</option>
                <option value="01">01 — No objeto de impuesto</option>
                <option value="03">03 — Sí objeto, sin desglose</option>
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
            <p className="text-sm font-medium text-gray-700">Disponible en sucursales</p>
            <p className="mt-0.5 text-xs text-gray-400">Sin selección = disponible en todas</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {sucursales.map(s => (
                <label key={s.id} className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    name="sucursal_ids"
                    value={s.id}
                    checked={sucursalIds.includes(s.id)}
                    onChange={() => toggleSucursal(s.id)}
                    className="h-4 w-4 rounded border-gray-300 text-brand-500 focus:ring-brand-500"
                  />
                  {s.nombre}
                </label>
              ))}
            </div>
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
                  {isEdit ? 'Actualizar' : 'Crear Estudio'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
