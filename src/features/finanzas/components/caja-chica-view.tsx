'use client'

import { useState } from 'react'
import { GastosForm } from './gastos-form'
import { GastosList } from './gastos-list'
import type { Sucursal } from '@/shared/types/database'

interface CajaChicaViewProps {
  sucursales: Sucursal[]
  defaultSucursalId: string
  showSucursalSelector: boolean
}

export function CajaChicaView({
  sucursales,
  defaultSucursalId,
  showSucursalSelector,
}: CajaChicaViewProps) {
  const [refreshKey, setRefreshKey] = useState(0)
  const [sucursalId, setSucursalId] = useState(defaultSucursalId)

  function handleSuccess() {
    setRefreshKey((prev) => prev + 1)
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Form */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm lg:col-span-1">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Registrar Gasto</h2>
        {showSucursalSelector && sucursales.length > 1 && (
          <div className="mb-4">
            <label htmlFor="sucursal-selector" className="block text-sm font-medium text-gray-700">
              Sucursal
            </label>
            <select
              id="sucursal-selector"
              value={sucursalId}
              onChange={(e) => setSucursalId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {sucursales.map((s) => (
                <option key={s.id} value={s.id}>{s.nombre}</option>
              ))}
            </select>
          </div>
        )}
        <GastosForm
          sucursales={showSucursalSelector ? sucursales : undefined}
          defaultSucursalId={sucursalId}
          showSucursalSelector={false}
          onSuccess={handleSuccess}
        />
      </div>

      {/* List */}
      <div className="lg:col-span-2">
        <h2 className="mb-4 text-lg font-semibold text-gray-900">Gastos de Hoy</h2>
        <GastosList sucursalId={sucursalId} refreshKey={refreshKey} />
      </div>
    </div>
  )
}
