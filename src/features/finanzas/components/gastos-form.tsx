'use client'

import { useState, useTransition } from 'react'
import { Plus, Loader2 } from 'lucide-react'
import { registrarGasto } from '@/actions/gastos'
import { CATEGORIAS_GASTO } from '@/shared/lib/constants'
import type { Sucursal } from '@/shared/types/database'

interface GastosFormProps {
  sucursales?: Sucursal[]
  defaultSucursalId?: string
  showSucursalSelector?: boolean
  onSuccess?: () => void
}

export function GastosForm({
  sucursales,
  defaultSucursalId,
  showSucursalSelector = false,
  onSuccess,
}: GastosFormProps) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function handleSubmit(formData: FormData) {
    setError(null)
    setSuccess(false)

    if (defaultSucursalId && !showSucursalSelector) {
      formData.set('sucursal_id', defaultSucursalId)
    }

    startTransition(async () => {
      const result = await registrarGasto(formData)
      if (result.error) {
        setError(result.error)
      } else {
        setSuccess(true)
        setTimeout(() => setSuccess(false), 2000)
        onSuccess?.()
        // Reset form
        const form = document.getElementById('gastos-form') as HTMLFormElement
        form?.reset()
      }
    })
  }

  return (
    <form id="gastos-form" action={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="concepto" className="block text-sm font-medium text-gray-700">
          Concepto
        </label>
        <input
          id="concepto"
          name="concepto"
          type="text"
          required
          placeholder="Ej: Compra de papel"
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      <div>
        <label htmlFor="monto" className="block text-sm font-medium text-gray-700">
          Monto
        </label>
        <input
          id="monto"
          name="monto"
          type="number"
          step="0.01"
          min="0.01"
          required
          placeholder="0.00"
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
      </div>

      <div>
        <label htmlFor="categoria" className="block text-sm font-medium text-gray-700">
          Categoria
        </label>
        <select
          id="categoria"
          name="categoria"
          required
          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="">Seleccionar...</option>
          {CATEGORIAS_GASTO.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      {showSucursalSelector && sucursales && sucursales.length > 0 && (
        <div>
          <label htmlFor="sucursal_id" className="block text-sm font-medium text-gray-700">
            Sucursal
          </label>
          <select
            id="sucursal_id"
            name="sucursal_id"
            required
            defaultValue={defaultSucursalId}
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">Seleccionar...</option>
            {sucursales.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      )}
      {success && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-600">
          Gasto registrado correctamente
        </p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
        Registrar Gasto
      </button>
    </form>
  )
}
